<?php

namespace App\Services;

use App\Models\Order;
use App\Models\ProductUnit;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class PosSaleService
{
    public function __construct(private OrderService $orders, private StockService $stock, private PosShiftService $shifts, private StoreProfile $store) {}

    public function approver(User $actor, array $data): User
    {
        if ($actor->can('manage-store')) {
            return $actor;
        }
        $admin = User::where('email', $data['admin_email'] ?? '')->first();
        if (! $admin?->can('manage-store') || ! Hash::check($data['admin_password'] ?? '', $admin->password)) {
            throw ValidationException::withMessages(['approval' => 'Perlu persetujuan admin dengan email dan kata sandi yang benar.']);
        }

        return $admin;
    }

    public function totals(int $subtotal, array $data): array
    {
        $amount = (int) ($data['discount'] ?? 0);
        if (($data['discount_type'] ?? null) === 'persen' && $amount > 100) {
            throw ValidationException::withMessages(['discount' => 'Persentase diskon maksimal 100%.']);
        }
        $discount = ($data['discount_type'] ?? 'nominal') === 'persen' ? (int) bcdiv(bcmul((string) $subtotal, (string) $amount), '100') : $amount;
        if ($discount > $subtotal) {
            throw ValidationException::withMessages(['discount' => 'Diskon melebihi subtotal.']);
        }
        $net = $subtotal - $discount;
        $step = max(1, (int) $this->store->get()['pos_rounding']);
        $total = intdiv($net + intdiv($step, 2), $step) * $step;

        return ['discount_amount' => $discount, 'rounding_amount' => $total - $net, 'total' => $total];
    }

    public function pay(Order $order, array $payments): void
    {
        $paid = (int) array_sum(array_column($payments, 'amount'));
        $cash = (int) collect($payments)->where('method', 'tunai')->sum('amount');
        $change = $paid - $order->total;
        if ($change < 0 || $change > $cash) {
            throw ValidationException::withMessages(['payments' => 'Periksa nominal pembayaran. Kembalian hanya dapat berasal dari tunai.']);
        }
        foreach ($payments as $payment) {
            if ($order->total > 0 && ((int) $payment['amount'] === 0 || ($payment['method'] === 'tunai' && (int) $payment['amount'] === $change))) {
                throw ValidationException::withMessages(['payments' => 'Setiap metode harus membayar sebagian dari total.']);
            }
            if ($payment['method'] === 'debit' && empty($payment['reference'])) {
                throw ValidationException::withMessages(['reference' => 'Isi nomor referensi debit.']);
            }
            $order->payments()->create([...$payment, 'amount' => $payment['amount'] - ($payment['method'] === 'tunai' ? $change : 0), 'payment_status' => 'terverifikasi']);
        }
        $order->forceFill(['payment_method' => count($payments) > 1 ? 'split' : ($payments[0]['method'] === 'tunai' ? 'cash' : $payments[0]['method']), 'payment_status' => 'terverifikasi', 'paid_amount' => $paid, 'cash_received' => $cash, 'change_amount' => $change, 'status' => 'selesai', 'completed_at' => now()])->save();
    }

    public function number(): string
    {
        $day = now('Asia/Jakarta')->toDateString();
        $seq = DB::table('receipt_sequences')->where('day', $day);
        DB::table('receipt_sequences')->insertOrIgnore(['day' => $day, 'number' => 0]);
        $n = $seq->lockForUpdate()->value('number') + 1;
        $seq->update(['number' => $n]);

        return 'POS-'.str_replace('-', '', $day).'-'.str_pad((string) $n, 4, '0', STR_PAD_LEFT);
    }

    public function sell(User $user, array $data): Order
    {
        return DB::transaction(function () use ($user, $data) {
            User::query()->lockForUpdate()->findOrFail($user->id);
            $hash = hash('sha256', json_encode(collect($data)->except(['admin_email', 'admin_password'])->all(), JSON_THROW_ON_ERROR));
            $existing = Order::where('idempotency_key', $data['idempotency_key'])->first();
            if ($existing) {
                if ($existing->cashier_id != $user->id || $existing->request_hash !== $hash) {
                    throw ValidationException::withMessages(['idempotency_key' => 'Kode transaksi sudah digunakan.']);
                }

                return $existing->load('items', 'payments');
            }
            $shift = $this->shifts->lock($user);
            $quote = $this->orders->quote(['items' => $data['items'], 'fulfillment' => 'pickup'], lock: true);
            $totals = $this->totals($quote['subtotal'], $data);
            if (isset($data['expected_total']) && $totals['total'] != (int) $data['expected_total']) {
                throw ValidationException::withMessages(['total' => 'Harga berubah. Periksa total terbaru.']);
            }
            $admin = $user;
            if ($totals['discount_amount'] > intdiv($quote['subtotal'] * $this->store->get()['pos_discount_limit'], 100)) {
                $admin = $this->approver($user, $data);
            }
            if (! empty($data['held_id']) && ! DB::table('pos_held_carts')->where('id', $data['held_id'])->where('cashier_id', $user->id)->delete()) {
                throw ValidationException::withMessages(['held_id' => 'Transaksi ditahan sudah diambil.']);
            }
            $number = $this->number();
            $order = new Order;
            $order->forceFill([...$totals, 'receipt_number' => $number, 'code' => $number, 'shift_id' => $shift->id, 'cashier_id' => $user->id, 'channel' => 'pos', 'idempotency_key' => $data['idempotency_key'], 'request_hash' => $hash, 'customer_name' => $data['customer_name'] ?? 'Pelanggan Umum', 'phone' => $data['phone'] ?? null, 'status' => 'selesai', 'fulfillment' => 'pickup', 'payment_method' => 'cash', 'payment_status' => 'terverifikasi', 'subtotal' => $quote['subtotal'], 'shipping_fee' => 0])->save();
            $order->items()->createMany($quote['items']);
            $units = ProductUnit::whereKey(array_column($quote['items'], 'product_unit_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($quote['items'] as $line) {
                $this->stock->record($units[$line['product_unit_id']], '-'.$line['quantity'], 'pos_sale', $order, $user);
            }
            $this->pay($order, $data['payments']);
            if ($totals['discount_amount']) {
                $this->shifts->audit($user, 'diskon_manual', ['order_id' => $order->id, 'approved_by' => $admin->id, 'amount' => $totals['discount_amount']], $data['reason'] ?? 'Diskon transaksi');
            }
            CatalogCache::invalidateAfterCommit('products');

            return $order->load('items','payments');
        }, 3);
    }
}

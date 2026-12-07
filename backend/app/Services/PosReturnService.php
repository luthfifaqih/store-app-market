<?php

namespace App\Services;

use App\Models\Order;
use App\Models\ProductUnit;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PosReturnService
{
    public function __construct(private PosShiftService $shifts, private PosSaleService $sales, private StockService $stock, private StoreProfile $profile) {}

    public function process(User $actor, Order $order, array $data, bool $void): array
    {
        return DB::transaction(function () use ($actor, $order, $data, $void) {
            $shift = $this->shifts->lock($actor);
            $order = Order::with('items')->lockForUpdate()->findOrFail($order->id);
            abort_unless($actor->can('access-register-record', $order->cashier_id), 403);
            $admin = $this->sales->approver($actor, $data);
            if ($order->channel !== 'pos' || $order->status->value !== 'selesai') {
                throw ValidationException::withMessages(['order' => 'Transaksi ini tidak dapat dikembalikan.']);
            }
            $previous = DB::table('sale_returns')->where('order_id', $order->id);
            if ($void && ($previous->exists() || ! DB::table('cash_shifts')->where('id', $order->shift_id)->where('status', 'open')->lockForUpdate()->first())) {
                throw ValidationException::withMessages(['order' => 'Void memerlukan shift penjualan terbuka dan transaksi tanpa retur.']);
            }
            if (! $void && $order->completed_at->copy()->addDays($this->profile->get()['pos_return_days'])->isPast()) {
                throw ValidationException::withMessages(['order' => 'Batas waktu retur sudah lewat.']);
            }
            $selection = collect($data['items'] ?? [])->keyBy('order_item_id');
            if ($selection->keys()->diff($order->items->pluck('id'))->isNotEmpty()) {
                throw ValidationException::withMessages(['items' => 'Barang tidak termasuk dalam struk ini.']);
            }
            $lines = [];
            $refund = 0;
            $base = 0;
            $units = ProductUnit::whereKey($order->items->pluck('product_unit_id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($order->items->sortBy('id') as $item) {
                $before = $base;
                $base += $item->line_total;
                $line = $selection->get($item->id);
                if (! $line && ! $void) {
                    continue;
                }
                $qty = $void ? $item->quantity : (string) $line['quantity'];
                $prior = (string) DB::table('sale_return_items')->where('order_item_id', $item->id)->sum('quantity');
                $after = bcadd($prior, $qty, 3);
                if (bccomp($after, $item->quantity, 3) > 0 || (! $units[$item->product_unit_id]->fractional && bccomp($qty, (string) (int) $qty, 3) !== 0)) {
                    throw ValidationException::withMessages(['items' => 'Jumlah retur melebihi sisa struk atau tidak sesuai satuan.']);
                }
                $share = fn ($v) => (int) bcdiv(bcmul((string) $order->total, (string) $v), (string) max(1, $order->subtotal));
                $lineNet = $share($base) - $share($before);
                $part = fn ($v) => (int) bcdiv(bcmul((string) $lineNet, $v, 3), $item->quantity);
                $refund += $part($after) - $part($prior);
                $restock = $line['restock'] ?? true;
                if ($restock) {
                    $this->stock->record($units[$item->product_unit_id], $qty, $void ? 'pos_void' : 'pos_return', $order, $actor, $data['reason']);
                }
                $lines[] = ['order_item_id' => $item->id, 'quantity' => $qty, 'restock' => $restock];
            }
            if (! $lines) {
                throw ValidationException::withMessages(['items' => 'Pilih barang untuk retur.']);
            }
            $id = DB::table('sale_returns')->insertGetId(['order_id' => $order->id, 'shift_id' => $shift->id, 'kind' => $void ? 'void' : 'return', 'approved_by' => $admin->id, 'refund' => $refund, 'method' => $data['method'], 'reason' => $data['reason'], 'created_at' => now(), 'updated_at' => now()]);
            foreach ($lines as $line) {
                DB::table('sale_return_items')->insert([...$line, 'sale_return_id' => $id]);
            }
            if ($void) {
                $order->update(['status' => 'dibatalkan']);
            }
            $this->shifts->audit($actor, $void ? 'void' : 'retur', ['order_id' => $order->id, 'refund' => $refund, 'approved_by' => $admin->id], $data['reason']);
            CatalogCache::invalidateAfterCommit('products');

            return ['id' => $id, 'refund' => $refund];
        }, 3);
    }
}

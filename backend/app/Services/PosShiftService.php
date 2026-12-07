<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PosShiftService
{
    public function lock(User $user): object
    {
        User::query()->lockForUpdate()->findOrFail($user->id);
        $shift = DB::table('cash_shifts')->where('open_cashier_id', $user->id)->lockForUpdate()->first();
        if (! $shift) {
            throw ValidationException::withMessages(['shift' => 'Buka shift sebelum mencatat transaksi.']);
        }

        return $shift;
    }

    public function summary(object $shift): array
    {
        $payments = DB::table('payments')->join('orders', 'orders.id', '=', 'payments.order_id')->where('shift_id', $shift->id)
            ->groupBy('method')->selectRaw('method, SUM(amount) as amount')->pluck('amount', 'method');
        $movements = DB::table('cash_movements')->where('shift_id', $shift->id)->groupBy('type')->selectRaw('type, SUM(amount) as amount')->pluck('amount', 'type');
        $refund = DB::table('sale_returns')->where('shift_id', $shift->id)->where('method', 'tunai')->sum('refund');
        $expected = $shift->opening_cash + $payments->get('tunai', 0) + $movements->get('kas_masuk', 0) - $movements->get('kas_keluar', 0) - $refund;

        return [...(array) $shift, 'expected_cash' => $expected, 'payments' => $payments, 'cash_in' => (int) $movements->get('kas_masuk', 0), 'cash_out' => (int) $movements->get('kas_keluar', 0), 'cash_refunds' => (int) $refund, 'transaction_count' => DB::table('orders')->where('shift_id', $shift->id)->count()];
    }

    public function audit(User $user, string $action, array $context, ?string $reason = null): void
    {
        DB::table('audit_logs')->insert(['user_id' => $user->id, 'action' => $action, 'reason' => $reason, 'context' => json_encode($context, JSON_THROW_ON_ERROR), 'created_at' => now()]);
    }

    public function open(User $user, int $opening): array
    {
        return DB::transaction(function () use ($user, $opening) {
            User::query()->lockForUpdate()->findOrFail($user->id);
            if (DB::table('cash_shifts')->where('open_cashier_id', $user->id)->exists()) {
                throw ValidationException::withMessages(['shift' => 'Shift masih terbuka.']);
            }
            $id = DB::table('cash_shifts')->insertGetId(['cashier_id' => $user->id, 'open_cashier_id' => $user->id, 'opening_cash' => $opening, 'opened_at' => now()]);
            $this->audit($user, 'buka_shift', ['shift_id' => $id]);

            return $this->summary($this->lock($user));
        }, 3);
    }

    public function close(User $user, int $counted, ?string $note): array
    {
        return DB::transaction(function () use ($user, $counted, $note) {
            $shift = $this->lock($user);
            $expected = $this->summary($shift)['expected_cash'];
            DB::table('cash_shifts')->where('id', $shift->id)->update(['open_cashier_id' => null, 'closed_at' => now(), 'status' => 'closed', 'expected_cash' => $expected, 'counted_cash' => $counted, 'difference' => $counted - $expected, 'note' => $note]);
            $this->audit($user, 'tutup_shift', ['shift_id' => $shift->id], $note);

            return $this->summary(DB::table('cash_shifts')->find($shift->id));
        }, 3);
    }
}

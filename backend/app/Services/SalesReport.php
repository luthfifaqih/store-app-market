<?php

namespace App\Services;

use App\Enums\OrderStatus;
use App\Models\Order;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class SalesReport
{
    public const TIMEZONE = 'Asia/Jakarta';

    public ?string $channel = null;

    public function orders(): Builder
    {
        return Order::query()->when($this->channel, fn ($q) => $q->where('orders.channel', $this->channel));
    }

    public function completedInRange(CarbonImmutable $from, CarbonImmutable $toExclusive): Builder
    {
        return $this->orders()->where('status', OrderStatus::Completed->value)
            ->where('completed_at', '>=', $from->utc())
            ->where('completed_at', '<', $toExclusive->utc());
    }

    public function summary(Builder $query): array
    {
        $aggregate = (clone $query)->toBase()
            ->selectRaw('COUNT(*) AS orders, COALESCE(SUM(subtotal), 0) AS subtotal, COALESCE(SUM(shipping_fee), 0) AS shipping_fee, COALESCE(SUM(total), 0) AS total')
            ->first();

        return [
            'orders' => (int) $aggregate->orders, 'subtotal' => (int) $aggregate->subtotal,
            'shipping_fee' => (int) $aggregate->shipping_fee, 'total' => (int) $aggregate->total,
        ];
    }

    public function breakdown(Builder $sales, string $from, string $to): array
    {
        $ids = (clone $sales)->select('orders.id');
        $methods = DB::table('payments')->whereIn('order_id', clone $ids)->groupBy('method')->selectRaw('method,SUM(amount) as amount')->pluck('amount', 'method');
        $old = (clone $sales)->whereDoesntHave('payments')->groupBy('payment_method')->selectRaw('payment_method,SUM(total) as amount')->pluck('amount', 'payment_method');
        foreach ($old as $method => $amount) {
            $key = $method === 'cash' ? 'tunai' : $method;
            $methods[$key] = ($methods[$key] ?? 0) + $amount;
        }
        $cashiers = (clone $sales)->join('users', 'users.id', '=', 'orders.cashier_id')->groupBy('users.id', 'users.name')->selectRaw('users.id,users.name,COUNT(*) as transactions,SUM(orders.total) as amount')->get();
        $start = CarbonImmutable::parse($from, self::TIMEZONE)->startOfDay()->utc();
        $end = CarbonImmutable::parse($to, self::TIMEZONE)->addDay()->startOfDay()->utc();
        $shifts = DB::table('cash_shifts')->join('users', 'users.id', '=', 'cash_shifts.cashier_id')->where('closed_at', '>=', $start)->where('closed_at', '<', $end)
            ->orderByDesc('closed_at')->get(['cash_shifts.id', 'users.name', 'closed_at', 'expected_cash', 'counted_cash', 'difference']);
        $refunds = DB::table('sale_returns')->where('kind', 'return')->whereIn('order_id', $ids)->sum('refund');

        return ['methods' => $methods, 'cashiers' => $cashiers, 'shifts' => $shifts, 'refunds' => (int) $refunds];
    }

    public function forDates(string $from, string $to): Builder
    {
        return $this->completedInRange(
            CarbonImmutable::parse($from, self::TIMEZONE)->startOfDay(),
            CarbonImmutable::parse($to, self::TIMEZONE)->startOfDay()->addDay(),
        );
    }
}

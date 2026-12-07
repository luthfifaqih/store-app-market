<?php

namespace App\Http\Controllers;

use App\Http\Requests\CashSaleRequest;
use App\Http\Resources\OrderResource;
use App\Services\PosSaleService;

class AdminCashSaleController extends Controller
{
    public function __invoke(CashSaleRequest $request, PosSaleService $orders): OrderResource
    {
        return new OrderResource($orders->sell($request->user(), ['items' => $request->validated('items'), 'idempotency_key' => $request->transaction_id, 'expected_total' => $request->expected_total, 'payments' => [['method' => 'tunai', 'amount' => $request->cash_received]]]));
    }
}

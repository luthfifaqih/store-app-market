<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CashSaleRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'transaction_id' => ['required', 'uuid'],
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*' => ['required', 'array:product_unit_id,quantity'],
            'items.*.product_unit_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => CartItemRequest::quantityRules(),
            'expected_total' => ['required', 'integer', 'min:0'],
            'cash_received' => ['required', 'integer', 'between:0,999999999999999'],
        ];
    }
}

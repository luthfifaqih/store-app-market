<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PosRequest extends FormRequest
{
    public function rules(): array
    {
        $money = ['required', 'integer', 'between:0,9999999999999'];
        $items = ['items' => ['required', 'array', 'list', 'min:1', 'max:100'], 'items.*' => ['array:product_unit_id,quantity'], 'items.*.product_unit_id' => ['required', 'integer', 'distinct', 'min:1'], 'items.*.quantity' => CartItemRequest::quantityRules()];
        $approval = ['admin_email' => ['nullable', 'email'], 'admin_password' => ['nullable', 'string', 'max:255']];
        $pay = ['payments' => ['required', 'array', 'list', 'min:1', 'max:4'], 'payments.*' => ['array:method,amount,reference'], 'payments.*.method' => ['required', 'distinct', 'in:tunai,qris,transfer,debit'], 'payments.*.amount' => $money, 'payments.*.reference' => ['nullable', 'string', 'max:100']];
        $discount = ['discount' => ['sometimes', 'integer', 'between:0,9999999999999'], 'discount_type' => ['sometimes', 'in:persen,nominal'], 'reason' => ['nullable', 'string', 'max:250']];

        return match ($this->route()->getActionMethod()) {
            'history' => ['scope' => ['nullable', 'in:shift,all']],
            'products' => ['barcode' => ['nullable', 'string', 'max:64'], 'search' => ['nullable', 'string', 'max:100'], 'category' => ['nullable', 'integer'], 'page' => ['sometimes', 'integer', 'min:1']],
            'open' => ['opening_cash' => $money],
            'close' => ['counted_cash' => $money, 'note' => ['nullable', 'string', 'max:250']],
            'movement' => ['type' => ['required', 'in:kas_masuk,kas_keluar'], 'amount' => ['required', 'integer', 'between:1,9999999999999'], 'reason' => ['required', 'string', 'max:250']],
            'quote' => [...$items, ...$discount],
            'sell' => [...$items, ...$pay, ...$approval, ...$discount, 'held_id' => ['nullable', 'integer'], 'expected_total' => $money, 'idempotency_key' => ['required', 'uuid'], 'customer_name' => ['nullable', 'string', 'max:120'], 'phone' => ['nullable', 'regex:/^\+?\d{8,15}$/']],
            'saveCart' => [...$items, ...$discount, 'customer_name' => ['nullable', 'string', 'max:120'], 'phone' => ['nullable', 'regex:/^\+?\d{8,15}$/'], 'label' => ['required', 'string', 'max:80']],
            'pickup' => ['q' => ['required', 'string', 'min:3', 'max:80']],
            'complete' => $pay,
            'reverse' => [...$approval, 'reason' => ['required', 'string', 'max:250'], 'method' => ['required', 'in:tunai,transfer,qris,debit'], 'items' => [$this->routeIs('pos.return') ? 'required' : 'sometimes', 'array', 'min:1', 'max:100'], 'items.*.order_item_id' => ['required', 'integer', 'distinct'], 'items.*.quantity' => CartItemRequest::quantityRules(), 'items.*.restock' => ['required', 'boolean']],
            default => [],
        };
    }
}

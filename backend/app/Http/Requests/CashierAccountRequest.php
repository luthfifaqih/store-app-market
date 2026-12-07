<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CashierAccountRequest extends FormRequest
{
    public function rules(): array
    {
        $presence = $this->isMethod('POST') ? 'required' : 'sometimes';

        return ['email' => [$presence, 'email', 'max:255', Rule::unique('users')->ignore($this->route('user')?->id)], 'name' => [$presence, 'string', 'max:120'], 'password' => [$presence, 'string', 'min:10', 'max:72'], 'active' => ['sometimes', 'boolean']];
    }
}

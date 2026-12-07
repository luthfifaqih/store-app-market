<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Payment extends Model
{
    protected $fillable = ['method', 'amount', 'reference', 'payment_status'];

    protected $casts = ['amount' => 'integer'];
}

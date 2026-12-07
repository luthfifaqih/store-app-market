<?php

use App\Http\Controllers\AdminSessionController;
use App\Http\Controllers\PosController;
use App\Http\Middleware\PrivateResponse;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

Route::prefix('pos')->middleware([PrivateResponse::class, EnsureFrontendRequestsAreStateful::class, 'auth:sanctum', 'can:operate-pos', 'throttle:pos'])->group(function () {
    Route::get('me', [AdminSessionController::class, 'show']);
    Route::post('logout', [AdminSessionController::class, 'logout']);
    Route::controller(PosController::class)->group(function () {
        Route::get('products', 'products');
        Route::post('quote', 'quote');
        Route::get('sales', 'history');
        Route::post('sales', 'sell')->middleware('throttle:pos-approval');
        Route::get('sales/{order}', 'show');
        Route::get('sales/{order}/receipt', 'receipt');
        Route::post('sales/{order}/receipt/print', 'printReceipt');
        Route::post('sales/{order}/void', 'reverse')->middleware('throttle:pos-approval')->name('pos.void');
        Route::post('sales/{order}/return', 'reverse')->middleware('throttle:pos-approval')->name('pos.return');
        Route::get('summary', 'current');
        Route::get('shifts/current', 'current');
        Route::post('shifts/open', 'open');
        Route::post('shifts/close', 'close');
        Route::post('cash-movements', 'movement');
        Route::post('shifts/cash-movements', 'movement');
        Route::get('held-carts', 'held');
        Route::post('held-carts', 'saveCart');
        Route::get('held-carts/{id}', 'cart')->whereNumber('id');
        Route::put('held-carts/{id}', 'saveCart')->whereNumber('id');
        Route::delete('held-carts/{id}', 'deleteCart')->whereNumber('id');
        Route::get('pickup-orders', 'pickup');
        Route::post('pickup-orders/{id}/complete', 'complete')->whereNumber('id');
    });
});

<?php

namespace Database\Seeders;

use App\Models\ProductUnit;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class PosSeeder extends Seeder
{
    public function run(): void
    {
        $user = User::firstOrNew(['email' => 'kasir@pasarsembako.test']);
        $password = config('store.cashier_password') ?: (app()->environment('local', 'testing') ? Str::random(40) : null);
        if (! $user->exists && $password) {
            $user->forceFill(['name' => 'Kasir Toko', 'password' => $password, 'role' => 'kasir'])->save();
        }
        foreach (ProductUnit::oldest('id')->limit(8)->get()->whereNull('barcode') as $unit) {
            $unit->update(['barcode' => 'PSU-'.str_pad((string) $unit->id, 8, '0', STR_PAD_LEFT)]);
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Requests\CashierAccountRequest;
use App\Http\Resources\AdminResource;
use App\Models\User;

class CashierAccountController extends Controller
{
    public function index()
    {
        return AdminResource::collection(User::where('role', 'kasir')->orderBy('name')->get());
    }

    public function save(CashierAccountRequest $r, ?User $user = null): AdminResource
    {
        if ($user) {
            abort_unless($user->role === 'kasir', 404);
        }
        $user ??= new User;
        $user->forceFill([...$r->validated(), 'role' => 'kasir'])->save();

        return new AdminResource($user->refresh());
    }
}

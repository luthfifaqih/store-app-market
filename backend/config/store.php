<?php

return [
    'promo_ends_at' => env('STORE_PROMO_ENDS_AT'),
    'cashier_password' => env('SEED_CASHIER_PASSWORD'),
    'hours' => env('STORE_HOURS') ?: '09:00 – 17:00',
    'info_bar' => env('STORE_INFO_BAR'),
    'seed_admin' => [
        'email' => env('SEED_ADMIN_EMAIL', 'admin@pasarsembako.test'),
        'password' => env('SEED_ADMIN_PASSWORD'),
    ],
    'transfer' => [
        'bank' => env('TRANSFER_BANK'),
        'account' => env('TRANSFER_ACCOUNT'),
        'holder' => env('TRANSFER_HOLDER'),
    ],
];

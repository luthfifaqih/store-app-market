<?php

namespace App\Http\Controllers;

use App\Http\Requests\PosRequest;
use App\Http\Resources\OrderResource;
use App\Http\Resources\ProductResource;
use App\Http\Resources\UnitResource;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Services\OrderService;
use App\Services\PosReturnService;
use App\Services\PosSaleService;
use App\Services\PosShiftService;
use App\Services\StoreProfile;
use App\Support\IndonesianPhone;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PosController extends Controller
{
    public function __construct(private PosShiftService $shifts, private PosSaleService $sales) {}

    public function products(PosRequest $r)
    {
        $q = $r->validated('search');

        return ProductResource::collection(Product::with(['category', 'units' => fn ($u) => $u->where('active', true)->with('tiers')])->where('active', true)->whereRelation('category', 'active', true)
            ->whereHas('units', fn ($u) => $u->where('active', true))
            ->when($r->barcode, fn ($b) => $b->whereHas('units', fn ($u) => $u->where('active', true)->where('barcode', $r->barcode)))
            ->when($q, fn ($b) => $b->where(fn ($b) => $b->where('name', 'like', $q.'%')->orWhere('id', ctype_digit((string) $q) ? (int) $q : 0)->orWhereRelation('units', 'barcode', $q)))
            ->when($r->category, fn ($b) => $b->where('category_id', $r->category))->orderBy('name')->paginate(18));
    }

    public function quote(PosRequest $r, OrderService $orders): JsonResource
    {
        $quote = $orders->quote(['fulfillment' => 'pickup', 'items' => $r->validated('items')]);

        return new JsonResource([...$quote, ...$this->sales->totals($quote['subtotal'], $r->validated())]);
    }

    public function sell(PosRequest $r): OrderResource
    {
        return new OrderResource($this->sales->sell($r->user(), $r->validated()));
    }

    public function history(PosRequest $r)
    {
        return OrderResource::collection(Order::with('items', 'payments', 'cashier')->whereNotNull('shift_id')->when($r->scope === 'shift', fn ($q) => $q->where('shift_id', DB::table('cash_shifts')->where('open_cashier_id', $r->user()->id)->value('id') ?? 0))->when(! $r->user()->can('manage-store'), fn ($q) => $q->where('cashier_id', $r->user()->id))->latest('id')->paginate(25));
    }

    private function checkOrder(PosRequest $r, Order $order): void
    {
        abort_unless($order->shift_id && $r->user()->can('access-register-record', $order->cashier_id), 403);
    }

    public function show(PosRequest $r, Order $order): OrderResource
    {
        $this->checkOrder($r, $order);

        return new OrderResource($order->load('items', 'payments', 'cashier'));
    }

    public function receipt(PosRequest $r, Order $order, StoreProfile $store): JsonResource
    {
        $resource = $this->show($r, $order);

        return new JsonResource(['order' => $resource, 'store' => $store->get()]);
    }

    public function printReceipt(PosRequest $r, Order $order): Response
    {
        $this->checkOrder($r, $order);
        $this->shifts->audit($r->user(), 'cetak_struk', ['order_id' => $order->id], 'Permintaan cetak melalui tombol Cetak');

        return response()->noContent();
    }

    public function reverse(PosRequest $r, Order $order, PosReturnService $returns): JsonResource
    {
        return new JsonResource($returns->process($r->user(), $order, $r->validated(), $r->routeIs('pos.void')));
    }

    public function current(PosRequest $r, StoreProfile $store): JsonResource
    {
        $shift = DB::table('cash_shifts')->where('open_cashier_id', $r->user()->id)->first();

        return new JsonResource(['user' => ['name' => $r->user()->name, 'role' => $r->user()->role], 'store' => $store->get(), 'shift' => $shift ? $this->shifts->summary($shift) : null]);
    }

    public function open(PosRequest $r): JsonResource
    {
        return new JsonResource($this->shifts->open($r->user(), $r->opening_cash));
    }

    public function close(PosRequest $r): JsonResource
    {
        return new JsonResource($this->shifts->close($r->user(), $r->counted_cash, $r->note));
    }

    public function movement(PosRequest $r): JsonResource
    {
        return new JsonResource(DB::transaction(function () use ($r) {
            $shift = $this->shifts->lock($r->user());
            $id = DB::table('cash_movements')->insertGetId([...$r->validated(), 'shift_id' => $shift->id, 'created_at' => now(), 'updated_at' => now()]);

            return ['id' => $id];
        }, 3));
    }

    private function carts(PosRequest $r)
    {
        return DB::table('pos_held_carts')->where('cashier_id', $r->user()->id);
    }

    public function held(PosRequest $r): JsonResource
    {
        return new JsonResource($this->carts($r)->latest('id')->get()->map(fn ($v) => [...(array) $v, 'payload' => json_decode($v->payload, true)['items'] ?? json_decode($v->payload, true)]));
    }

    public function cart(PosRequest $r, int $id): JsonResource
    {
        $v = $this->carts($r)->where('id', $id)->firstOrFail();
        $draft = json_decode($v->payload, true);
        $payload = $draft['items'] ?? $draft;
        $units = ProductUnit::with('product', 'tiers')->whereKey(array_column($payload, 'product_unit_id'))->get()->keyBy('id');
        $lines = collect($payload)->map(function ($line) use ($units) {
            $unit = $units->get($line['product_unit_id']);
            if (! $unit) {
                throw ValidationException::withMessages(['items' => 'Satuan dalam transaksi ditahan tidak tersedia.']);
            }

            return ['unit' => new UnitResource($unit), 'name' => $unit->product->name, 'quantity' => $line['quantity']];
        });

        return new JsonResource([...(array) $v, 'payload' => $payload, 'lines' => $lines, 'draft' => collect($draft)->only(['discount', 'discount_type', 'customer_name', 'phone'])->all()]);
    }

    public function saveCart(PosRequest $r, ?int $id = null): JsonResource
    {
        $fields = ['label' => $r->label, 'payload' => json_encode($r->safe()->except('label'), JSON_THROW_ON_ERROR), 'updated_at' => now()];
        if ($id) {
            $this->carts($r)->where('id', $id)->firstOrFail();
            $this->carts($r)->where('id', $id)->update($fields);
        } else {
            $id = $this->carts($r)->insertGetId([...$fields, 'cashier_id' => $r->user()->id, 'created_at' => now()]);
        }

        return new JsonResource(['id' => $id]);
    }

    public function deleteCart(PosRequest $r, int $id)
    {
        abort_unless($this->carts($r)->where('id', $id)->delete(), 404);

        return response()->noContent();
    }

    private function eligible()
    {
        return Order::where('channel', 'online')->where('fulfillment', 'pickup')->where('payment_method', 'cod')->whereIn('status', ['pending', 'dikonfirmasi', 'diproses'])->whereNull('shift_id');
    }

    public function pickup(PosRequest $r)
    {
        return OrderResource::collection($this->eligible()->with('items')->where(fn ($q) => $q->where('code', $r->q)->orWhere('phone', IndonesianPhone::normalize($r->q)))->limit(20)->get());
    }

    public function complete(PosRequest $r, int $id): OrderResource
    {
        return DB::transaction(function () use ($r, $id) {
            $shift = $this->shifts->lock($r->user());
            $order = $this->eligible()->lockForUpdate()->findOrFail($id);
            $order->forceFill(['shift_id' => $shift->id, 'cashier_id' => $r->user()->id, 'receipt_number' => $this->sales->number()]);
            $this->sales->pay($order, $r->validated('payments'));
            $this->shifts->audit($r->user(), 'pickup_selesai', ['order_id' => $id]);

            return new OrderResource($order->load('items', 'payments'));
        }, 3);
    }
}

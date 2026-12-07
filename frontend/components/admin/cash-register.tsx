"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Store, ScanLine, ShoppingBasket, Pause, History, Wallet, DoorOpen, PackageCheck, LogOut, Clock3, CreditCard } from "lucide-react";
import { ProductTile } from "@/components/pos/product-tile";
import { api, rupiah } from "@/lib/api";
import { alert } from "@/lib/alert";
import { useQuery } from "@tanstack/react-query";
import type { Category, Collection, Product, Quote, Unit } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Failure, Field, Pagination } from "@/components/feedback";
import { FormDialog as EditorDialog } from "@/lib/alert/form-dialog";
import { EmptyState, SkeletonCard } from "./primitives";
import { Payment } from "@/components/pos/payment";
import { RegisterTools } from "@/components/pos/tools";
import {
  pos,
  usePos,
  usePosAction,
  type Settings,
  type Shift,
  type Ticket,
} from "@/components/pos/shared";

export type Line = { unit: Unit; name: string; quantity: string };
type Summary = {
  shift: Shift | null;
  store: Settings;
  user: { name: string; role: string };
};
type Totals = Quote & { discount_amount: number; rounding_amount: number };
export function CashRegister() {
  const summary = usePos<Summary>("summary");
  const [lines, setLines] = useState<Line[]>([]);
  const [chosen, select] = useState(0);
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, open] = useState("");
  const [ticket, setTicket] = useState<Ticket>();
  const [discount, setDiscount] = useState("0");
  const [discountType, setType] = useState("persen");
  const [label, setLabel] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const key = useRef("");
  const heldId = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [online, setOnline] = useState(true);
  const [clock, setClock] = useState("");
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/Jakarta",
        }),
      );
    tick();
    const id = setInterval(tick, 15000);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 200);
    return () => clearTimeout(id);
  }, [search]);
  const products = useQuery({
    queryKey: ["pos", "products", term, category, page],
    queryFn: () =>
      api<Collection<Product>>(
        "/pos/products?" +
          new URLSearchParams({ search: term, category, page: String(page) }),
        "GET",
        undefined,
        true,
      ),
    staleTime: 15000,
  });
  const cats = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<{ data: Category[] }>("/categories"),
  });
  const held = usePos<{ id: number }[]>("held-carts");
  const items = lines.map((l) => ({
    product_unit_id: l.unit.id,
    quantity: l.quantity,
  }));
  const draft = {
    items,
    discount: Number(discount),
    discount_type: discountType,
  };
  const valid =
    lines.length > 0 &&
    lines.every(
      (l) => /^\d{1,5}(\.\d{1,3})?$/.test(l.quantity) && Number(l.quantity) > 0,
    );
  const quote = useQuery({
    queryKey: ["pos", "quote", draft],
    queryFn: () => pos<Totals>("quote", "POST", draft),
    enabled: valid && online,
    retry: false,
  });
  const totals = valid && !quote.isError ? quote.data?.data : undefined;
  const state = summary.data?.data;
  const canPay = !!totals && !!state?.shift && online && !quote.isFetching;
  function reset() {
    setLines([]);
    setDiscount("0");setType('persen');setLabel('');
    setPhone("");
    setName("");
    setEmail("");
    setPassword("");
    key.current = "";
    heldId.current = null;
    open("");
    input.current?.focus();
  }
  const sale = usePosAction<Ticket>("Mencatat pembayaran…", (value) => {
    reset();
    setTicket(value);
    open("struk");
  });
  const hold = usePosAction("Menahan transaksi…", reset);
  const logout = usePosAction("Keluar dari kasir…", () =>
    location.replace("/admin/login?tujuan=kasir"),
  );
  function update(id: number, quantity: string) {
    setLines((ls) =>
      ls.map((l) => (l.unit.id === id ? { ...l, quantity } : l)),
    );
    select(id);
  }
  function bump(delta: number) {
    const l = lines.find((l) => l.unit.id === chosen);
    if (l)
      update(
        chosen,
        String(
          Math.max(l.unit.fractional ? 0.001 : 1, Number(l.quantity) + delta),
        ),
      );
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (dialog || !online || document.querySelector(".swal2-container"))
        return;
      if (["F2", "F4", "F8", "F9"].includes(e.key)) {
        e.preventDefault();
        if (e.key === "F2") input.current?.focus();
        if (e.key === "F4" && canPay) open("bayar");
        if (e.key === "F8" && valid) open("tahan");
        if (e.key === "F9") open("Ditahan");
      }
      if (
        !["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement).tagName,
        ) &&
        ["+", "-"].includes(e.key)
      ) {
        e.preventDefault();
        bump(e.key === "+" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function add(p: Product, u: Unit) {
    if (Number(u.stock) <= 0) return;
    const oldLine = lines.find((l) => l.unit.id === u.id);
    if (oldLine && Number(oldLine.quantity) + 1 > Number(u.stock)) {
      void alert.warning(
        "Stok tidak mencukupi",
        p.name + " · Tersisa " + Number(u.stock) + " " + u.name,
      );
      return;
    }
    select(u.id);
    setLines((ls) => {
      const old = ls.find((l) => l.unit.id === u.id);
      return old
        ? ls.map((l) =>
            l === old
              ? {
                  ...l,
                  quantity: String(Number((Number(l.quantity) + 1).toFixed(3))),
                }
              : l,
          )
        : [
            ...ls,
            {
              name: p.name,
              unit: u,
              quantity: String(Math.min(1, Number(u.stock))),
            },
          ];
    });
  }
  async function scan() {
    try {
      const hits = await pos<Product[]>(
        "products?barcode=" + encodeURIComponent(search),
      );
      for (const p of hits.data) {
        const u = p.units.find((x) => x.barcode === search);
        if (u) {
          if (Number(u.stock) <= 0)
            await alert.warning("Stok satuan ini habis");
          else add(p, u);
          setSearch("");
          return;
        }
      }
      await alert.info("Barcode tidak ditemukan");
    } catch (e) {
      await alert.handleError(e);
    }
  }
  if (summary.isPending) return <SkeletonCard />;
  if (summary.isError || !state)
    return <Failure error={summary.error} retry={summary.refetch} />;
  return (
    <div className="pos-shell admin-frame">
      <header className="pos-top">
        <div>
          <div className="pos-identity"><span className="pos-emblem"><Store size={25}/></span><div><span>{state.store.name}</span><h1>Meja kasir</h1></div></div>
          <p>
            {state.user.name}<Clock3 size={14}/> {clock} WIB <strong className="pos-shift" data-open={!!state.shift}>{state.shift ? "Shift terbuka" : "Shift tertutup"}</strong>
          </p>
        </div>
        <div className="pos-tools">
          {state.user.role === "admin" && (
            <Link href="/admin">Panel admin</Link>
          )}
          <Button
            variant="outline"
            onClick={async () => {
              if (
                await alert.confirm({
                  title: "Keluar dari kasir?",
                  text: lines.length
                    ? "Keranjang aktif akan ditinggalkan."
                    : state.shift
                      ? "Shift Anda masih terbuka."
                      : undefined,
                })
              )
                logout.mutate({ path: "logout" });
            }}
          >
            <LogOut size={16}/> Keluar
          </Button>
        </div>
      </header>
      {!online && (
        <p role="alert">
          Koneksi terputus. Sambungkan kembali untuk mencatat pembayaran.
        </p>
      )}
      <nav className="pos-tools" aria-label="Operasional kasir">
        {[
          "Ditahan",
          "Ambil di toko",
          "Riwayat",
          ...(state.shift
            ? ["Kas masuk/keluar", "Tutup shift"]
            : ["Buka shift"]),
        ].map((v) => (
          <Button key={v} variant="outline" onClick={() => open(v)}>
            {v==="Ditahan"?<Pause size={16}/>:v==="Ambil di toko"?<PackageCheck size={16}/>:v==="Riwayat"?<History size={16}/>:v==="Kas masuk/keluar"?<Wallet size={16}/>:<DoorOpen size={16}/>} {v}
            {v === "Ditahan" ? " (" + (held.data?.data.length ?? 0) + ")" : ""}
          </Button>
        ))}
      </nav>
      <div className="pos-panels">
        <section className="admin-panel pos-catalog">
          <div className="pos-heading"><h2>Katalog produk</h2>{products.data&&<span>{products.data.meta.total} produk</span>}</div>
          <label className="pos-search"><ScanLine size={21}/><Input
            ref={input}
            type="search"
            autoFocus
            aria-label="Cari produk atau pindai barcode"
            placeholder="Cari produk, SKU, atau pindai barcode…"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && search.trim()) void scan();
            }}
          />
          </label><div className="pos-categories">
            {[{ id: 0, name: "Semua" }, ...(cats.data?.data ?? [])].map((c) => (
              <button
                className="pos-pill"
                key={c.id}
                aria-pressed={category === String(c.id || "")}
                onClick={() => {
                  setCategory(String(c.id || ""));
                  setPage(1);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          {products.isPending ? (
            <SkeletonCard />
          ) : products.isError ? (
            <Failure error={products.error} retry={products.refetch} />
          ) : (
            <>
              {!products.data.data.length && (
                <EmptyState>Produk tidak ditemukan.</EmptyState>
              )}
              <div className="pos-products">
                {products.data.data.map(product=><ProductTile key={product.id} product={product} threshold={state.store.low_stock_threshold} add={add}/>)}
              </div>
              <Pagination
                page={page}
                last={products.data.meta.last_page}
                onPage={setPage}
              />
            </>
          )}
          <small>
            F2 cari · F4 bayar · F8 tahan · F9 ditahan · +/− jumlah · Esc tutup
          </small>
        </section>
        <section className="admin-panel pos-cart">
          <div className="pos-heading"><h2><ShoppingBasket size={21}/> Keranjang</h2><span>{lines.length} item</span></div>
          {!lines.length && (
            <div className="pos-empty"><ShoppingBasket size={30} aria-hidden/><strong>Keranjang masih kosong</strong><p>Pilih produk atau pindai barcode untuk memulai.</p></div>
          )}
          {lines.map((l) => {
            const item = totals?.items.find(
              (i) => i.product_unit_id === l.unit.id,
            );
            return (
              <article className="pos-cart-line" key={l.unit.id}>
                <strong>
                  {l.name} · {l.unit.name}
                </strong>
                <p>
                  {rupiah(item?.unit_price ?? l.unit.price)} × {l.quantity}
                  {item && " = " + rupiah(item.line_total)}
                </p>
                <div className="pos-row">
                  <Button
                    variant="outline"
                    aria-label={"Kurangi " + l.name}
                    onClick={() =>
                      update(
                        l.unit.id,
                        String(
                          Math.max(
                            l.unit.fractional ? 0.001 : 1,
                            Number(l.quantity) - 1,
                          ),
                        ),
                      )
                    }
                  >
                    −
                  </Button>
                  <Input
                    aria-label={"Jumlah " + l.name}
                    type="number"
                    step={l.unit.fractional ? ".001" : "1"}
                    value={l.quantity}
                    onFocus={() => select(l.unit.id)}
                    onChange={(e) => update(l.unit.id, e.target.value)}
                  />
                  <Button
                    variant="outline"
                    aria-label={"Tambah " + l.name}
                    onClick={() =>
                      update(l.unit.id, String(Number(l.quantity) + 1))
                    }
                  >
                    +
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setLines((ls) => ls.filter((x) => x !== l))}
                  >
                    Hapus
                  </Button>
                </div>
              </article>
            );
          })}
          {!!lines.length && (
            <>
              <div className="pos-row">
                <Field label="Diskon transaksi">
                  <Input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                </Field>
                <select
                  aria-label="Jenis diskon"
                  value={discountType}
                  onChange={(e) => setType(e.target.value)}
                >
                  <option value="persen">Persen</option>
                  <option value="nominal">Rupiah</option>
                </select>
              </div>
              <details>
                <summary>Pelanggan dan persetujuan diskon</summary>
                <Field label="Nama pelanggan">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field label="No. HP">
                  <Input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </Field>
                {state.user.role !== "admin" && (
                  <>
                    <Field label="Email admin pemberi persetujuan">
                      <Input
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </Field>
                    <Field label="Kata sandi admin">
                      <Input
                        type="password"
                        autoComplete="off"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </Field>
                  </>
                )}
              </details>
            </>
          )}
          {lines.length>0&&!valid&&<p role="alert">Masukkan jumlah positif dengan maksimal tiga angka desimal.</p>}
          {valid && quote.isError && (
            <Failure error={quote.error} retry={quote.refetch} />
          )}
          {totals && (
            <div>
              <p>
                Hemat grosir{" "}
                {rupiah(
                  Math.round(
                    lines.reduce(
                      (s, l) => s + l.unit.price * Number(l.quantity),
                      0,
                    ),
                  ) - totals.subtotal,
                )}
              </p>
              <p>
                Subtotal {rupiah(totals.subtotal)} · Diskon{" "}
                {rupiah(totals.discount_amount)} · Pembulatan{" "}
                {rupiah(totals.rounding_amount)}
              </p>
            </div>
          )}
          <strong className="pos-total">
            <span>Total belanja</span>{totals ? rupiah(totals.total) : valid ? "…" : lines.length ? "—" : rupiah(0)}
          </strong>
          <Button className="pos-pay" disabled={!canPay} onClick={() => open("bayar")}>
            <CreditCard size={18}/> Bayar
          </Button>
          <div className="pos-row">
            <Button
              variant="outline"
              disabled={!valid || !online}
              onClick={() => open("tahan")}
            >
              Tahan
            </Button>
            <Button
              variant="ghost"
              disabled={!lines.length}
              onClick={async () => {
                if (
                  await alert.confirm({
                    title: "Kosongkan keranjang?",
                    danger: true,
                  })
                )
                  reset();
              }}
            >
              Kosongkan
            </Button>
          </div>
        </section>
      </div>
      {dialog === "bayar" && totals && (
        <Payment
          total={totals.total}
          busy={sale.isPending || !online}
          store={state.store}
          close={() => open("")}
          submit={(payments) => {
            key.current ||= crypto.randomUUID();
            sale.mutate({
              path: "sales",
              body: {
                ...draft,
                expected_total: totals.total,
                idempotency_key: key.current,
                payments,
                customer_name: name || null,
                phone: phone || null,
                held_id: heldId.current,
                admin_email: email || null,
                admin_password: password || null,
              },
            });
          }}
        />
      )}
      {dialog === "tahan" && (
        <EditorDialog title="Tahan transaksi" onClose={() => open("")}>
          <Field label="Label transaksi">
            <Input
              value={label}
              maxLength={80}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <Button
            disabled={!label.trim() || hold.isPending}
            onClick={() =>
              hold.mutate({
                path:
                  "held-carts" + (heldId.current ? "/" + heldId.current : ""),
                method: heldId.current ? "PUT" : "POST",
                body: { ...draft,label, customer_name:name||null, phone:phone||null },
              })
            }
          >
            Simpan
          </Button>
        </EditorDialog>
      )}
      {dialog === "struk" && ticket && (
        <EditorDialog title="Pembayaran berhasil" onClose={() => open("")}>
          <p>
            {ticket.receipt_number} · Kembalian {rupiah(ticket.change_amount)}
          </p>
          <div className="pos-row">
            <Button asChild>
              <Link href={"/kasir/struk/" + ticket.id}>Cetak struk</Link>
            </Button>
            <Button variant="outline" onClick={reset}>
              Transaksi baru
            </Button>
          </div>
        </EditorDialog>
      )}
      {dialog && !["bayar", "struk", "tahan"].includes(dialog) && (
        <RegisterTools
          mode={dialog}
          state={state}
          close={() => open("")}
          restore={async (id, label, restored, draft) => {
            if (
              lines.length &&
              !(await alert.confirm({ title: "Ganti isi keranjang aktif?" }))
            )
              return;
            reset();
            heldId.current = id;
            setLabel(label);
            setLines(restored);
            setDiscount(String(draft.discount??0));setType(draft.discount_type??'persen');setName(draft.customer_name??'');setPhone(draft.phone??'');
          }}
        />
      )}
    </div>
  );
}

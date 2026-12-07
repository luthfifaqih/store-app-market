"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Failure, Field, Loading, Pagination } from "@/components/feedback";
import { FormDialog as EditorDialog } from "@/lib/alert/form-dialog";
import { alert } from "@/lib/alert";
import { api, rupiah } from "@/lib/api";
import { useQuery } from "@tanstack/react-query";
import type { Line } from "@/components/admin/cash-register";
import type { Collection } from "@/lib/types";
import {
  methodName,
  pos,
  usePos,
  usePosAction,
  type Shift,
  type Settings,
  type Ticket,
} from "./shared";
import { Payment } from "./payment";
import { printPage } from "./print";

type HeldDetails = {discount?:number;discount_type?:string;customer_name?:string;phone?:string};
type Held = {
  id: number;
  label: string;
  updated_at: string;
  payload: unknown[];
};
type State = { shift: Shift | null; store: Settings; user: { role: string } };
export function RegisterTools({
  mode,
  state,
  close,
  restore,
}: {
  mode: string;
  state: State;
  close: () => void;
  restore: (id: number, label: string, lines: Line[],draft:HeldDetails) => Promise<void>;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [type, setType] = useState("kas_masuk");
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [scope, setScope] = useState(state.shift ? "shift" : "all");
  const [report, setReport] = useState<Shift>();
  const [order, select] = useState<Ticket>();
  const [reverse, setReverse] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState("tunai");
  const [qty, setQty] = useState<Record<number, string>>({});
  const [restock, setRestock] = useState<Record<number, boolean>>({});
  const held = usePos<Held[]>("held-carts", mode === "Ditahan");
  const history = useQuery({
    queryKey: ["pos", "history", scope, page],
    queryFn: () =>
      api<Collection<Ticket>>(
        "/pos/sales?scope=" + scope + "&page=" + page,
        "GET",
        undefined,
        true,
      ),
    enabled: mode === "Riwayat",
  });
  const pickup = usePos<Ticket[]>(
    "pickup-orders?q=" + encodeURIComponent(term),
    mode === "Ambil di toko" && !!term,
  );
  const act = usePosAction<Shift>("Menyimpan perubahan…", (v) => {
    if (mode === "Tutup shift") setReport(v);
    else if (mode !== "Ditahan") close();
  });
  const complete = usePosAction<Ticket>("Menerima pembayaran…", (v) => {
    select(v);
    setReverse("paid");
  });
  const [paying, setPaying] = useState(false);
  const entries =
    order?.items.map((i) => ({
      ...i,
      id: (i as typeof i & { id: number }).id,
    })) ?? [];
  const shift = report ?? state.shift;
  const busy = act.isPending || complete.isPending;
  if (paying && order && reverse !== "paid")
    return (
      <Payment
        total={order.total}
        store={state.store}
        busy={busy}
        close={() => setPaying(false)}
        submit={(payments) =>
          complete.mutate({
            path: "pickup-orders/" + order.id + "/complete",
            body: { payments },
          })
        }
      />
    );
  return (
    <EditorDialog title={mode} wide={mode === "Riwayat"} onClose={close}>
      <div className="form-stack">
        {["Buka shift", "Kas masuk/keluar", "Tutup shift"].includes(mode) && (
          <>
            {shift && mode === "Tutup shift" && (
              <article className="pos-shift-report">
                <strong>Shift #{shift.id}</strong>
                <p>
                  {shift.transaction_count} transaksi · Modal{" "}
                  {rupiah(shift.opening_cash)}
                </p>
                {Object.entries(shift.payments).map(([m, v]) => (
                  <p key={m}>
                    {methodName[m]} · {rupiah(Number(v))}
                  </p>
                ))}
                <p>
                  Kas masuk {rupiah(shift.cash_in)} · Kas keluar{" "}
                  {rupiah(shift.cash_out)} · Refund {rupiah(shift.cash_refunds)}
                </p>
                {report&&<p>Kas fisik {rupiah(amount?Number(amount):0)}</p>}
                <strong>Kas seharusnya {rupiah(shift.expected_cash)}</strong>
                <p>
                  Selisih{" "}
                  {rupiah(
                    report?.difference ?? Number(amount) - shift.expected_cash,
                  )}
                </p>
              </article>
            )}
            {report ? (
              <Button onClick={printPage}>Cetak laporan shift</Button>
            ) : (
              <>
                {mode === "Kas masuk/keluar" && (
                  <Field label="Jenis pergerakan">
                    <select
                      className="control"
                      value={type}
                      onChange={(e) => setType(e.target.value)}
                    >
                      <option value="kas_masuk">Kas masuk</option>
                      <option value="kas_keluar">Kas keluar</option>
                    </select>
                  </Field>
                )}
                <Field
                  label={
                    mode === "Buka shift"
                      ? "Modal awal (Rp)"
                      : mode === "Tutup shift"
                        ? "Uang fisik (Rp)"
                        : "Nominal (Rp)"
                  }
                >
                  <Input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </Field>
                {mode !== "Buka shift" && (
                  <Field
                    label={
                      mode === "Tutup shift" ? "Catatan (opsional)" : "Alasan"
                    }
                  >
                    <Input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </Field>
                )}
                <Button
                  disabled={
                    busy ||
                    !/^\d+$/.test(amount) ||
                    (mode === "Kas masuk/keluar" && !note.trim())
                  }
                  onClick={async () => {
                    if (
                      mode === "Tutup shift" &&
                      !(await alert.confirm({
                        title: "Tutup shift ini?",
                        text: "Selisih kas akan dicatat.",
                      }))
                    )
                      return;
                    if (mode === "Buka shift")
                      act.mutate({
                        path: "shifts/open",
                        body: { opening_cash: Number(amount) },
                      });
                    else if (mode === "Tutup shift")
                      act.mutate({
                        path: "shifts/close",
                        body: { counted_cash: Number(amount), note },
                      });
                    else
                      act.mutate({
                        path: "cash-movements",
                        body: { type, amount: Number(amount), reason: note },
                      });
                  }}
                >
                  Simpan
                </Button>
              </>
            )}
          </>
        )}
        {mode === "Ditahan" &&
          (held.isPending ? (
            <Loading />
          ) : held.isError ? (
            <Failure error={held.error} retry={held.refetch} />
          ) : held.data.data.length ? (
            held.data.data.map((h) => (
              <article key={h.id}>
                <strong>{h.label}</strong>
                <p>
                  {h.payload.length} item · {h.updated_at}
                </p>
                <div className="pos-row">
                  <Button
                    onClick={async () => {
                      try {
                        const result = await pos<{ lines: Line[];draft:HeldDetails }>(
                          "held-carts/" + h.id,
                        );
                        await restore(h.id, h.label, result.data.lines,result.data.draft);
                      } catch (e) {
                        await alert.handleError(e);
                      }
                    }}
                  >
                    Lanjutkan
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await alert.confirm({
                          title: "Hapus transaksi ditahan?",
                          danger: true,
                        })
                      )
                        act.mutate({
                          path: "held-carts/" + h.id,
                          method: "DELETE",
                        });
                    }}
                  >
                    Hapus
                  </Button>
                </div>
              </article>
            ))
          ) : (
            <p>Belum ada transaksi ditahan.</p>
          ))}
        {mode === "Ambil di toko" && (
          <>
            <form
              className="pos-row"
              onSubmit={(e) => {
                e.preventDefault();
                setTerm(search.trim());
                select(undefined);
                setPaying(false);
                setReverse("");
              }}
            >
              <Input
                aria-label="Kode pesanan atau nomor HP"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Kode pesanan atau nomor HP"
              />
              <Button type="submit" disabled={search.trim().length < 3}>
                Cari
              </Button>
            </form>
            {term &&
              (pickup.isPending ? (
                <Loading />
              ) : pickup.isError ? (
                <Failure error={pickup.error} />
              ) : pickup.data.data.length ? (
                pickup.data.data.map((o) => (
                  <Button
                    variant="outline"
                    key={o.id}
                    onClick={() => select(o)}
                  >
                    {o.code} · {o.customer_name} · {rupiah(o.total)}
                  </Button>
                ))
              ) : (
                <p>Pesanan yang dapat diambil tidak ditemukan.</p>
              ))}
          </>
        )}
        {mode === "Riwayat" && (
          <Field label="Periode transaksi">
            <select
              className="control"
              value={scope}
              onChange={(e) => {
                setPage(1);
                setScope(e.target.value);
              }}
            >
              <option value="shift">Shift berjalan</option>
              <option value="all">Semua shift</option>
            </select>
          </Field>
        )}
        {mode === "Riwayat" &&
          (history.isPending ? (
            <Loading />
          ) : history.isError ? (
            <Failure error={history.error} />
          ) : (
            <>
              {!history.data.data.length && <p>Belum ada transaksi.</p>}
              {history.data.data.map((o) => (
                <Button
                  key={o.id}
                  variant="outline"
                  onClick={() => {
                    select(o);
                    setReverse("");
                    setQty({});
                  }}
                >
                  {o.receipt_number ?? o.code} · {rupiah(o.total)}
                </Button>
              ))}
              <Pagination
                page={page}
                last={history.data.meta.last_page}
                onPage={setPage}
              />
            </>
          ))}
        {order && (
          <article className="form-stack">
            <strong>
              {order.receipt_number ?? order.code} · {order.customer_name}
            </strong>
            {entries.map((i) => (
              <p key={i.id}>
                {i.product_name} · {Number(i.quantity)} {i.unit_name} ·{" "}
                {rupiah(i.line_total)}
              </p>
            ))}
            <strong>Total {rupiah(order.total)}</strong>
            {mode === "Ambil di toko" && reverse !== "paid" ? (
              <Button
                disabled={!state.shift || busy}
                onClick={() => setPaying(true)}
              >
                Terima pembayaran &amp; selesaikan
              </Button>
            ) : (
              <Button asChild>
                <Link href={"/kasir/struk/" + order.id}>Cetak ulang struk</Link>
              </Button>
            )}
            {mode === "Riwayat" &&
              order.channel === "pos" &&
              order.status === "selesai" &&
              state.shift && (
                <div className="pos-row">
                  {["void", "return"].map((m) => (
                    <Button
                      key={m}
                      variant="outline"
                      onClick={() => setReverse(m)}
                    >
                      {m === "void" ? "Void" : "Retur"}
                    </Button>
                  ))}
                </div>
              )}
            {["void", "return"].includes(reverse) && (
              <>
                {entries.map((i) => (
                  <div className="pos-row" key={i.id}>
                    <span>{i.product_name}</span>
                    {reverse === "return" && (
                      <Input
                        type="number"
                        aria-label={"Jumlah retur " + i.product_name}
                        min={0}
                        max={i.quantity}
                        step=".001"
                        value={qty[i.id] ?? ""}
                        onChange={(e) =>
                          setQty({ ...qty, [i.id]: e.target.value })
                        }
                      />
                    )}
                    <label>
                      <input
                        type="checkbox"
                        checked={restock[i.id] ?? true}
                        onChange={(e) =>
                          setRestock({ ...restock, [i.id]: e.target.checked })
                        }
                      />{" "}
                      Kembalikan stok
                    </label>
                  </div>
                ))}
                <Field label="Metode refund">
                  <select
                    value={method}
                    className="control"
                    onChange={(e) => setMethod(e.target.value)}
                  >
                    {["tunai", "transfer", "qris", "debit"].map((m) => (
                      <option key={m} value={m}>
                        {methodName[m]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Alasan">
                  <Input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </Field>
                {state.user.role !== "admin" && (
                  <>
                    <Field label="Email admin">
                      <Input
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </Field>
                    <Field label="Kata sandi admin">
                      <Input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </Field>
                  </>
                )}
                <Button
                  disabled={busy || !note.trim()}
                  onClick={async () => {
                    if (
                      await alert.confirm({
                        title:
                          "Proses " +
                          (reverse === "void" ? "void" : "retur") +
                          "?",
                        danger: true,
                      })
                    ) {
                      act.mutate({
                        path: "sales/" + order.id + "/" + reverse,
                        body: {
                          reason: note,
                          method,
                          admin_email: email || null,
                          admin_password: password || null,
                          items: entries
                            .filter(
                              (i) =>
                                reverse === "void" || Number(qty[i.id]) > 0,
                            )
                            .map((i) => ({
                              order_item_id: i.id,
                              restock: restock[i.id] ?? true,
                              quantity:
                                reverse === "void" ? i.quantity : qty[i.id],
                            })),
                        },
                      });
                    }
                  }}
                >
                  Setujui dan proses
                </Button>
              </>
            )}
          </article>
        )}
      </div>
    </EditorDialog>
  );
}

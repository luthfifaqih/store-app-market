"use client";
import Link from "next/link";
import { ArrowLeft, Printer, Send, Store } from "lucide-react";
import { usePos, usePosAction, methodName, type Settings, type Ticket } from "./shared";
import { printPage } from "./print";
import { Failure, Loading } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { dateWib } from "@/lib/admin";
import { rupiah } from "@/lib/api";
export function PosReceipt({ id }: { id: string }) {
  const print = usePosAction<void>("Menyiapkan cetakan…", printPage);
  const query = usePos<{ order: Ticket; store: Settings }>(
    "sales/" + id + "/receipt",
  );
  if (query.isPending) return <Loading />;
  if (query.isError)
    return <Failure error={query.error} retry={query.refetch} />;
  const { order: o, store: s } = query.data.data;
  const width = Number(s.receipt_width) === 58 ? 58 : 80;
  const message = [
    s.name,
    o.receipt_number,
    ...o.items.map(
      (i) =>
        i.product_name +
        " × " +
        Number(i.quantity) +
        " · " +
        rupiah(i.line_total),
    ),
    "Total " + rupiah(o.total),
    s.receipt_footer,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <>
      <header className="pos-no-print receipt-toolbar"><div><Link className="receipt-back" href="/kasir"><ArrowLeft size={16}/> Kembali ke kasir</Link><h1>Pratinjau struk</h1><p>Kertas thermal {width} mm</p></div><div className="pos-tools">

        <Button disabled={print.isPending} onClick={() => print.mutate({path:"sales/"+id+"/receipt/print"})}><Printer size={16}/> Cetak struk</Button>
        {o.phone && (
          <a
            target="_blank"
            rel="noreferrer"
            href={
              "https://wa.me/" +
              o.phone.replace(/^0/, "62").replace(/\D/g, "") +
              "?text=" +
              encodeURIComponent(message)
            }
          >
            <Send size={16}/> WhatsApp
          </a>
        )}
      </div></header>
      <style media="print">{`@page { size: auto; margin: 0; } body, .pos-stage { width: ${width}mm; min-width: 0; }`}</style>
      <article className="pos-receipt" style={{ width: width + "mm" }}>
        <header className="receipt-brand"><Store size={24} aria-hidden/><h2>{s.name}</h2>{s.address&&<p>{s.address}</p>}{s.phone&&<p>{s.phone}</p>}</header>
        <hr />
        <dl className="receipt-pairs"><div><dt>No. struk</dt><dd>{o.receipt_number ?? o.code}</dd></div><div><dt>Tanggal</dt><dd>{dateWib(o.completed_at ?? o.created_at, true)} WIB</dd></div><div><dt>Kasir</dt><dd>{o.cashier_name}</dd></div></dl>
        <hr />
        {o.items.map((i) => (
          <div className="receipt-item" key={i.product_unit_id}>
            <strong>{i.product_name}</strong><div><span>{Number(i.quantity).toLocaleString("id-ID")} {i.unit_name} × {rupiah(i.unit_price)}</span><b>{rupiah(i.line_total)}</b></div>
          </div>
        ))}
        <hr />
        <dl className="receipt-pairs"><div><dt>Subtotal</dt><dd>{rupiah(o.subtotal)}</dd></div>
        {!!o.discount_amount&&<div><dt>Diskon</dt><dd>−{rupiah(o.discount_amount)}</dd></div>}
        {!!o.rounding_amount&&<div><dt>Pembulatan</dt><dd>{rupiah(o.rounding_amount)}</dd></div>}
        <div className="receipt-grand"><dt>Total</dt><dd>{rupiah(o.total)}</dd></div>
        {o.payments.map((p) => (
          <div key={p.method}><dt>{methodName[p.method]}{p.reference&&<small>Ref. {p.reference}</small>}</dt><dd>{rupiah(p.amount)}</dd></div>
        ))}
        <div><dt>Diterima</dt><dd>{rupiah(o.paid_amount)}</dd></div>
        <div><dt>Kembalian</dt><dd>{rupiah(o.change_amount)}</dd></div></dl>
        <hr />
        <footer>{s.receipt_footer}</footer>
      </article>
    </>
  );
}

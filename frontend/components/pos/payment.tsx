"use client";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/feedback";
import { Input } from "@/components/ui/input";
import { FormDialog as EditorDialog } from "@/lib/alert/form-dialog";
import { rupiah } from "@/lib/api";
import { methodName, type Settings, type Tender } from "./shared";

export function Payment({
  total,
  store,
  busy,
  close,
  submit,
}: {
  total: number;
  store: Settings;
  busy: boolean;
  close: () => void;
  submit: (values: Tender[]) => void;
}) {
  const [method, setMethod] = useState("tunai");
  const [amount, setAmount] = useState(String(total));
  const [cash, setCash] = useState("");
  const [reference, setReference] = useState("");
  const paid = Number(amount) + (method === "tunai" ? 0 : Number(cash));
  const change = paid - total;
  const valid =
    amount !== "" &&
    Number.isSafeInteger(Number(amount)) &&
    Number(amount) >= 0 &&
    Number.isSafeInteger(Number(cash)) &&
    Number(cash) >= 0 &&
    change >= 0 &&
    change <= (method === "tunai" ? Number(amount) : Number(cash)) &&
    (total === 0 ||
      (Number(amount) > 0 && (Number(cash) === 0 || Number(cash) > change))) &&
    (method !== "debit" || !!reference.trim());
  return (
    <EditorDialog title="Pembayaran" onClose={close}>
      <div className="form-stack">
        <strong className="pos-total">{rupiah(total)}</strong>
        <div className="pos-row">
          {["tunai", "qris", "transfer", "debit"].map((m) => (
            <Button
              key={m}
              variant={m === method ? "default" : "outline"}
              onClick={() => {
                setMethod(m);
                setAmount(String(total));
                setCash("");
              }}
            >
              {methodName[m]}
            </Button>
          ))}
        </div>
        {method === "qris" && store.qris_url && (
          <a href={store.qris_url} target="_blank" rel="noreferrer">
            <Image src={store.qris_url} unoptimized width={220} height={220} alt="Kode QRIS toko" style={{maxWidth:"100%",height:"auto"}}/>
            Perbesar QRIS
          </a>
        )}
        {method === "transfer" && (
          <p>
            {store.transfer_bank} {store.transfer_account}
          </p>
        )}
        <Field label={"Nominal " + methodName[method] + " (Rp)"}>
          <Input
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        {method === "tunai" ? (
          <div className="pos-row">
            {[total, 50000, 100000].map((v, i) => (
              <Button
                key={i}
                variant="outline"
                onClick={() => setAmount(String(v))}
              >
                {i === 0 ? "Uang pas" : rupiah(v)}
              </Button>
            ))}
          </div>
        ) : (
          <>
            <Field label="Tambahan tunai untuk pembayaran campuran (Rp)">
              <Input
                type="number"
                min={0}
                value={cash}
                onChange={(e) => setCash(e.target.value)}
              />
            </Field>
            <Field
              label={
                method === "debit"
                  ? "Nomor referensi debit (wajib)"
                  : "Nomor referensi (opsional)"
              }
            >
              <Input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                maxLength={100}
              />
            </Field>
          </>
        )}
        <strong>
          {change >= 0 ? "Kembalian " : "Kekurangan "}
          {rupiah(Math.abs(change))}
        </strong>
        <Button
          disabled={!valid || busy}
          onClick={() =>
            submit([
              {
                method,
                amount: Number(amount),
                reference: reference || undefined,
              },
              ...(method !== "tunai" && Number(cash) > 0
                ? [{ method: "tunai", amount: Number(cash) }]
                : []),
            ])
          }
        >
          Pembayaran diterima
        </Button>
      </div>
    </EditorDialog>
  );
}

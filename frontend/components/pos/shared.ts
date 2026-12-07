"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { useActionMutation } from "@/lib/alert/hooks";
import type { Order } from "@/lib/types";

export type Tender = { method: string; amount: number; reference?: string };
export type Ticket = Order & {
  receipt_number: string;
  cashier_name: string;
  shift_id: number;
  discount_amount: number;
  rounding_amount: number;
  change_amount: number;
  paid_amount: number;
  payments: Tender[];
};
export type Shift = {
  id: number;
  status: string;
  expected_cash: number;
  opening_cash: number;
  cash_in: number;
  cash_out: number;
  cash_refunds: number;
  payments: Record<string, number>;
  transaction_count: number;
  difference?: number;
};
export type Settings = {
  name: string;
  address: string | null;
  phone: string | null;
  receipt_width: number;
  receipt_footer: string;
  qris_url: string | null;
  transfer_bank: string | null;
  transfer_account: string | null;
  low_stock_threshold: number;
};
export const pos = <T>(path: string, method = "GET", body?: object) =>
  api<{ data: T }>("/pos/" + path, method, body, true).catch((error) => {
    if (
      error instanceof ApiError &&
      error.status === 422 &&
      error.fields.items?.some((message) => message.startsWith("Stok "))
    )
      throw new ApiError(409, error.message, error.fields);
    throw error;
  });
export function usePos<T>(path: string, enabled = true) {
  return useQuery({
    queryKey: ["pos", path],
    queryFn: () => pos<T>(path),
    enabled,
    retry: false,
  });
}
export function usePosAction<T>(title: string, done?: (value: T) => void) {
  const cache = useQueryClient();
  return useActionMutation(
    { loadingTitle: title, successMode: "none" },
    {
      networkMode: "always",
      mutationFn: async ({
        path,
        body,
        method,
      }: {
        path: string;
        body?: object;
        method?: string;
      }) => {
        if(!navigator.onLine)throw new ApiError(409,"Koneksi terputus. Sambungkan kembali sebelum melanjutkan.");
        return pos<T>(path, method ?? "POST", body);
      },
      onError: () => {void cache.invalidateQueries({queryKey:["pos","quote"]});void cache.invalidateQueries({queryKey:["pos","products"]});},
      onSuccess: (response) => {
        void cache.invalidateQueries();
        done?.(response?.data);
      },
    },
  );
}
export { methodName } from "@/lib/payment-method";

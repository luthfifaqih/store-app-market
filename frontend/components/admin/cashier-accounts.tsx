"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { alert } from "@/lib/alert";
import { useActionMutation } from "@/lib/alert/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Failure } from "@/components/feedback";
import {
  PageHeader,
  EditorDialog,
  SkeletonCard,
  DataTable,
} from "./primitives";
type Account = { id: number; name: string; email: string; active: boolean };
export function CashierAccounts() {
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () =>
      api<{ data: Account[] }>("/admin/users", "GET", undefined, true),
  });
  const [editor, edit] = useState<Account | null>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const save = useActionMutation(
    {
      loadingTitle: "Menyimpan akun…",
      successTitle: "Akun diperbarui",
      successMode: "toast",
    },
    {
      mutationFn: ({ id, body }: { id?: number; body: object }) =>
        api(
          "/admin/users" + (id ? "/" + id : ""),
          id ? "PATCH" : "POST",
          body,
          true,
        ),
      onSuccess: () => {
        edit(undefined);
        setPassword("");
        void cache.invalidateQueries({ queryKey: ["admin", "users"] });
      },
    },
  );
  function start(a: Account | null) {
    edit(a);
    setName(a?.name ?? "");
    setEmail(a?.email ?? "");
    setPassword("");
  }
  return (
    <>
      <PageHeader
        title="Pengguna"
        actions={<Button onClick={() => start(null)}>Tambah kasir</Button>}
      />
      <section className="admin-panel">
        {query.isPending ? (
          <SkeletonCard />
        ) : query.isError ? (
          <Failure error={query.error} />
        ) : (
          <DataTable
            headings={["Nama", "Email", "Status", "Aksi"]}
            label="Akun kasir"
          >
            {query.data.data.map((a) => (
              <tr key={a.id}>
                <td>{a.name}</td>
                <td>{a.email}</td>
                <td>{a.active ? "Aktif" : "Nonaktif"}</td>
                <td>
                  <Button variant="outline" onClick={() => start(a)}>
                    Edit
                  </Button>{" "}
                  <Button
                    variant="ghost"
                    disabled={save.isPending}
                    onClick={async () => {
                      if (
                        await alert.confirm({
                          title: a.active
                            ? "Nonaktifkan kasir?"
                            : "Aktifkan kasir?",
                          text: a.name,
                          danger: a.active,
                        })
                      )
                        save.mutate({ id: a.id, body: { active: !a.active } });
                    }}
                  >
                    {a.active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </section>
      {editor !== undefined && (
        <EditorDialog
          title={editor ? "Edit akun kasir" : "Tambah kasir"}
          onClose={() => edit(undefined)}
        >
          <form
            className="form-stack"
            noValidate
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                !name.trim() ||
                !email.includes("@") ||
                ((!editor || password) && password.length < 10)
              ) {
                await alert.validation({
                  Akun: "Lengkapi nama, email valid, dan kata sandi minimal 10 karakter.",
                });
                return;
              }
              if (
                editor &&
                password &&
                !(await alert.confirm({
                  title: "Reset kata sandi kasir?",
                  text: name,
                }))
              )
                return;
              save.mutate({
                id: editor?.id,
                body: { name, email, ...(password ? { password } : {}) },
              });
            }}
          >
            <Field label="Nama">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Field label={editor ? "Kata sandi baru (opsional)" : "Kata sandi"}>
              <Input
                autoComplete="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={save.isPending}>
              Simpan
            </Button>
          </form>
        </EditorDialog>
      )}
    </>
  );
}

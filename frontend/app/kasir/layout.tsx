import "../admin/admin.css";
import "./pos.css";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { fetchServerApi } from "@/lib/server-api";
export const metadata = {
  title: "Kasir",
  robots: { index: false, follow: false },
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookie = (await headers()).get("cookie");
  if (!cookie) redirect("/admin/login?tujuan=kasir");
  const response = await fetchServerApi(
    "/pos/me",
    {
      headers: {
        Accept: "application/json",
        Origin: process.env.ADMIN_FRONTEND_ORIGIN || "http://localhost:3000",
        Cookie: cookie,
      },
    },
    true,
  );
  if ([401, 403].includes(response.status)) redirect("/admin/login?tujuan=kasir");
  if (!response.ok) throw Error("Layanan kasir belum tersedia.");
  return (
    <main id="main" className="admin-stage pos-stage">
      {children}
    </main>
  );
}

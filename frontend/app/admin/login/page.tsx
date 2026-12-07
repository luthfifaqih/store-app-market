import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Sprout } from "lucide-react";
import { AdminLogin } from "@/components/admin/admin";

export const metadata: Metadata = { title: "Masuk admin", robots: { index: false, follow: false } };

export default async function LoginPage({searchParams}:{searchParams:Promise<{tujuan?:string}>}) {
  const kasir=(await searchParams).tujuan==='kasir';
  return <div className="admin-login">
    <div className="admin-login-inner">
      <header className="admin-login-header">
        <Link href="/" className="admin-login-brand"><Sprout size={28} aria-hidden />Pasar Sembako</Link>
        <Link href="/" className="admin-login-back"><ArrowLeft size={16} aria-hidden /> Kembali ke toko</Link>
      </header>
      <div className="admin-login-content">
        <div className="admin-login-intro">
          <p>Selamat datang<br />kembali.</p>
          <span>Kelola produk, stok, dan pesanan toko Anda.</span>
          <Image src="/admin-market.webp" width={900} height={600} sizes="(max-width: 700px) 30vw, 390px" loading="eager" alt="" />
        </div>
        <AdminLogin kasir={kasir} />
      </div>
    </div>
  </div>;
}

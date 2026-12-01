import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import logo from "@/assets/brand/logo-navy.png";
import { MemberForm } from "@/components/member-form";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: "Pendaftaran Jemaat",
  description: `Formulir pendaftaran jemaat ${site.name}.`,
  alternates: { canonical: "/daftar-jemaat" },
  robots: { index: false, follow: false },
};

/** Formulir pendaftaran jemaat, di form.everynationkg.com/daftar-jemaat. Tautan dan QR-nya ada di admin (Pendaftaran & QR). */
export default function DataJemaatPage() {
  return (
    <main className="min-h-dvh bg-cream-50">
      <div className="mx-auto w-full max-w-md px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <Link href={site.url} className="inline-block" aria-label={site.name}>
          <Image src={logo} alt={site.name} priority className="h-9 w-auto" />
        </Link>
        <h1 className="font-display mt-9 text-[2.25rem] leading-[1.05] font-bold tracking-tight text-ink">Pendaftaran Jemaat</h1>
        <p className="mt-2 text-[15px] text-ink-soft">Supaya kami bisa mengenal dan mendoakanmu.</p>
        <MemberForm />
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import logo from "@/assets/brand/logo-navy.png";
import { PrintButton } from "@/components/admin/print-button";
import { Icon } from "@/components/icons";
import { adminDb } from "@/lib/admin-auth";
import { displayUrl, memberFormUrl, qrSvg } from "@/lib/member-form-link";

export const metadata: Metadata = { title: "Poster pendaftaran" };

/** Poster A4 berisi QR formulir pendaftaran jemaat, tanpa menu admin, siap dicetak. */
export default async function PosterPage() {
  await adminDb();
  const url = await memberFormUrl();
  const svg = await qrSvg(url);

  return (
    <main className="min-h-dvh bg-white print:min-h-0">
      <style>{"@page { size: A4 portrait; margin: 18mm; }"}</style>
      <div className="flex items-center justify-between gap-3 border-b border-ink/8 px-4 py-3 print:hidden">
        <Link href="/admin/formulir" className="inline-flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-ink-soft hover:text-navy-700">
          <Icon.arrowLeft className="h-4 w-4" />
          Kembali
        </Link>
        <PrintButton />
      </div>

      <div className="mx-auto flex max-w-[640px] flex-col items-center px-6 py-14 text-center print:max-w-none print:py-0">
        <Image src={logo} alt="Every Nation Kelapa Gading" priority className="h-14 w-auto" />
        <h1 className="font-display mt-16 text-6xl leading-none font-bold tracking-tight text-navy-900 print:mt-20">Pendaftaran Jemaat</h1>
        <p className="mt-5 text-2xl text-ink-soft">Scan untuk mendaftar</p>
        <div className="mt-12 w-full max-w-[400px] [&_svg]:block [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-10 text-xl font-semibold break-all text-navy-700">{displayUrl(url)}</p>
      </div>
    </main>
  );
}

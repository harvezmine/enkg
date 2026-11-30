import type { Metadata } from "next";
import Link from "next/link";

import { CopyButton } from "@/components/copy-button";
import { DbError } from "@/components/admin/db-error";
import { AdminPageHeader, Badge, Card, EmptyState, SectionTitle } from "@/components/admin/ui";
import { Icon } from "@/components/icons";
import { adminDb } from "@/lib/admin-auth";
import { TABLES, type Person } from "@/lib/db-types";
import { conflictPrefix, createdByForm } from "@/lib/member-form";
import { displayUrl, memberFormUrl, qrSvg } from "@/lib/member-form-link";
import { formatDateShort, formatTime, isoDateWib } from "@/lib/utils";

export const metadata: Metadata = { title: "Formulir & QR" };

type Entry = Pick<Person, "id" | "full_name" | "created_at" | "form_filled_at" | "notes">;

/** Baru (dibuat dari formulir), perlu dicek (ada isian yang beda dari data lama), atau sekadar dilengkapi. */
function entryState(entry: Entry) {
  if (createdByForm(entry)) return { label: "Baru", tone: "green" as const };
  if (entry.notes?.includes(conflictPrefix(isoDateWib(entry.form_filled_at!)))) return { label: "Cek catatan", tone: "sun" as const };
  return { label: "Dilengkapi", tone: "gray" as const };
}

export default async function FormulirPage() {
  const supabase = await adminDb();
  const url = await memberFormUrl();
  const [svg, { data, error }] = await Promise.all([
    qrSvg(url),
    supabase
      .from(TABLES.people)
      .select("id, full_name, created_at, form_filled_at, notes")
      .not("form_filled_at", "is", null)
      .order("form_filled_at", { ascending: false })
      .limit(60),
  ]);
  const entries = (data ?? []) as Entry[];

  return (
    <>
      <AdminPageHeader title="Formulir jemaat" />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div
            className="w-44 shrink-0 rounded-2xl bg-white p-3 ring-1 ring-ink/8 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
            role="img"
            aria-label="QR code formulir data jemaat"
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <a href={url} target="_blank" rel="noopener noreferrer" className="font-display text-lg font-bold break-all text-navy-700 hover:underline">
              {displayUrl(url)}
            </a>
            <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
              <a href="/admin/formulir/qr" download className="btn btn-navy px-4 py-2.5 text-sm">
                <Icon.qr className="h-4 w-4" />
                Unduh QR
              </a>
              <a href="/admin/formulir/cetak" target="_blank" rel="noopener noreferrer" className="btn btn-outline px-4 py-2.5 text-sm">
                Cetak poster
              </a>
              <CopyButton value={url} label="Salin link" className="btn btn-outline px-4 py-2.5 text-sm" />
            </div>
          </div>
        </div>
      </Card>

      <section className="mt-8">
        <SectionTitle>Terakhir mengisi</SectionTitle>
        <DbError error={error} />
        {!error && !entries.length ? (
          <EmptyState title="Belum ada yang mengisi." />
        ) : (
          entries.length > 0 && (
            <Card>
              <ul className="divide-y divide-ink/6">
                {entries.map((entry) => {
                  const state = entryState(entry);
                  return (
                    <li key={entry.id}>
                      <Link href={`/admin/jemaat/${entry.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-cream-50">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-ink">{entry.full_name}</span>
                          <span className="tabular text-xs text-ink-soft">
                            {formatDateShort(entry.form_filled_at)}, {formatTime(entry.form_filled_at)}
                          </span>
                        </span>
                        <Badge tone={state.tone}>{state.label}</Badge>
                        <Icon.arrowRight className="h-4 w-4 shrink-0 text-ink-soft" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )
        )}
      </section>
    </>
  );
}

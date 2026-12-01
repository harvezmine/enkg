import type { Metadata } from "next";
import Link from "next/link";

import { CopyButton } from "@/components/copy-button";
import { DbError } from "@/components/admin/db-error";
import { AdminPageHeader, Badge, Card, EmptyState, SectionTitle } from "@/components/admin/ui";
import { Icon } from "@/components/icons";
import { adminDb } from "@/lib/admin-auth";
import { TABLES, type Person, type Relationship } from "@/lib/db-types";
import { findSamePerson, responseNumber } from "@/lib/member-form";
import { displayUrl, memberFormUrl, qrSvg } from "@/lib/member-form-link";
import { selectAll } from "@/lib/people-data";
import { formatDateShort, formatTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Pendaftaran & QR" };

type Row = Pick<Person, "id" | "full_name" | "nickname" | "phone" | "birth_date" | "form_filled_at">;

export default async function FormulirPage() {
  const supabase = await adminDb();
  const url = await memberFormUrl();
  const [svg, { data: people, error }, { data: couples }] = await Promise.all([
    qrSvg(url),
    selectAll<Row>((from, to) =>
      supabase.from(TABLES.people).select("id, full_name, nickname, phone, birth_date, form_filled_at").order("id").range(from, to),
    ),
    selectAll<Pick<Relationship, "person_id" | "relative_id">>((from, to) =>
      supabase.from(TABLES.relationships).select("person_id, relative_id").eq("kind", "pasangan").order("id").range(from, to),
    ),
  ]);
  const byId = new Map(people.map((person) => [person.id, person]));
  const spouseOf = (id: string) => {
    const rel = couples.find((r) => r.person_id === id || r.relative_id === id);
    return rel ? byId.get(rel.person_id === id ? rel.relative_id : rel.person_id) : undefined;
  };
  // Setiap isian = data baru. Yang mirip data lain hanya ditandai; admin yang memutuskan.
  const entries = people
    .filter((person) => person.form_filled_at)
    .sort((a, b) => b.form_filled_at!.localeCompare(a.form_filled_at!))
    .slice(0, 100)
    .map((entry) => {
      const spouse = spouseOf(entry.id);
      const same = findSamePerson(entry, people);
      // Pasangan dari isian ini dibandingkan dengan data lain, kecuali pengisinya sendiri.
      const sameSpouse = spouse ? findSamePerson(spouse, people.filter((p) => p.id !== entry.id)) : null;
      return { entry, spouse, same, sameSpouse };
    });

  return (
    <>
      <AdminPageHeader title="Pendaftaran jemaat" />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-col items-center gap-6 sm:flex-row">
          <div
            className="w-44 shrink-0 rounded-2xl bg-white p-3 ring-1 ring-ink/8 [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
            role="img"
            aria-label="QR code formulir pendaftaran jemaat"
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
        <SectionTitle>Terakhir mendaftar</SectionTitle>
        <DbError error={error} />
        {!error && !entries.length ? (
          <EmptyState title="Belum ada yang mendaftar." />
        ) : (
          entries.length > 0 && (
            <Card>
              <ul className="divide-y divide-ink/6">
                {entries.map(({ entry, spouse, same, sameSpouse }) => (
                  <li key={entry.id}>
                    <Link href={`/admin/jemaat/${entry.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-cream-50">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-ink">{entry.full_name}</span>
                        {spouse && <span className="block truncate text-sm text-ink-soft">& {spouse.full_name}</span>}
                        <span className="tabular block truncate text-xs text-ink-soft">
                          No. {responseNumber(entry.id)} · {formatDateShort(entry.form_filled_at)}, {formatTime(entry.form_filled_at)}
                          {same && ` · mirip ${same.full_name}`}
                          {sameSpouse && ` · pasangan mirip ${sameSpouse.full_name}`}
                        </span>
                      </span>
                      {(same || sameSpouse) && <Badge tone="sun">Mungkin dobel</Badge>}
                      <Icon.arrowRight className="h-4 w-4 shrink-0 text-ink-soft" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )
        )}
      </section>
    </>
  );
}

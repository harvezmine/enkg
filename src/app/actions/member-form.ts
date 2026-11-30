"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { TABLES } from "@/lib/db-types";
import { findSelf, newPersonRow, parseMemberForm, updateForExisting, type IntakeCandidate, type MemberFormField } from "@/lib/member-form";
import { todayWib } from "@/lib/people";
import { selectAll, syncMarriageDate } from "@/lib/people-data";
import { createAdminClient } from "@/lib/supabase/admin";

export type MemberFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<MemberFormField, string>>;
  /** Nama depan untuk ucapan terima kasih. */
  name?: string;
};

/*
 * Formulir publik: siapa pun bisa mengirim, jadi batasnya per IP. Longgar,
 * karena sehabis ibadah banyak jemaat mengisi lewat WiFi gereja yang sama.
 * Disimpan di memori proses; tiap worker PM2 menghitung sendiri.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 40;
const hits = new Map<string, number[]>();

async function overLimit() {
  const h = await headers();
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > MAX_PER_WINDOW;
}

const COLUMNS = "id, full_name, nickname, phone, birth_date, address, marital_status, married_on, notes";

export async function submitMemberForm(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  // Honeypot: bot mengisi field tersembunyi ini, manusia tidak.
  if (String(formData.get("website") ?? "").trim()) return { status: "success" };

  const today = todayWib();
  const parsed = parseMemberForm((key) => formData.get(key), today);
  if (!parsed.ok) return { status: "error", fieldErrors: parsed.fieldErrors, message: "Lengkapi isian yang ditandai." };
  if (await overLimit()) return { status: "error", message: "Terlalu banyak kiriman. Coba lagi beberapa menit lagi." };

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { status: "error", message: "Formulir belum bisa dipakai. Hubungi pengurus gereja." };
  }

  const { values } = parsed;
  const firstName = values.full_name.split(" ")[0];
  try {
    const supabase = createAdminClient();
    const people = await selectAll<IntakeCandidate>((from, to) =>
      supabase.from(TABLES.people).select(COLUMNS).order("id").range(from, to),
    );
    if (people.error) throw people.error;

    const now = new Date().toISOString();
    const self = findSelf(values, people.data);
    const { error } = self
      ? await supabase.from(TABLES.people).update(updateForExisting(values, self, now, today).patch).eq("id", self.id)
      : await supabase.from(TABLES.people).insert(newPersonRow(values, now));
    if (error) throw error;
    // Tanggal lama menang kalau berbeda (isian publik tidak menimpa data).
    if (self) await syncMarriageDate(supabase, self.id, self.married_on ?? values.married_on);

    revalidatePath("/admin");
    revalidatePath("/admin/jemaat");
    revalidatePath("/admin/formulir");
    if (self) revalidatePath(`/admin/jemaat/${self.id}`);
    return { status: "success", name: firstName };
  } catch (error) {
    console.error("[data-jemaat] gagal menyimpan:", (error as { message?: string }).message ?? error);
    return { status: "error", message: "Maaf, data belum tersimpan. Coba lagi sebentar." };
  }
}

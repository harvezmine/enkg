"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { TABLES } from "@/lib/db-types";
import { newPersonRow, parseMemberForm, responseIdOf, responseNumber, type MemberFormField } from "@/lib/member-form";
import { todayWib } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";

export type MemberFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Partial<Record<MemberFormField, string>>;
  /** Nama depan untuk ucapan terima kasih. */
  name?: string;
  /** Nomor isian, mis. "7F3K2A9C". */
  number?: string;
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

/** Setiap isian menjadi satu data jemaat baru, ber-id sama dengan ID isiannya. */
export async function submitMemberForm(_prev: MemberFormState, formData: FormData): Promise<MemberFormState> {
  // Honeypot: bot mengisi field tersembunyi ini, manusia tidak.
  if (String(formData.get("website") ?? "").trim()) return { status: "success" };

  const parsed = parseMemberForm((key) => formData.get(key), todayWib());
  if (!parsed.ok) return { status: "error", fieldErrors: parsed.fieldErrors, message: "Lengkapi isian yang ditandai." };
  if (await overLimit()) return { status: "error", message: "Terlalu banyak kiriman. Coba lagi beberapa menit lagi." };

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { status: "error", message: "Formulir belum bisa dipakai. Hubungi pengurus gereja." };
  }

  const { values } = parsed;
  const id = responseIdOf(formData.get("response_id"), randomUUID);
  try {
    const { error } = await createAdminClient().from(TABLES.people).insert(newPersonRow(id, values, new Date().toISOString()));
    // 23505: ID isian ini sudah tersimpan (tombol Kirim tertekan dua kali). Data tidak ditimpa.
    if (error && error.code !== "23505") throw error;

    revalidatePath("/admin");
    revalidatePath("/admin/jemaat");
    revalidatePath("/admin/formulir");
    return { status: "success", name: values.full_name.split(" ")[0], number: responseNumber(id) };
  } catch (error) {
    console.error("[daftar-jemaat] gagal menyimpan:", (error as { message?: string }).message ?? error);
    return { status: "error", message: "Maaf, data belum tersimpan. Coba lagi sebentar." };
  }
}

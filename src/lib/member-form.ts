import type { MaritalStatus, Person } from "./db-types";
import { formatCalendarDate, isValidDate, phoneDigits } from "./people";

/*
 * Formulir data jemaat publik (/data-jemaat). Murni, tanpa database: dipakai
 * di browser untuk cek isian sebelum dikirim, dan lagi di server sebelum
 * disimpan. Data yang sudah ada TIDAK pernah ditimpa dari formulir publik;
 * isian kosong dilengkapi, yang berbeda dicatat di catatan pengurus.
 */

export const MEMBER_FORM_FIELDS = ["full_name", "birth_date", "address", "phone", "marital_status", "married_on"] as const;
export type MemberFormField = (typeof MEMBER_FORM_FIELDS)[number];

export type MemberFormValues = {
  full_name: string;
  birth_date: string;
  address: string;
  phone: string;
  marital_status: MaritalStatus;
  married_on: string | null;
};

export type ParsedMemberForm =
  | { ok: true; values: MemberFormValues }
  | { ok: false; fieldErrors: Partial<Record<MemberFormField, string>> };

const MAX: Record<MemberFormField, number> = {
  full_name: 160,
  birth_date: 10,
  address: 400,
  phone: 40,
  marital_status: 10,
  married_on: 10,
};

const EARLIEST = "1900-01-01";

export function parseMemberForm(get: (key: string) => unknown, today: string): ParsedMemberForm {
  const read = (key: MemberFormField) => String(get(key) ?? "").trim().slice(0, MAX[key]);
  const fullName = read("full_name").replace(/\s+/g, " ");
  const birthDate = read("birth_date");
  const address = read("address");
  const phone = read("phone");
  const marital = read("marital_status");
  const marriedOn = read("married_on");

  const errors: Partial<Record<MemberFormField, string>> = {};
  if (fullName.length < 2 || !/\p{L}/u.test(fullName)) errors.full_name = "Tulis nama lengkap.";

  if (!birthDate) errors.birth_date = "Pilih tanggal lahir.";
  else if (!isValidDate(birthDate) || birthDate > today || birthDate < EARLIEST) errors.birth_date = "Tanggal lahir belum benar.";

  if (address.length < 3) errors.address = "Tulis tempat tinggal.";

  if (!phone) errors.phone = "Tulis nomor HP.";
  else if (!/^\d{8,15}$/.test(phoneDigits(phone))) errors.phone = "Nomor HP belum lengkap. Contoh: 0812 3456 7890.";

  if (marital !== "single" && marital !== "menikah") errors.marital_status = "Pilih salah satu.";

  if (marital === "menikah") {
    if (!marriedOn) errors.married_on = "Pilih tanggal pernikahan.";
    else if (!isValidDate(marriedOn) || marriedOn > today || (isValidDate(birthDate) && marriedOn <= birthDate)) {
      errors.married_on = "Tanggal pernikahan belum benar.";
    }
  }

  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  return {
    ok: true,
    values: {
      full_name: fullName,
      birth_date: birthDate,
      address,
      phone,
      marital_status: marital as MaritalStatus,
      married_on: marital === "menikah" ? marriedOn : null,
    },
  };
}

/* ── Mencari data lama orang yang sama ────────────────────────────────────── */

export type IntakeCandidate = Pick<
  Person,
  "id" | "full_name" | "nickname" | "phone" | "birth_date" | "address" | "marital_status" | "married_on" | "notes"
>;

const words = (value: string) =>
  value
    .toLocaleLowerCase("id")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Nama di formulir dianggap orang yang sama bila nama depannya sama, salah
 * satu nama memuat semua kata nama lainnya, atau sama dengan panggilannya.
 * "Rafael Isaac" ≈ "Rafael Josh Isaac"; "Kezia Santoso" ≠ "Budi Santoso".
 */
export function sameName(formName: string, person: Pick<Person, "full_name" | "nickname">) {
  const a = words(formName);
  const b = words(person.full_name);
  if (!a.length || !b.length) return false;
  if (a[0] === b[0]) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.every((word) => long.includes(word))) return true;
  const nick = person.nickname ? words(person.nickname) : [];
  return nick.length === 1 && a[0] === nick[0];
}

/**
 * Orang yang sama di database: nomor HP sama DAN namanya cocok (satu nomor
 * bisa dipakai sekeluarga), atau nama persis sama DAN tanggal lahir sama
 * (nomornya sudah ganti). Selain itu dianggap orang baru.
 */
export function findSelf(values: Pick<MemberFormValues, "full_name" | "phone" | "birth_date">, people: IntakeCandidate[]) {
  const digits = phoneDigits(values.phone);
  const byPhone = people.filter((person) => person.phone && phoneDigits(person.phone) === digits && sameName(values.full_name, person));
  if (byPhone.length) {
    const key = words(values.full_name).join(" ");
    return byPhone.find((person) => words(person.full_name).join(" ") === key) ?? byPhone.find((p) => p.birth_date === values.birth_date) ?? byPhone[0]!;
  }
  const key = words(values.full_name).join(" ");
  return people.find((person) => words(person.full_name).join(" ") === key && person.birth_date === values.birth_date) ?? null;
}

/* ── Perubahan yang disimpan ──────────────────────────────────────────────── */

export const FORM_EDITOR = "Formulir data jemaat";

/** Awal baris catatan untuk isian yang berbeda dari data lama, mis. "Formulir 1 Desember 2026:". */
export const conflictPrefix = (day: string) => `Formulir ${formatCalendarDate(day)}:`;

export function newPersonRow(values: MemberFormValues, now: string) {
  return {
    full_name: values.full_name,
    birth_date: values.birth_date,
    address: values.address,
    phone: values.phone,
    marital_status: values.marital_status,
    married_on: values.married_on,
    status: "aktif" as const,
    edited_by: FORM_EDITOR,
    // created_at sama persis dengan form_filled_at = dibuat dari formulir (lihat /admin/formulir).
    created_at: now,
    form_filled_at: now,
  };
}

/** Dibuat dari formulir dan belum pernah mengisi ulang. */
export const createdByForm = (person: Pick<Person, "created_at" | "form_filled_at">) =>
  Boolean(person.form_filled_at) && new Date(person.created_at).getTime() === new Date(person.form_filled_at!).getTime();

const sameText = (a: string, b: string) => words(a).join(" ") === words(b).join(" ");

/**
 * Isian untuk orang yang sudah ada: kolom kosong dilengkapi, kolom yang
 * berbeda tidak ditimpa tapi dicatat untuk dicek pengurus. Satu-satunya
 * perubahan yang langsung diterima: single → menikah.
 */
export function updateForExisting(values: MemberFormValues, person: IntakeCandidate, now: string, today: string) {
  const patch: Partial<Pick<Person, "birth_date" | "address" | "phone" | "marital_status" | "married_on" | "notes">> = {};
  const conflicts: string[] = [];

  if (!person.birth_date) patch.birth_date = values.birth_date;
  else if (person.birth_date !== values.birth_date) conflicts.push(`tanggal lahir ${formatCalendarDate(values.birth_date)}`);

  if (!person.address) patch.address = values.address;
  else if (!sameText(person.address, values.address)) conflicts.push(`tempat tinggal ${values.address}`);

  if (!person.phone) patch.phone = values.phone;
  else if (phoneDigits(person.phone) !== phoneDigits(values.phone)) conflicts.push(`nomor HP ${values.phone}`);

  const nowMarried = values.marital_status === "menikah" && person.marital_status !== "menikah";
  if (!person.marital_status || nowMarried) patch.marital_status = values.marital_status;
  else if (person.marital_status !== values.marital_status) conflicts.push(values.marital_status === "single" ? "status single" : "status menikah");

  if (values.married_on) {
    if (!person.married_on) patch.married_on = values.married_on;
    else if (person.married_on !== values.married_on) conflicts.push(`tanggal pernikahan ${formatCalendarDate(values.married_on)}`);
  }

  if (conflicts.length) {
    const line = `${conflictPrefix(today)} ${conflicts.join("; ")}`;
    patch.notes = (person.notes ? `${person.notes}\n${line}` : line).slice(-4000);
  }

  return { patch: { ...patch, edited_by: FORM_EDITOR, form_filled_at: now }, conflicts };
}

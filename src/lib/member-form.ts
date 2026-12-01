import type { MaritalStatus, Person } from "./db-types";
import { isValidDate, phoneDigits } from "./people";

/*
 * Formulir pendaftaran jemaat publik (/daftar-jemaat). Murni, tanpa database: dipakai
 * di browser untuk cek isian sebelum dikirim, dan lagi di server sebelum
 * disimpan. Seperti Google Form: setiap isian menjadi data baru dan data
 * lama tidak pernah diubah dari formulir publik.
 */

/** Urutan sama dengan di layar, dipakai untuk memfokuskan kolom pertama yang salah. */
export const MEMBER_FORM_FIELDS = [
  "full_name",
  "birth_date",
  "address",
  "phone",
  "marital_status",
  "spouse_name",
  "spouse_birth_date",
  "spouse_phone",
  "married_on",
] as const;
export type MemberFormField = (typeof MEMBER_FORM_FIELDS)[number];

export type MemberFormValues = {
  full_name: string;
  birth_date: string;
  address: string;
  phone: string;
  marital_status: MaritalStatus;
  married_on: string | null;
  /** Diisi kalau menikah; pasangannya ikut tercatat sebagai jemaat. */
  spouse: { full_name: string; birth_date: string; phone: string | null } | null;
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
  spouse_name: 160,
  spouse_birth_date: 10,
  spouse_phone: 40,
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
  const spouseName = read("spouse_name").replace(/\s+/g, " ");
  const spouseBirth = read("spouse_birth_date");
  const spousePhone = read("spouse_phone");
  const validPhone = (value: string) => /^\d{8,15}$/.test(phoneDigits(value));

  const errors: Partial<Record<MemberFormField, string>> = {};
  if (fullName.length < 2 || !/\p{L}/u.test(fullName)) errors.full_name = "Tulis nama lengkap.";

  if (!birthDate) errors.birth_date = "Pilih tanggal lahir.";
  else if (!isValidDate(birthDate) || birthDate > today || birthDate < EARLIEST) errors.birth_date = "Tanggal lahir belum benar.";

  if (address.length < 3) errors.address = "Tulis tempat tinggal.";

  if (!phone) errors.phone = "Tulis nomor HP.";
  else if (!validPhone(phone)) errors.phone = "Nomor HP belum lengkap. Contoh: 0812 3456 7890.";

  if (marital !== "single" && marital !== "menikah") errors.marital_status = "Pilih salah satu.";

  if (marital === "menikah") {
    if (spouseName.length < 2 || !/\p{L}/u.test(spouseName)) errors.spouse_name = "Tulis nama pasangan.";
    if (!spouseBirth) errors.spouse_birth_date = "Pilih tanggal lahir pasangan.";
    else if (!isValidDate(spouseBirth) || spouseBirth > today || spouseBirth < EARLIEST) errors.spouse_birth_date = "Tanggal lahir belum benar.";
    if (spousePhone && !validPhone(spousePhone)) errors.spouse_phone = "Nomor HP belum lengkap. Contoh: 0812 3456 7890.";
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
      spouse: marital === "menikah" ? { full_name: spouseName, birth_date: spouseBirth, phone: spousePhone || null } : null,
    },
  };
}

/* ── ID isian ──────────────────────────────────────────────────────────────── */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Setiap kali formulir dibuka, browser membuat ID unik (seperti nomor respons
 * Google Form). ID itu menjadi id data jemaatnya, jadi tombol Kirim yang
 * tertekan dua kali tetap satu data, sedangkan isian baru selalu data baru.
 */
export function responseIdOf(raw: unknown, fallback: () => string) {
  const value = String(raw ?? "").trim();
  return UUID.test(value) ? value.toLowerCase() : fallback();
}

/** Nomor isian yang ditampilkan: 8 karakter pertama ID, mis. "7F3K2A9C". */
export const responseNumber = (id: string) => id.slice(0, 8).toUpperCase();

export function newPersonRow(id: string, values: MemberFormValues, now: string) {
  return {
    id,
    full_name: values.full_name,
    birth_date: values.birth_date,
    address: values.address,
    phone: values.phone,
    marital_status: values.marital_status,
    married_on: values.married_on,
    status: "aktif" as const,
    edited_by: FORM_EDITOR,
    form_filled_at: now,
  };
}

/**
 * Pasangan dicatat sebagai jemaat sendiri (tempat tinggal disamakan). Tidak
 * diberi form_filled_at karena bukan dia yang mengisi; tampil di admin
 * sebagai pasangan dari isian.
 */
export function newSpouseRow(id: string, values: MemberFormValues, now: string) {
  const spouse = values.spouse!;
  return {
    ...newPersonRow(id, values, now),
    full_name: spouse.full_name,
    birth_date: spouse.birth_date,
    phone: spouse.phone,
    form_filled_at: null,
  };
}

export const FORM_EDITOR = "Formulir pendaftaran jemaat";

/* ── Kemungkinan dobel (hanya ditandai, tidak pernah digabung otomatis) ───── */

type Comparable = Pick<Person, "id" | "full_name" | "nickname" | "phone" | "birth_date">;

const words = (value: string) =>
  value
    .toLocaleLowerCase("id")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Nama dianggap orang yang sama bila nama depannya sama, salah satu nama
 * memuat semua kata nama lainnya, atau sama dengan panggilannya.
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
 * Data lain yang kemungkinan orang yang sama: nomor HP sama DAN nama cocok
 * (satu nomor bisa dipakai sekeluarga), atau nama persis sama DAN tanggal
 * lahir sama. Dipakai admin untuk menandai "Mungkin dobel".
 */
export function findSamePerson(entry: Comparable, people: Comparable[]) {
  const others = people.filter((person) => person.id !== entry.id);
  if (entry.phone) {
    const digits = phoneDigits(entry.phone);
    const byPhone = others.find((person) => person.phone && phoneDigits(person.phone) === digits && sameName(entry.full_name, person));
    if (byPhone) return byPhone;
  }
  const key = words(entry.full_name).join(" ");
  return (
    others.find((person) => entry.birth_date && person.birth_date === entry.birth_date && words(person.full_name).join(" ") === key) ?? null
  );
}

import { describe, expect, it } from "vitest";

import { findSamePerson, newPersonRow, parseMemberForm, responseIdOf, responseNumber, sameName } from "./member-form";

const TODAY = "2026-12-01";
const NOW = "2026-12-01T03:00:00.000Z";

const form = (values: Record<string, string>) => parseMemberForm((key) => values[key], TODAY);
const valid = {
  full_name: "  Rafael   Josh Isaac ",
  birth_date: "2005-06-03",
  address: "Jakarta",
  phone: "+62 812-3456-7890",
  marital_status: "single",
};

describe("isian formulir data jemaat", () => {
  it("menerima isian lengkap dan merapikan nama", () => {
    const parsed = form(valid);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.values).toMatchObject({ full_name: "Rafael Josh Isaac", marital_status: "single", married_on: null });
  });

  it("menandai setiap kolom yang kosong", () => {
    const parsed = form({});
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["address", "birth_date", "full_name", "marital_status", "phone"]);
  });

  it("menolak tanggal dan nomor yang tidak masuk akal", () => {
    const parsed = form({ ...valid, birth_date: "2027-01-01", phone: "12345" });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(Object.keys(parsed.fieldErrors).sort()).toEqual(["birth_date", "phone"]);
  });

  it("tanggal pernikahan wajib dan harus setelah lahir kalau menikah", () => {
    const missing = form({ ...valid, marital_status: "menikah" });
    expect(!missing.ok && missing.fieldErrors.married_on).toBeTruthy();
    const before = form({ ...valid, marital_status: "menikah", married_on: "2000-01-01" });
    expect(!before.ok && before.fieldErrors.married_on).toBeTruthy();
    const ok = form({ ...valid, marital_status: "menikah", married_on: "2026-02-14" });
    expect(ok.ok && ok.values.married_on).toBe("2026-02-14");
  });

  it("tanggal pernikahan diabaikan kalau single", () => {
    const parsed = form({ ...valid, married_on: "2020-01-01" });
    expect(parsed.ok && parsed.values.married_on).toBeNull();
  });
});

describe("ID isian", () => {
  const fresh = () => "00000000-0000-4000-8000-000000000000";

  it("memakai ID dari browser kalau formatnya benar", () => {
    expect(responseIdOf("3F2504E0-4F89-41D3-9A0C-0305E82C3301", fresh)).toBe("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  });

  it("membuat ID baru kalau kosong atau bukan UUID", () => {
    for (const raw of [undefined, "", "abc", "'; drop table x; --", "3f2504e0-4f89-41d3-9a0c"]) expect(responseIdOf(raw, fresh)).toBe(fresh());
  });

  it("nomor isian = 8 karakter pertama, huruf besar", () => {
    expect(responseNumber("3f2504e0-4f89-41d3-9a0c-0305e82c3301")).toBe("3F2504E0");
  });

  it("setiap isian = data jemaat baru ber-id ID isiannya", () => {
    const values = { full_name: "Kezia Wijaya", birth_date: "2001-08-17", address: "Sunter", phone: "0857", marital_status: "menikah" as const, married_on: "2024-10-12" };
    expect(newPersonRow("id-1", values, NOW)).toEqual({ id: "id-1", ...values, status: "aktif", edited_by: "Formulir pendaftaran jemaat", form_filled_at: NOW });
  });
});

describe("kemungkinan dobel", () => {
  const person = (over: Partial<Parameters<typeof findSamePerson>[0]> = {}) => ({
    id: "lama",
    full_name: "Rafael Josh Isaac",
    nickname: "Josh",
    phone: "0812 3456 7890",
    birth_date: "2005-06-03",
    ...over,
  });

  it("nama cocok: nama depan, sebagian nama, atau panggilan", () => {
    expect(sameName("Rafael Isaac", person())).toBe(true);
    expect(sameName("josh isaac", person())).toBe(true);
    expect(sameName("Kezia Isaac", person())).toBe(false);
  });

  it("nomor sama dan nama cocok → ditandai", () => {
    expect(findSamePerson(person({ id: "baru", full_name: "Rafael Isaac", phone: "+62 812-3456-7890" }), [person()])?.id).toBe("lama");
  });

  it("nomor sama tapi nama lain (anggota keluarga) → tidak ditandai", () => {
    expect(findSamePerson(person({ id: "baru", full_name: "Kezia Isaac" }), [person()])).toBeNull();
  });

  it("nomor lain: nama persis + tanggal lahir sama → ditandai", () => {
    expect(findSamePerson(person({ id: "baru", phone: "0899 0000 1111" }), [person()])?.id).toBe("lama");
    expect(findSamePerson(person({ id: "baru", phone: "0899 0000 1111", birth_date: "2005-06-04" }), [person()])).toBeNull();
  });

  it("tidak menandai dirinya sendiri", () => {
    expect(findSamePerson(person(), [person()])).toBeNull();
  });
});

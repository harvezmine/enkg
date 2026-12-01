import { describe, expect, it } from "vitest";

import { spouseIdOf } from "./member-form-ids";
import { findSamePerson, newPersonRow, newSpouseRow, parseMemberForm, responseIdOf, responseNumber, sameName } from "./member-form";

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

  const married = { ...valid, marital_status: "menikah", spouse_name: " Hanna  Bungaran ", spouse_birth_date: "2003-07-18", married_on: "2026-02-14" };

  it("menikah: nama & tanggal lahir pasangan dan tanggal pernikahan wajib", () => {
    const missing = form({ ...valid, marital_status: "menikah" });
    expect(!missing.ok && Object.keys(missing.fieldErrors).sort()).toEqual(["married_on", "spouse_birth_date", "spouse_name"]);
    const before = form({ ...married, married_on: "2000-01-01" });
    expect(!before.ok && before.fieldErrors.married_on).toBeTruthy();
  });

  it("menikah: data pasangan dirapikan, nomor HP pasangan opsional", () => {
    const parsed = form(married);
    expect(parsed.ok && parsed.values).toMatchObject({ married_on: "2026-02-14", spouse: { full_name: "Hanna Bungaran", birth_date: "2003-07-18", phone: null } });
    const withPhone = form({ ...married, spouse_phone: "0813 1111 2222" });
    expect(withPhone.ok && withPhone.values.spouse?.phone).toBe("0813 1111 2222");
  });

  it("menikah: nomor HP pasangan yang diisi harus benar", () => {
    const parsed = form({ ...married, spouse_phone: "123", spouse_birth_date: "2030-01-01" });
    expect(!parsed.ok && Object.keys(parsed.fieldErrors).sort()).toEqual(["spouse_birth_date", "spouse_phone"]);
  });

  it("single: data pasangan dan tanggal pernikahan diabaikan", () => {
    const parsed = form({ ...married, marital_status: "single", spouse_phone: "123" });
    expect(parsed.ok && parsed.values).toMatchObject({ married_on: null, spouse: null });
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

  const values = {
    full_name: "Kezia Wijaya",
    birth_date: "2001-08-17",
    address: "Sunter",
    phone: "0857",
    marital_status: "menikah" as const,
    married_on: "2024-10-12",
    spouse: { full_name: "Yosua Wijaya", birth_date: "1999-03-02", phone: null },
  };

  it("setiap isian = data jemaat baru ber-id ID isiannya", () => {
    const { spouse: _, ...own } = values;
    expect(newPersonRow("id-1", values, NOW)).toEqual({ id: "id-1", ...own, status: "aktif", edited_by: "Formulir pendaftaran jemaat", form_filled_at: NOW });
  });

  it("pasangan = data jemaat sendiri, alamat & tanggal pernikahan sama, bukan pengisi", () => {
    expect(newSpouseRow("id-2", values, NOW)).toEqual({
      id: "id-2",
      full_name: "Yosua Wijaya",
      birth_date: "1999-03-02",
      address: "Sunter",
      phone: null,
      marital_status: "menikah",
      married_on: "2024-10-12",
      status: "aktif",
      edited_by: "Formulir pendaftaran jemaat",
      form_filled_at: null,
    });
  });

  it("ID pasangan: UUID tetap untuk ID isian yang sama, beda untuk isian lain", () => {
    const a = spouseIdOf("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(spouseIdOf("3f2504e0-4f89-41d3-9a0c-0305e82c3301")).toBe(a);
    expect(spouseIdOf("3f2504e0-4f89-41d3-9a0c-0305e82c3302")).not.toBe(a);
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

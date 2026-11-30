import { describe, expect, it } from "vitest";

import { conflictPrefix, createdByForm, findSelf, newPersonRow, parseMemberForm, sameName, updateForExisting, type IntakeCandidate } from "./member-form";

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

const person = (over: Partial<IntakeCandidate> = {}): IntakeCandidate => ({
  id: "p1",
  full_name: "Rafael Josh Isaac",
  nickname: "Josh",
  phone: "0812 3456 7890",
  birth_date: null,
  address: null,
  marital_status: null,
  married_on: null,
  notes: null,
  ...over,
});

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

describe("mencari data lama", () => {
  it("nama cocok: nama depan, sebagian nama, atau panggilan", () => {
    expect(sameName("Rafael Isaac", person())).toBe(true);
    expect(sameName("josh isaac", person())).toBe(true);
    expect(sameName("Isaac", person())).toBe(true);
    expect(sameName("Kezia Isaac", person())).toBe(false);
  });

  it("nomor sama dan nama cocok: orang yang sama", () => {
    expect(findSelf({ full_name: "Rafael Isaac", phone: "6281234567890", birth_date: "2005-06-03" }, [person()])?.id).toBe("p1");
  });

  it("nomor sama tapi nama lain (anggota keluarga): orang baru", () => {
    expect(findSelf({ full_name: "Kezia Isaac", phone: "081234567890", birth_date: "2015-01-01" }, [person()])).toBeNull();
  });

  it("nomor ganti: cocok lewat nama persis dan tanggal lahir", () => {
    const rows = [person({ birth_date: "2005-06-03" })];
    expect(findSelf({ full_name: "rafael josh isaac", phone: "089999999999", birth_date: "2005-06-03" }, rows)?.id).toBe("p1");
    expect(findSelf({ full_name: "Rafael Josh Isaac", phone: "089999999999", birth_date: "2005-06-04" }, rows)).toBeNull();
  });

  it("dari beberapa yang cocok, pilih nama persis", () => {
    const rows = [person({ id: "a", full_name: "Rafael" }), person({ id: "b", full_name: "Rafael Josh Isaac" })];
    expect(findSelf({ full_name: "Rafael Josh Isaac", phone: "081234567890", birth_date: "2005-06-03" }, rows)?.id).toBe("b");
  });
});

describe("menyimpan isian", () => {
  const values = { full_name: "Rafael Josh Isaac", birth_date: "2005-06-03", address: "Jakarta", phone: "081234567890", marital_status: "menikah" as const, married_on: "2026-02-14" };

  it("orang baru: status aktif dan ditandai dari formulir", () => {
    expect(newPersonRow(values, NOW)).toMatchObject({ status: "aktif", form_filled_at: NOW, created_at: NOW, marital_status: "menikah", married_on: "2026-02-14" });
  });

  it("tanda dibuat dari formulir: created_at persis sama dengan form_filled_at", () => {
    expect(createdByForm({ created_at: "2026-12-01T03:00:00+00:00", form_filled_at: NOW })).toBe(true);
    expect(createdByForm({ created_at: "2026-12-01T02:59:59.500+00:00", form_filled_at: NOW })).toBe(false);
    expect(createdByForm({ created_at: NOW, form_filled_at: null })).toBe(false);
  });

  it("melengkapi kolom kosong tanpa catatan", () => {
    const { patch, conflicts } = updateForExisting(values, person(), NOW, TODAY);
    expect(conflicts).toEqual([]);
    expect(patch).toMatchObject({ birth_date: "2005-06-03", address: "Jakarta", marital_status: "menikah", married_on: "2026-02-14", form_filled_at: NOW });
    expect(patch).not.toHaveProperty("phone");
    expect(patch).not.toHaveProperty("notes");
  });

  it("tidak menimpa data lama yang berbeda; dicatat untuk pengurus", () => {
    const existing = person({ birth_date: "2005-06-04", address: "Bekasi", notes: "Catatan lama" });
    const { patch, conflicts } = updateForExisting(values, existing, NOW, TODAY);
    expect(patch).not.toHaveProperty("birth_date");
    expect(patch).not.toHaveProperty("address");
    expect(conflicts).toHaveLength(2);
    expect(patch.notes).toBe(`Catatan lama\n${conflictPrefix(TODAY)} tanggal lahir 3 Juni 2005; tempat tinggal Jakarta`);
  });

  it("alamat yang hanya beda huruf besar/tanda baca dianggap sama", () => {
    const { conflicts } = updateForExisting(values, person({ address: "jakarta." }), NOW, TODAY);
    expect(conflicts).toEqual([]);
  });

  it("single → menikah langsung diterima, menikah → single dicatat", () => {
    expect(updateForExisting(values, person({ marital_status: "single" }), NOW, TODAY).patch.marital_status).toBe("menikah");
    const single = { ...values, marital_status: "single" as const, married_on: null };
    const result = updateForExisting(single, person({ marital_status: "menikah" }), NOW, TODAY);
    expect(result.patch).not.toHaveProperty("marital_status");
    expect(result.conflicts).toEqual(["status single"]);
  });
});

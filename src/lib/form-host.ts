/*
 * Formulir pendaftaran jemaat punya subdomain sendiri: form.everynationkg.com.
 * Subdomain itu hanya membuka formulir; halaman lain dikembalikan ke situs
 * utama. Murni (tanpa Next), dipakai middleware dan dites terpisah.
 */

export const FORM_PATH = "/daftar-jemaat";
/** Alamat lama sebelum diganti; tetap dialihkan supaya QR/tautan lama tidak mati. */
export const OLD_FORM_PATH = "/data-jemaat";

export const isFormHost = (host: string) => /^form\./i.test(host);

/** Berkas yang dibutuhkan halaman formulir (aset Next, ikon tab). */
const FORM_ASSETS = /^\/(_next\/|favicon\.ico$|icon\.png$|apple-icon\.png$)/;

export type HostRoute = { type: "next" } | { type: "redirect"; host?: string; path: string };

export function routeForHost(host: string, pathname: string, search = ""): HostRoute {
  if (!isFormHost(host)) {
    return pathname === OLD_FORM_PATH ? { type: "redirect", path: FORM_PATH + search } : { type: "next" };
  }
  if (pathname === FORM_PATH || FORM_ASSETS.test(pathname)) return { type: "next" };
  if (pathname === "/" || pathname === OLD_FORM_PATH) return { type: "redirect", path: FORM_PATH };
  // Selain formulir, semua milik situs utama.
  return { type: "redirect", host: host.replace(/^form\./i, ""), path: pathname + search };
}

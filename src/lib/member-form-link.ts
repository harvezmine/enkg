import "server-only";

import { headers } from "next/headers";
import QRCode from "qrcode";

import { site } from "@/content/site";

/** Alamat formulir data jemaat publik. */
export const MEMBER_FORM_PATH = "/data-jemaat";
const DARK = "#10284c"; // navy-900: cukup gelap untuk dipindai, tetap senada logo

/**
 * Tautan lengkap untuk QR. Domain resmi dari NEXT_PUBLIC_SITE_URL; kalau
 * belum diisi (masih localhost), pakai domain yang sedang dibuka admin.
 */
export async function memberFormUrl() {
  if (!/localhost|127\.0\.0\.1/.test(site.url)) return new URL(MEMBER_FORM_PATH, site.url).toString();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return new URL(MEMBER_FORM_PATH, `${proto}://${host}`).toString();
}

export function qrSvg(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: DARK, light: "#ffffff00" } });
}

/** PNG besar untuk dicetak (spanduk, slide, kartu meja). */
export function qrPng(url: string) {
  return QRCode.toBuffer(url, { type: "png", width: 1600, margin: 3, errorCorrectionLevel: "M", color: { dark: DARK, light: "#ffffffff" } });
}

export const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");

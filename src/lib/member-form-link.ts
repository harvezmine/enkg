import "server-only";

import { headers } from "next/headers";
import QRCode from "qrcode";

import { site } from "@/content/site";

import { FORM_PATH } from "./form-host";

const DARK = "#10284c"; // navy-900: cukup gelap untuk dipindai, tetap senada logo

/**
 * Tautan lengkap untuk QR. Di server: MEMBER_FORM_URL
 * (https://form.everynationkg.com/daftar-jemaat). Tanpa itu: domain resmi dari
 * NEXT_PUBLIC_SITE_URL, atau domain yang sedang dibuka admin saat masih localhost.
 */
export async function memberFormUrl() {
  const configured = process.env.MEMBER_FORM_URL?.trim();
  if (configured && /^https?:\/\//.test(configured)) return configured;
  if (!/localhost|127\.0\.0\.1/.test(site.url)) return new URL(FORM_PATH, site.url).toString();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  return new URL(FORM_PATH, `${proto}://${host}`).toString();
}

export function qrSvg(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: DARK, light: "#ffffff00" } });
}

/** PNG besar untuk dicetak (spanduk, slide, kartu meja). */
export function qrPng(url: string) {
  return QRCode.toBuffer(url, { type: "png", width: 1600, margin: 3, errorCorrectionLevel: "M", color: { dark: DARK, light: "#ffffffff" } });
}

export const displayUrl = (url: string) => url.replace(/^https?:\/\//, "");

import { describe, expect, it } from "vitest";

import { routeForHost } from "./form-host";

const FORM = "form.everynationkg.com";
const MAIN = "everynationkg.com";

describe("subdomain formulir pendaftaran", () => {
  it("membuka formulir dan asetnya", () => {
    expect(routeForHost(FORM, "/daftar-jemaat")).toEqual({ type: "next" });
    expect(routeForHost(FORM, "/_next/static/chunks/app.js")).toEqual({ type: "next" });
    expect(routeForHost(FORM, "/_next/image")).toEqual({ type: "next" });
    expect(routeForHost(FORM, "/icon.png")).toEqual({ type: "next" });
  });

  it("alamat kosong dan alamat lama → formulir", () => {
    expect(routeForHost(FORM, "/")).toEqual({ type: "redirect", path: "/daftar-jemaat" });
    expect(routeForHost(FORM, "/data-jemaat")).toEqual({ type: "redirect", path: "/daftar-jemaat" });
  });

  it("halaman lain dikembalikan ke situs utama, termasuk admin", () => {
    expect(routeForHost(FORM, "/admin", "")).toEqual({ type: "redirect", host: MAIN, path: "/admin" });
    expect(routeForHost(FORM, "/news/abc", "?x=1")).toEqual({ type: "redirect", host: MAIN, path: "/news/abc?x=1" });
    expect(routeForHost("FORM.everynationkg.com", "/masuk")).toEqual({ type: "redirect", host: MAIN, path: "/masuk" });
  });

  it("situs utama tidak berubah, kecuali alamat lama formulir", () => {
    expect(routeForHost(MAIN, "/")).toEqual({ type: "next" });
    expect(routeForHost(MAIN, "/daftar-jemaat")).toEqual({ type: "next" });
    expect(routeForHost(MAIN, "/data-jemaat", "?a=1")).toEqual({ type: "redirect", path: "/daftar-jemaat?a=1" });
    expect(routeForHost("formasi.example.com", "/apa")).toEqual({ type: "next" });
  });
});

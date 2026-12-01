import { isAdminSession } from "@/lib/admin-auth";
import { memberFormUrl, qrPng } from "@/lib/member-form-link";

/** QR code formulir pendaftaran jemaat sebagai PNG untuk dicetak. */
export async function GET() {
  if (!(await isAdminSession())) return new Response("Tidak diizinkan", { status: 401 });
  const png = await qrPng(await memberFormUrl());
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": 'attachment; filename="qr-pendaftaran-jemaat-enkg.png"',
      "Cache-Control": "private, no-store",
    },
  });
}

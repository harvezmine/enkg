import { createHash } from "node:crypto";

/**
 * ID pasangan diturunkan dari ID isian, jadi kiriman ulang dengan ID yang sama
 * tidak membuat pasangan dobel. Hasilnya UUID v4 yang sah.
 */
export function spouseIdOf(responseId: string) {
  const b = createHash("sha256").update(`${responseId}:pasangan`).digest().subarray(0, 16);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = b.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

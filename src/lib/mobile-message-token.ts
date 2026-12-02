import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const MOBILE_ACCESS_MS = 60 * 60 * 1000;
export const MOBILE_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
type TokenKind = "access" | "refresh";
export type MobileMessageClaims = { sub: string; stamp: string; exp: number; kind: TokenKind };
function signature(payload: string, secret: string) {
  const key = createHmac("sha256", secret).update("kieugiang/mobile-messages/v1").digest();
  return createHmac("sha256", key).update(payload).digest("hex");
}
export function createMobileMessageToken(claims: MobileMessageClaims, secret: string) {
  if (secret.length < 32) throw new Error("Messaging signing key unavailable");
  const payload = `mm1.${Buffer.from(JSON.stringify(claims)).toString("base64url")}`;
  return `${payload}.${signature(payload, secret)}`;
}
export function verifyMobileMessageToken(token: unknown, kind: TokenKind, secret: string, now = Date.now()): MobileMessageClaims | null {
  if (typeof token !== "string" || token.length > 4096 || secret.length < 32) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "mm1" || !/^[a-f0-9]{64}$/.test(parts[2])) return null;
  if (!timingSafeEqual(Buffer.from(parts[2], "hex"), Buffer.from(signature(`${parts[0]}.${parts[1]}`, secret), "hex"))) return null;
  try {
    const value = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!value || value.kind !== kind || typeof value.sub !== "string" || !value.sub || value.sub.length > 150
      || typeof value.stamp !== "string" || !/^[a-f0-9]{10}$/.test(value.stamp)
      || !Number.isSafeInteger(value.exp) || value.exp <= now) return null;
    return { sub: value.sub, stamp: value.stamp, exp: value.exp, kind };
  } catch { return null; }
}

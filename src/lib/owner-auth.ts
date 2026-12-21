import { createHash, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";

const hash = (text: string) => createHash("sha256").update(text).digest();

// Temporary lock for the owner pages until there is a real login. The browser
// asks for the password and sends it as "Basic base64(user:password)". Any user
// name is accepted. With no OWNER_PASSWORD set, nobody gets in.
export function isOwner(authorization: string | null) {
  const password = process.env.OWNER_PASSWORD;
  if (!password || !authorization?.startsWith("Basic ")) return false;
  const decoded = Buffer.from(authorization.slice(6), "base64").toString("utf8");
  const given = decoded.slice(decoded.indexOf(":") + 1);
  return timingSafeEqual(hash(given), hash(password));
}

// Every owner page and action calls this itself, as well as the check in proxy.ts.
export async function requireOwner() {
  if (!isOwner((await headers()).get("authorization"))) {
    throw new Error("Owner password required");
  }
}

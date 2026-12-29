import { createHmac, timingSafeEqual } from "node:crypto";

const SAFE_USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function signSessionToken(userId: string, secret: string): string {
  const signature = createHmac("sha256", secret).update(userId).digest("base64url");
  return `${userId}.${signature}`;
}

export function verifySessionToken(
  authorizationHeader: string | undefined,
): string | null {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || !authorizationHeader) return null;

  const match = /^Bearer\s+([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]+)$/.exec(
    authorizationHeader.trim(),
  );
  if (!match) return null;

  const [, userId, providedSig] = match;
  if (!SAFE_USER_ID.test(userId)) return null;

  const expectedSig = createHmac("sha256", secret).update(userId).digest("base64url");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  const providedBuf = Buffer.from(providedSig, "utf8");
  if (expectedBuf.length !== providedBuf.length) return null;

  return timingSafeEqual(expectedBuf, providedBuf) ? userId : null;
}

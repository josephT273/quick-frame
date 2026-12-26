import crypto from "node:crypto";

function getShareSecret(): string {
  return (
    process.env.SHARE_TOKEN_SECRET?.trim() ||
    process.env.TELEGRAM_BOT_TOKEN?.trim() ||
    "frames-share-dev"
  );
}

export function createShareToken(jobId: number): string {
  return crypto
    .createHmac("sha256", getShareSecret())
    .update(`job:${jobId}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyShareToken(jobId: number, token: string): boolean {
  if (!Number.isInteger(jobId) || jobId <= 0 || !token) return false;
  const expected = Buffer.from(createShareToken(jobId), "utf8");
  const received = Buffer.from(token, "utf8");
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

export function getPublicBaseUrl(): string {
  const raw =
    process.env.TELEGRAM_MINI_APP_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    "";
  if (!raw || raw === "MY_APP_URL") return "";
  const base = raw.replace(/\/+$/, "");
  // Telegram Mini App buttons need a public HTTPS URL. A relative or
  // localhost URL makes Telegram reject the whole message keyboard.
  if (!/^https:\/\//i.test(base)) return "";
  return base;
}

export function buildSharePayload(jobId: number): string {
  return `share:${jobId}:${createShareToken(jobId)}`;
}

export function buildShareImageUrl(jobId: number, token: string): string {
  return `${getPublicBaseUrl()}/api/share/${jobId}/${token}?preview=1`;
}

export function buildStoryShareUrl(jobId: number, token: string): string {
  return `${getPublicBaseUrl()}/story.html?job=${jobId}&token=${token}`;
}

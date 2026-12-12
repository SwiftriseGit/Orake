import "server-only";
import { S3Client } from "@aws-sdk/client-s3";

const endpoint =
  process.env.R2_ENDPOINT ||
  (process.env.R2_ACCOUNT_ID
    ? `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : "");

export const r2Client = new S3Client({
  region: "auto",
  endpoint,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

export const R2_BUCKET = process.env.R2_BUCKET_NAME || "javarag";
export const R2_PREFIX = (process.env.R2_FOLDER_PREFIX || "orake").replace(
  /\/+$/,
  ""
);

/**
 * Resolve public URL for an R2 object key.
 * Uses NEXT_PUBLIC_R2_URL when configured, otherwise streams through /api/r2/[...key].
 */
export function getR2PublicUrl(key: string): string {
  const cleanKey = key.replace(/^\/+/, "");
  const publicBase = process.env.NEXT_PUBLIC_R2_URL?.trim().replace(/\/+$/, "");
  if (publicBase) {
    return `${publicBase}/${cleanKey}`;
  }
  return `/api/r2/${cleanKey}`;
}

export function isR2KeyOrUrl(keyOrUrl?: string | null): boolean {
  if (!keyOrUrl) return false;
  const val = keyOrUrl.trim();
  const publicBase = process.env.NEXT_PUBLIC_R2_URL?.trim().replace(/\/+$/, "");
  return (
    val.startsWith("/api/r2/") ||
    val.includes("/api/r2/") ||
    val.includes(".r2.cloudflarestorage.com") ||
    val.includes(".r2.dev") ||
    val.startsWith(`${R2_PREFIX}/`) ||
    Boolean(publicBase && val.startsWith(publicBase))
  );
}

/**
 * Extract normalized R2 object key scoped strictly to R2_PREFIX (so shared buckets remain isolated).
 */
export function extractR2Key(keyOrUrl?: string | null): string | null {
  if (!keyOrUrl) return null;
  let key = keyOrUrl.trim();

  if (key.startsWith("http://") || key.startsWith("https://")) {
    try {
      key = new URL(key).pathname;
    } catch {
      return null;
    }
  }

  key = key.replace(/^\/+/, "");
  if (key.startsWith("api/r2/")) {
    key = key.slice("api/r2/".length);
  }

  try {
    key = decodeURIComponent(key);
  } catch {
    return null;
  }

  const prefixIdx = key.indexOf(`${R2_PREFIX}/`);
  if (prefixIdx !== -1) {
    key = key.slice(prefixIdx);
  }

  if (!key.startsWith(`${R2_PREFIX}/`) || key.includes("..")) {
    return null;
  }

  return key;
}

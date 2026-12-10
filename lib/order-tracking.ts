import "server-only";
import crypto from "crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";

function getTrackingSecret(): string {
  return process.env.BETTER_AUTH_SECRET || process.env.RAZORPAY_KEY_SECRET || "";
}

export function getAppBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim() ||
    "https://drinkorake.com";
  return raw.replace(/\/+$/, "");
}

export function normalizeEmail(email?: string | null): string {
  return (email || "").trim().toLowerCase();
}

export function createOrderTrackingToken(orderNumber: string, email: string): string {
  const secret = getTrackingSecret();
  const normalized = normalizeEmail(email);
  if (!secret || !orderNumber || !normalized) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(`${orderNumber.trim().toUpperCase()}:${normalized}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyOrderTrackingToken(
  orderNumber: string,
  email: string,
  token: string
): boolean {
  const expected = createOrderTrackingToken(orderNumber, email);
  if (!expected || !token || expected.length !== token.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

export function buildTrackOrderPath(orderNumber: string, email?: string | null): string {
  const params = new URLSearchParams({ order: orderNumber });
  const normalized = normalizeEmail(email);
  if (normalized) {
    const token = createOrderTrackingToken(orderNumber, normalized);
    if (token) params.set("token", token);
  }
  return `/track-order?${params.toString()}`;
}

/**
 * Links any confirmed or pending unowned guest orders matching the verified user's email
 * so guest orders appear seamlessly in the user's Account Order History after sign-in.
 */
export async function claimGuestOrdersForUser(
  userId?: string | null,
  email?: string | null
): Promise<number> {
  const normalized = normalizeEmail(email);
  if (!userId || !normalized) return 0;

  await connectDB();
  const resolvedUserId = mongoose.Types.ObjectId.isValid(userId)
    ? new mongoose.Types.ObjectId(userId)
    : userId;

  const result = await Order.updateMany(
    {
      $and: [
        { $or: [{ userId: null }, { userId: { $exists: false } }] },
        {
          $or: [
            { customerEmail: normalized },
            { guestEmail: normalized },
            { "shippingAddress.email": normalized },
          ],
        },
      ],
    },
    { $set: { userId: resolvedUserId } }
  );

  return result.modifiedCount || 0;
}

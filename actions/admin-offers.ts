'use server';

import { revalidatePath, updateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { Offer } from "@/models/Offer";
import { DEFAULT_NEW_USER_OFFER } from "@/lib/offer-utils";

export interface NewUserOfferPayload {
  badgeText: string;
  headlinePrefix?: string;
  discountPercentage: number;
  headline: string;
  description: string;
  ctaText: string;
  dismissText?: string;
  endsAt?: string | null;
  showCountdown: boolean;
  isActive: boolean;
}

function revalidateOfferCaches() {
  updateTag("offers");
  updateTag("admin-offers");
  revalidatePath("/admin/offers");
}

function parseOptionalDate(value?: string | null): Date | null {
  if (!value || !value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

export async function saveNewUserOffer(payload: NewUserOfferPayload) {
  try {
    await requireAdmin();
    await connectDB();

    const badgeText = (payload.badgeText || "").trim();
    const headlinePrefix = (payload.headlinePrefix ?? "").trim();
    const headline = (payload.headline || "").trim();
    const description = (payload.description || "").trim();
    const ctaText = (payload.ctaText || "").trim();
    const dismissText = (payload.dismissText ?? "").trim();
    const discountPercentage = Number(payload.discountPercentage);

    if (!badgeText) return { success: false, error: "Offer header is required." };
    if (!Number.isFinite(discountPercentage) || discountPercentage < 0 || discountPercentage > 99) {
      return { success: false, error: "Discount percentage must be between 0 and 99." };
    }
    if (!headline) return { success: false, error: "Headline text is required." };
    if (!description) return { success: false, error: "Description is required." };
    if (!ctaText) return { success: false, error: "Button text is required." };

    const endsAt = parseOptionalDate(payload.endsAt);

    await Offer.findOneAndUpdate(
      { key: "new_user_offer" },
      {
        $set: {
          key: "new_user_offer",
          badgeText: badgeText.slice(0, 60),
          headlinePrefix: headlinePrefix.slice(0, 30),
          discountPercentage: Math.round(discountPercentage),
          headline: headline.slice(0, 120),
          description: description.slice(0, 300),
          ctaText: ctaText.slice(0, 40),
          dismissText: dismissText.slice(0, 100),
          endsAt,
          showCountdown: Boolean(payload.showCountdown),
          isActive: Boolean(payload.isActive),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    revalidateOfferCaches();
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to save offer settings.",
    };
  }
}

export async function resetNewUserOffer() {
  try {
    await requireAdmin();
    await connectDB();

    await Offer.findOneAndUpdate(
      { key: "new_user_offer" },
      {
        $set: {
          key: "new_user_offer",
          badgeText: DEFAULT_NEW_USER_OFFER.badgeText,
          headlinePrefix: DEFAULT_NEW_USER_OFFER.headlinePrefix,
          discountPercentage: DEFAULT_NEW_USER_OFFER.discountPercentage,
          headline: DEFAULT_NEW_USER_OFFER.headline,
          description: DEFAULT_NEW_USER_OFFER.description,
          ctaText: DEFAULT_NEW_USER_OFFER.ctaText,
          dismissText: DEFAULT_NEW_USER_OFFER.dismissText,
          endsAt: null,
          showCountdown: true,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    revalidateOfferCaches();
    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to reset offer.",
    };
  }
}

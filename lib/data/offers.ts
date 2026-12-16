import "server-only";
import { connectDB } from "@/lib/db";
import { Offer, type IOffer } from "@/models/Offer";
import {
  DEFAULT_NEW_USER_OFFER,
  isNewUserOfferLive,
  type NewUserOfferDTO,
} from "@/lib/offer-utils";

type OfferLean = IOffer & {
  _id: unknown;
  updatedAt?: Date | string;
};

export function serializeNewUserOffer(doc: OfferLean): NewUserOfferDTO {
  return {
    _id: String(doc._id),
    badgeText: doc.badgeText || DEFAULT_NEW_USER_OFFER.badgeText,
    headlinePrefix: doc.headlinePrefix ?? DEFAULT_NEW_USER_OFFER.headlinePrefix,
    discountPercentage: Number(
      doc.discountPercentage ?? DEFAULT_NEW_USER_OFFER.discountPercentage
    ),
    headline: doc.headline || DEFAULT_NEW_USER_OFFER.headline,
    description: doc.description || DEFAULT_NEW_USER_OFFER.description,
    ctaText: doc.ctaText || DEFAULT_NEW_USER_OFFER.ctaText,
    dismissText: doc.dismissText ?? DEFAULT_NEW_USER_OFFER.dismissText,
    endsAt: doc.endsAt ? new Date(doc.endsAt).toISOString() : null,
    showCountdown: doc.showCountdown !== false,
    isActive: doc.isActive !== false,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

export async function getOrCreateNewUserOffer(): Promise<NewUserOfferDTO> {
  await connectDB();

  let doc = (await Offer.findOne({ key: "new_user_offer" }).lean()) as unknown as OfferLean | null;

  if (!doc) {
    // Migrate/cleanup older multi-offer test docs cleanly into the single offer config if present
    await Offer.deleteMany({ key: { $ne: "new_user_offer" } }).catch(() => {});
    doc = (await Offer.findOneAndUpdate(
      { key: "new_user_offer" },
      {
        $setOnInsert: {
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
    ).lean()) as unknown as OfferLean;
  }

  return serializeNewUserOffer(doc);
}

export async function getActivePublicOffer(): Promise<NewUserOfferDTO | null> {
  const offer = await getOrCreateNewUserOffer();
  if (!isNewUserOfferLive(offer)) return null;
  return offer;
}

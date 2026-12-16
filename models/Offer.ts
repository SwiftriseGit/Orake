import mongoose, { Schema } from "mongoose";

export interface IOffer {
  key: string;
  badgeText: string;
  headlinePrefix: string;
  discountPercentage: number;
  headline: string;
  description: string;
  ctaText: string;
  dismissText: string;
  endsAt?: Date | null;
  showCountdown: boolean;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const OfferSchema = new Schema<IOffer>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "new_user_offer",
      index: true,
    },
    badgeText: {
      type: String,
      required: true,
      trim: true,
      default: "Limited Offer",
      maxlength: 60,
    },
    headlinePrefix: {
      type: String,
      trim: true,
      default: "Save",
      maxlength: 30,
    },
    discountPercentage: {
      type: Number,
      required: true,
      default: 20,
      min: 0,
      max: 99,
    },
    headline: {
      type: String,
      required: true,
      trim: true,
      default: "On Your 1st Purchase",
      maxlength: 120,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      default:
        "Join the Orake tribe — be the first to know about new drops, secret deals & gut-first flavor hacks.",
      maxlength: 300,
    },
    ctaText: {
      type: String,
      required: true,
      trim: true,
      default: "Sign Up",
      maxlength: 40,
    },
    dismissText: {
      type: String,
      trim: true,
      default: "No thanks, I prefer paying full price",
      maxlength: 100,
    },
    endsAt: { type: Date, default: null },
    showCountdown: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

if (process.env.NODE_ENV !== "production") {
  delete (mongoose.models as Record<string, unknown>).Offer;
}

export const Offer =
  mongoose.models.Offer || mongoose.model<IOffer>("Offer", OfferSchema);

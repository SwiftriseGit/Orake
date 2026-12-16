export interface NewUserOfferDTO {
  _id?: string;
  badgeText: string;
  headlinePrefix: string;
  discountPercentage: number;
  headline: string;
  description: string;
  ctaText: string;
  dismissText: string;
  endsAt: string | null;
  showCountdown: boolean;
  isActive: boolean;
  updatedAt?: string;
}

export const DEFAULT_NEW_USER_OFFER: NewUserOfferDTO = {
  badgeText: "Limited Offer",
  headlinePrefix: "Save",
  discountPercentage: 20,
  headline: "On Your 1st Purchase",
  description:
    "Join the Orake tribe — be the first to know about new drops, secret deals & gut-first flavor hacks.",
  ctaText: "Sign Up",
  dismissText: "No thanks, I prefer paying full price",
  endsAt: null,
  showCountdown: true,
  isActive: true,
};

export function isNewUserOfferLive(
  offer: Pick<NewUserOfferDTO, "isActive" | "endsAt">,
  nowMs: number = Date.now()
): boolean {
  if (!offer.isActive) return false;
  if (offer.endsAt) {
    const endMs = new Date(offer.endsAt).getTime();
    if (Number.isFinite(endMs) && nowMs >= endMs) return false;
  }
  return true;
}

export function formatOfferCountdown(
  endsAt: string | null | undefined,
  nowMs: number | null
): string | null {
  if (!endsAt || nowMs === null) return null;
  const endMs = new Date(endsAt).getTime();
  if (!Number.isFinite(endMs)) return null;
  const remaining = endMs - nowMs;
  if (remaining <= 0) return null;

  const totalMinutes = Math.max(1, Math.floor(remaining / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `Ends in ${days}d ${hours}h` : `Ends in ${days}d`;
  }
  if (hours > 0) {
    return mins > 0 ? `Ends in ${hours}h ${mins}m` : `Ends in ${hours}h`;
  }
  return `Ends in ${mins}m`;
}

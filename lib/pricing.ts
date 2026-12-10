export function clampDiscount(discount?: number | null): number {
  const num = Number(discount ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(100, num);
}

/**
 * Compute selling price after percentage discount, always rounded down.
 */
export function calculateDiscountedPrice(
  basePrice: number,
  discountPercent?: number | null
): number {
  const mrp = Number(basePrice);
  if (!Number.isFinite(mrp) || mrp <= 0) return 0;
  const pct = clampDiscount(discountPercent);
  return Math.floor(mrp * (1 - pct / 100));
}

/**
 * Resolve storefront price details for a product:
 * - Guest (not logged in): pays full MRP price with no discount badge.
 * - Logged-in customer: pays rounded-down discounted price when discount > 0.
 */
export function resolveProductPrices(
  product: { price: number; oldPrice?: number | null; discount?: number | null },
  isLoggedIn: boolean
) {
  const basePrice =
    product.oldPrice && product.oldPrice > 0 ? Number(product.oldPrice) : Number(product.price || 0);
  const rawPct = clampDiscount(product.discount);
  const discountedPrice =
    rawPct > 0
      ? calculateDiscountedPrice(basePrice, rawPct)
      : Math.floor(Number(product.price || basePrice));

  const effectiveDiscountPct =
    rawPct > 0
      ? rawPct
      : basePrice > discountedPrice
        ? Math.round(((basePrice - discountedPrice) / basePrice) * 100)
        : 0;

  if (!isLoggedIn) {
    return {
      basePrice,
      effectivePrice: basePrice,
      discountPercent: 0,
      hasDiscount: false,
    };
  }

  return {
    basePrice,
    effectivePrice: discountedPrice,
    discountPercent: effectiveDiscountPct,
    hasDiscount: discountedPrice < basePrice && effectiveDiscountPct > 0,
  };
}

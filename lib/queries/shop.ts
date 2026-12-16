import { queryOptions } from "@tanstack/react-query";
import type { ProductType } from "@/models/Product";
import type { NewUserOfferDTO } from "@/lib/offer-utils";

export interface ShopCountsResponse {
  cartCount: number;
  wishlistCount: number | null;
}

export interface ShopActiveOfferResponse {
  offer: NewUserOfferDTO | null;
}

export const shopKeys = {
  counts: ["shop-counts"] as const,
  offer: ["shop-active-offer"] as const,
  wishlistProductsRoot: ["wishlist-products"] as const,
  wishlistProducts: (slugs: string[]) =>
    ["wishlist-products", ...[...slugs].filter(Boolean).sort()] as const,
};

export const shopActiveOfferQueryOptions = () =>
  queryOptions({
    queryKey: shopKeys.offer,
    queryFn: async (): Promise<ShopActiveOfferResponse> => {
      const res = await fetch("/api/offers/active", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load active storefront offer");
      }
      return res.json();
    },
    staleTime: 30 * 1000,
  });

export const shopCountsQueryOptions = () =>
  queryOptions({
    queryKey: shopKeys.counts,
    queryFn: async (): Promise<ShopCountsResponse> => {
      const res = await fetch("/api/shop/counts", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("Failed to load cart and wishlist counts");
      }
      return res.json();
    },
    staleTime: 15 * 1000,
  });

export const wishlistProductsQueryOptions = (slugs: string[]) => {
  const sortedSlugs = [...slugs].filter(Boolean).sort();
  return queryOptions({
    queryKey: shopKeys.wishlistProducts(sortedSlugs),
    queryFn: async (): Promise<ProductType[]> => {
      if (sortedSlugs.length === 0) return [];
      const params = new URLSearchParams({ slugs: sortedSlugs.join(",") });
      const res = await fetch(`/api/products/by-slugs?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to fetch wishlist products");
      }
      const data = await res.json();
      return data.products ?? [];
    },
    enabled: sortedSlugs.length > 0,
    staleTime: 60 * 1000,
  });
};

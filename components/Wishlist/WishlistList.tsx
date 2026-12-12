"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { textFont } from "@/lib/fonts";
import WishlistCard from "./WishlistCard";
import EmptyWishlist from "./EmptyWishlist";
import { toggleWishlist } from "@/actions/wishlist";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { shopKeys, wishlistProductsQueryOptions } from "@/lib/queries/shop";
import { toast } from "sonner";
import { useCartWishlistStore } from "@/store/useCartWishlistStore";
import { useGuestWishlistStore } from "@/store/useGuestWishlistStore";
import { ProductType } from "@/models/Product";
import { useState, useEffect, useMemo } from "react";

interface WishlistListProps {
  initialItems: ProductType[];
  isLoggedIn?: boolean;
}

export default function WishlistList({ initialItems, isLoggedIn = false }: WishlistListProps) {
  const queryClient = useQueryClient();
  const { decrementWishlist } = useCartWishlistStore();
  const guestWishlist = useGuestWishlistStore();
  const [guestHydrated, setGuestHydrated] = useState(isLoggedIn);
  const [removedIds, setRemovedIds] = useState<string[]>([]);

  useEffect(() => {
    if (isLoggedIn) {
      setGuestHydrated(true);
      return;
    }
    guestWishlist.hydrate();
    setGuestHydrated(true);
  }, [isLoggedIn]);

  const guestSlugs = isLoggedIn ? [] : guestWishlist.slugs;
  const { data: guestItems = [], isPending: guestQueryPending } = useQuery({
    ...wishlistProductsQueryOptions(guestSlugs),
    enabled: !isLoggedIn && guestHydrated && guestSlugs.length > 0,
  });

  const removeMutation = useMutation({
    mutationFn: (productId: string) => toggleWishlist(productId),
    onMutate: (productId) => {
      decrementWishlist();
      setRemovedIds((prev) => [...prev, productId]);
      return { productId };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) {
        setRemovedIds((prev) => prev.filter((id) => id !== ctx.productId));
      }
      toast.error("Failed to remove item");
    },
    onSuccess: (res, productId) => {
      if (!res.success) {
        setRemovedIds((prev) => prev.filter((id) => id !== productId));
        toast.error(res.error || "Failed to update wishlist");
      }
      queryClient.invalidateQueries({ queryKey: shopKeys.counts });
    },
  });

  const items = useMemo(() => {
    if (!isLoggedIn) return guestItems;
    return initialItems.filter((item) => !removedIds.includes(item._id));
  }, [isLoggedIn, guestItems, initialItems, removedIds]);

  const guestLoading = !isLoggedIn && (!guestHydrated || (guestSlugs.length > 0 && guestQueryPending));

  const removeItem = (productId: string, slug: string) => {
    if (isLoggedIn) {
      if (guestWishlist.has(slug)) {
        guestWishlist.toggle(slug);
      }
      removeMutation.mutate(productId);
    } else {
      guestWishlist.toggle(slug);
      decrementWishlist();
      queryClient.invalidateQueries({ queryKey: shopKeys.wishlistProductsRoot });
      queryClient.invalidateQueries({ queryKey: shopKeys.counts });
    }
  };

  if (guestLoading) {
    return (
      <div className="px-4 sm:px-8 lg:px-14 xl:px-20 py-10 md:py-16">
        <div className="max-w-[1440px] mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="animate-pulse bg-gray-100 rounded-[1.5rem] h-80" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-8 lg:px-14 xl:px-20 py-10 md:py-16">
      <div className="max-w-[1440px] mx-auto">
        {/* Top bar */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-8 sm:mb-10 pb-5 sm:pb-6 border-b border-gray-200">
            <p className={`${textFont.className} text-gray-400 text-xs sm:text-sm tracking-widest uppercase`}>{items.length} Products</p>
            <Link href="/products" className={`${textFont.className} inline-flex items-center gap-2 text-[#c25b5e] hover:text-[#15161b] text-xs sm:text-sm font-bold uppercase tracking-widest transition-colors`}>
              Continue Shopping <ArrowRight size={16} />
            </Link>
          </div>
        )}

        {items.length === 0 ? (
          <EmptyWishlist />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {items.map((item) => (
              <WishlistCard key={item._id} item={item} onRemove={() => removeItem(item._id, item.slug)} isLoggedIn={isLoggedIn} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

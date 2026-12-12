"use client";
import EmptyCart from "./EmptyCart";
import CartItem from "./CartItem";
import OrderSummary from "./OrderSummary";
import { updateCartItemQty, removeFromCart } from "@/actions/cart";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { shopKeys } from "@/lib/queries/shop";
import { authClient } from "@/lib/auth-client";
import { resolveProductPrices, calculatePotentialMemberSavings } from "@/lib/pricing";
import { toast } from "sonner";
import { useCartWishlistStore } from "@/store/useCartWishlistStore";

interface CartItemType {
  id: number | string;
  name: string;
  flavor: string;
  price: number;
  discountedPrice?: number;
  oldPrice: number;
  discount?: number;
  qty: number;
  image: string;
}

export default function CartList({ initialItems: items, isLoggedIn = false }: { initialItems: CartItemType[], isLoggedIn?: boolean }) {
  const queryClient = useQueryClient();
  const { decrementCart } = useCartWishlistStore();
  const { data: sessionData, isPending: isSessionPending } = authClient.useSession();
  const activeLoggedIn = isSessionPending ? isLoggedIn : !!sessionData?.user;

  const updateQtyMutation = useMutation({
    mutationFn: ({ id, newQty }: { id: string; newQty: number }) => updateCartItemQty(id, newQty),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || "Failed to update quantity");
      } else {
        queryClient.invalidateQueries({ queryKey: shopKeys.counts });
      }
    },
    onError: () => toast.error("Failed to update quantity"),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) => removeFromCart(id),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || "Failed to remove item");
      } else {
        decrementCart();
        queryClient.invalidateQueries({ queryKey: shopKeys.counts });
      }
    },
    onError: () => toast.error("Failed to remove item"),
  });

  const updateQty = (id: number | string, delta: number) => {
    const item = items.find(i => i.id === id);
    if (!item) return;
    const newQty = Math.max(1, item.qty + delta);
    updateQtyMutation.mutate({ id: id.toString(), newQty });
  };

  const removeItem = (id: number | string) => {
    removeMutation.mutate(id.toString());
  };

  const displayItems = items.map(i => {
    const { effectivePrice, basePrice } = resolveProductPrices(
      { price: i.discountedPrice ?? i.price, oldPrice: i.oldPrice, discount: i.discount },
      activeLoggedIn
    );
    return {
      ...i,
      price: effectivePrice,
      oldPrice: basePrice,
    };
  });

  const subtotal = displayItems.reduce((sum, i) => sum + i.price * i.qty, 0);
  const savings = displayItems.reduce((sum, i) => {
    if (i.oldPrice && i.oldPrice > i.price) {
      return sum + (i.oldPrice - i.price) * i.qty;
    }
    return sum;
  }, 0);
  const potentialMemberSavings = activeLoggedIn
    ? 0
    : calculatePotentialMemberSavings(items);
  const total = subtotal;

  if (items.length === 0) return <EmptyCart />;

  return (
    <div className="px-4 sm:px-8 lg:px-14 xl:px-20 py-8 md:py-14">
      <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
        {/* Cart Items */}
        <div className="flex-1 min-w-0 w-full">
          <div className="space-y-4">
            {displayItems.map(item => (
              <CartItem key={item.id} item={item as any} onUpdateQty={updateQty} onRemove={removeItem} />
            ))}
          </div>
        </div>

        {/* Order Summary */}
        <OrderSummary 
          subtotal={subtotal} 
          savings={savings} 
          potentialMemberSavings={potentialMemberSavings}
          total={total} 
          itemsQty={items.reduce((sum, i) => sum + i.qty, 0)}
          isLoggedIn={activeLoggedIn}
        />
      </div>
    </div>
  );
}
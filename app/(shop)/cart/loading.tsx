import { CartContentSkeleton } from "@/components/ShopSkeletons";

export default function CartLoading() {
  return (
    <div className="min-h-screen bg-white">
      <CartContentSkeleton />
    </div>
  );
}

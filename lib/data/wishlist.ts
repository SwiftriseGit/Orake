import "server-only";
import { connectDB } from "@/lib/db";
import { Wishlist } from "@/models/Wishlist";
import { Product } from "@/models/Product";
import { getSession } from "@/lib/session";
import { headers } from "next/headers";

export async function getWishlist() {
  await headers();
  try {
    const session = await getSession();
    if (!session?.user) return { items: [] };

    await connectDB();  

    const wishlistDocs = await Wishlist.find({ userId: session.user.id })
      .populate({
        path: "productId",
        model: Product,
        select: "_id name slug price oldPrice size image stock",
      })
      .lean();

   const items = wishlistDocs
      .filter((doc: any) => doc.productId) // Remove nulls
      .map((doc: any) => {
        const p = doc.productId;
        return {
          ...p,
          _id: p._id.toString(), // CRITICAL FIX: Convert ObjectId to String
        };
      });

    return { items: items };

  } catch (error) {
    console.error("Failed to fetch wishlist:", error);
    return { items: [] };
  }
}

export async function getWishlistCount(): Promise<number> {
  await headers();
  try {
    const session = await getSession();
    if (!session?.user) return 0;
    await connectDB();
    return await Wishlist.countDocuments({ userId: session.user.id });
  } catch {
    return 0;
  }
}


export async function getUserWishlist(): Promise<string[]> {
  await headers();
  try {
    const session = await getSession();
    if (!session?.user) {
      return []
    }
    await connectDB();
    const wishlistItems = await Wishlist.find({ userId: session.user.id }).lean();

    return wishlistItems.map(item => item.productId.toString());
  } catch (er) {
    console.log(er)
    return []
  }
}
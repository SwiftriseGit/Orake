import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { getSession } from "@/lib/session";
import { claimGuestOrdersForUser } from "@/lib/order-tracking";

export async function getOrders() {
  // No 'use cache' — per-user data, always fresh
  // headers() must be outside try/catch so Next.js can detect dynamic usage during prerender
  const session = await getSession();
  if (!session?.user) return { orders: [], total: 0 };

  try {
    await connectDB();

    if (session.user.email) {
      await claimGuestOrdersForUser(session.user.id, session.user.email);
    }

    const query = {
      userId: session.user.id,
      isPaid: true,
    };

    const total = await Order.countDocuments(query);
    const orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .lean();

    return {
      orders: JSON.parse(JSON.stringify(orders)),
      total,
    };
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    return { orders: [], total: 0 };
  }
}


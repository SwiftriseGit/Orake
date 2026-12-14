'use server';

import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Cart } from "@/models/Cart";
import "@/models/Product";
import { getSession } from "@/lib/session";
import { cookies } from "next/headers";
import { updateTag, revalidatePath } from "next/cache";
import { razorpay } from "@/lib/razorpay";
import { resolveProductPrices } from "@/lib/pricing";
import {
  buildTrackOrderPath,
  claimGuestOrdersForUser,
  normalizeEmail,
} from "@/lib/order-tracking";
import { MIN_ORDER_QTY } from "@/lib/order-state";
import { submitCancellationRequest } from "@/lib/order-cancellation";

interface ShippingAddress {
  fullName: string;
  phone: string;
  email?: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export async function placeOrder(
  shippingAddress: ShippingAddress,
  paymentMethod: string = "Razorpay",
  idempotencyKey?: string
) {
  try {
    if (paymentMethod !== "Razorpay") {
      throw new Error("Only online payment via Razorpay is supported.");
    }

    const [session, cookieStore] = await Promise.all([getSession(), cookies()]);
    const guestId = cookieStore.get("guestId")?.value;

    const fullName = shippingAddress.fullName?.trim();
    const phone = shippingAddress.phone?.trim();
    const street = shippingAddress.street?.trim();
    const city = shippingAddress.city?.trim();
    const state = shippingAddress.state?.trim();
    const postalCode = shippingAddress.postalCode?.trim();
    const country = shippingAddress.country?.trim() || "India";
    const customerEmail = normalizeEmail(session?.user?.email || shippingAddress.email);

    if (!fullName || !phone || !street || !city || !state || !postalCode) {
      throw new Error("Please complete all required shipping address fields.");
    }
    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      throw new Error("Please provide a valid email address for order confirmation and tracking.");
    }
    if (phone.replace(/\D/g, "").length < 10) {
      throw new Error("Please enter a valid 10-digit mobile number.");
    }

    if (!session?.user && !guestId) {
      throw new Error("Cart is empty");
    }

    await connectDB();

    const cartQuery = session?.user ? { userId: session.user.id } : { guestId };
    const cart = await Cart.findOne(cartQuery).populate("items.productId").lean() as any;

    const validItems = (cart?.items || []).filter((item: any) => item.productId && item.quantity > 0);
    if (validItems.length === 0) {
      throw new Error("Cart is empty");
    }

    const totalQty = validItems.reduce((acc: number, item: any) => acc + item.quantity, 0);
    if (totalQty < MIN_ORDER_QTY) {
      throw new Error(`Minimum order quantity is ${MIN_ORDER_QTY} items.`);
    }

    const isAuthenticated = !!session?.user;

    const orderItems = validItems.map((item: any) => {
      const product = item.productId;
      const { effectivePrice } = resolveProductPrices(product, isAuthenticated);
      return {
        name: product.name,
        quantity: item.quantity,
        image:
          typeof product.image === "string"
            ? product.image
            : product.image?.url || "/can1.png",
        price: effectivePrice,
        productId: product._id,
      };
    });

    const itemsPrice = orderItems.reduce(
      (acc: number, item: any) => acc + item.price * item.quantity,
      0
    );
    const shippingPrice = itemsPrice > 999 ? 0 : 99;
    const taxPrice = 0;
    const totalPrice = itemsPrice + shippingPrice + taxPrice;

    const amountInPaise = Math.round(totalPrice * 100);
    if (amountInPaise < 100) {
      throw new Error("Order amount must be at least ₹1 for online payment.");
    }

    const cleanIdempotencyKey =
      typeof idempotencyKey === "string" ? idempotencyKey.trim().slice(0, 100) : "";

    if (cleanIdempotencyKey) {
      const existingByKey = (await Order.findOne({
        idempotencyKey: cleanIdempotencyKey,
      }).lean()) as any;

      if (existingByKey) {
        if (existingByKey.isPaid) {
          return {
            success: false,
            error: "Payment for this checkout attempt was already completed.",
          };
        }
        if (
          !existingByKey.isCancelled &&
          existingByKey.totalPrice === totalPrice &&
          existingByKey.paymentResult?.id
        ) {
          const existingNumber = existingByKey.orderNumber || existingByKey._id.toString();
          return {
            success: true,
            orderId: existingByKey._id.toString(),
            orderNumber: existingNumber,
            trackingUrl: buildTrackOrderPath(existingNumber, customerEmail),
            totalPrice: existingByKey.totalPrice,
            razorpayOrderId: existingByKey.paymentResult.id,
          };
        }
        await Order.deleteOne({ _id: existingByKey._id, isPaid: false }).catch(() => {});
      }
    }

    const rzpReceipt = cleanIdempotencyKey
      ? `rcpt_${cleanIdempotencyKey.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32)}`
      : `receipt_${Date.now()}`;

    const rzpOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: rzpReceipt,
      notes: cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : undefined,
    });

    const order = new Order({
      userId: session?.user?.id,
      guestId: !session?.user ? guestId : undefined,
      customerEmail,
      guestEmail: !session?.user ? customerEmail : undefined,
      idempotencyKey: cleanIdempotencyKey || undefined,
      orderItems,
      shippingAddress: {
        fullName,
        phone,
        email: customerEmail,
        street,
        city,
        state,
        postalCode,
        country,
      },
      paymentMethod: "Razorpay",
      paymentResult: {
        id: rzpOrder.id,
        status: rzpOrder.status,
        update_time: new Date().toISOString(),
        email_address: customerEmail,
      },
      taxPrice,
      shippingPrice,
      totalPrice,
      isPaid: false,
      isCancelled: false,
      cancellationStatus: "NONE",
      refundStatus: "NONE",
    });

    try {
      await order.save();
    } catch (saveErr: any) {
      if (saveErr?.code === 11000 && cleanIdempotencyKey) {
        const raced = (await Order.findOne({ idempotencyKey: cleanIdempotencyKey }).lean()) as any;
        if (raced && !raced.isPaid && !raced.isCancelled && raced.paymentResult?.id) {
          const racedNum = raced.orderNumber || raced._id.toString();
          return {
            success: true,
            orderId: raced._id.toString(),
            orderNumber: racedNum,
            trackingUrl: buildTrackOrderPath(racedNum, customerEmail),
            totalPrice: raced.totalPrice,
            razorpayOrderId: raced.paymentResult.id,
          };
        }
      }
      throw saveErr;
    }

    const orderNumber = order.orderNumber || order._id.toString();

    return {
      success: true,
      orderId: order._id.toString(),
      orderNumber,
      trackingUrl: buildTrackOrderPath(orderNumber, customerEmail),
      totalPrice,
      razorpayOrderId: order.paymentResult?.id,
    };
  } catch (error: any) {
    console.error("Place order error:", error);
    return { success: false, error: error.message };
  }
}

export async function cancelOrder(id: string, reason?: string) {
  try {
    const session = await getSession();
    if (!session?.user) return { success: false, error: "Unauthorized" };

    await connectDB();

    if (session.user.email) {
      await claimGuestOrdersForUser(session.user.id, session.user.email);
    }

    const order = await Order.findOne({ _id: id, userId: session.user.id }).lean();
    if (!order) return { success: false, error: "Order not found" };

    const result = await submitCancellationRequest(id, reason);
    if (!result.success) {
      return { success: false, error: result.error };
    }

    updateTag("orders");
    updateTag("admin-orders");
    updateTag("admin-cancellations");
    updateTag("admin-stats");
    revalidatePath("/account");

    return { success: true, order: JSON.parse(JSON.stringify(result.order)) };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteAbandonedOrder(id: string) {
  try {
    const session = await getSession();
    await connectDB();
    
    const order = await Order.findById(id);
    if (!order) return { success: true };

    if (order.userId) {
      if (!session?.user || order.userId.toString() !== session.user.id) {
        return { success: false, error: "Unauthorized" };
      }
    }
    
    // Only allow deleting if it's a Razorpay order that was never paid
    if (order.paymentMethod === "Razorpay" && !order.isPaid) {
      await Order.findByIdAndDelete(id);
      updateTag("admin-orders");
      updateTag("admin-stats");
      return { success: true };
    }
    
    return { success: false, error: "Cannot delete this order" };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

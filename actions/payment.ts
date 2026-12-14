'use server';

import { razorpay } from '@/lib/razorpay';

export async function createRazorpayOrder(amount: number, currency: string = 'INR') {
  try {
    // Validate amount (in rupees)
    if (amount < 1) {
      throw new Error('Amount must be at least ₹1');
    }

    // Create order
    const order = await razorpay.orders.create({
      amount: amount * 100, // Convert to paisa (smallest currency unit)
      currency: currency,
      receipt: `receipt_${Date.now()}`,
      notes: {
        // Add custom metadata
        created_at: new Date().toISOString(),
      },
    });

    return {
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
    };
  } catch (error) {
    console.error('Order creation failed:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Order creation failed',
    };
  }
}

import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { clearCart } from "@/actions/cart";
import { sendConfirmedOrderEmailOnce } from "@/lib/order-confirmation";
import { updateTag, revalidatePath } from "next/cache";

export async function verifyPayment(
  razorpay_order_id: string,
  razorpay_payment_id: string,
  razorpay_signature: string,
  dbOrderId: string
) {
  try {
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !dbOrderId) {
      return { success: false, error: "Missing payment verification details" };
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return { success: false, error: "Payment configuration error" };
    }

    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const generatedSignature = crypto
      .createHmac("sha256", secret)
      .update(text)
      .digest("hex");

    const expectedBuf = Buffer.from(generatedSignature, "hex");
    const actualBuf = Buffer.from(razorpay_signature, "hex");
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      return { success: false, error: "Invalid payment signature" };
    }

    await connectDB();

    const existingOrder = await Order.findById(dbOrderId);
    if (!existingOrder) {
      return { success: false, error: "Order not found" };
    }

    if (
      existingOrder.paymentMethod !== "Razorpay" ||
      existingOrder.paymentResult?.id !== razorpay_order_id
    ) {
      return { success: false, error: "Order ID mismatch during payment verification" };
    }

    if (existingOrder.isCancelled) {
      return { success: false, error: "This order has been cancelled." };
    }

    // Idempotent fast-path if webhook or an earlier verify call already confirmed this order
    if (existingOrder.isPaid) {
      return { success: true, alreadyVerified: true };
    }

    // Verify live payment status, currency, and exact INR amount with Razorpay gateway
    const livePayment = await razorpay.payments.fetch(razorpay_payment_id);
    if (
      !livePayment ||
      livePayment.order_id !== razorpay_order_id ||
      livePayment.currency !== "INR"
    ) {
      return { success: false, error: "Payment verification mismatch with Razorpay gateway" };
    }

    const expectedPaise = Math.round(Number(existingOrder.totalPrice || 0) * 100);
    if (Number(livePayment.amount) !== expectedPaise) {
      return { success: false, error: "Paid amount does not match order total" };
    }

    if (livePayment.status !== "captured" && livePayment.status !== "authorized") {
      return {
        success: false,
        error: `Payment was not completed (gateway status: ${livePayment.status}).`,
      };
    }

    const claimed = await Order.findOneAndUpdate(
      { _id: dbOrderId, isPaid: false, isCancelled: { $ne: true } },
      {
        $set: {
          isPaid: true,
          paidAt: new Date(),
          "paymentResult.paymentId": razorpay_payment_id,
          "paymentResult.status": livePayment.status === "captured" ? "paid" : "authorized",
          "paymentResult.update_time": new Date().toISOString(),
        },
      },
      { new: true }
    );

    if (!claimed) {
      const latest = await Order.findById(dbOrderId).lean();
      if (latest?.isPaid) {
        return { success: true, alreadyVerified: true };
      }
      return { success: false, error: "Order could not be confirmed." };
    }

    await clearCart();
    await sendConfirmedOrderEmailOnce(dbOrderId);

    updateTag("orders");
    updateTag("admin-orders");
    updateTag("admin-stats");
    revalidatePath("/account");
    revalidatePath("/cart");
    return { success: true };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Payment verification failed",
    };
  }
}
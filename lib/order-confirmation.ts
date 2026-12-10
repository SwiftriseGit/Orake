import "server-only";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { sendOrderConfirmationEmail } from "@/lib/mailer";
import { buildTrackOrderPath, getAppBaseUrl } from "@/lib/order-tracking";

/**
 * Atomically marks confirmationEmailSent=true and sends the order confirmation email
 * exactly once, and ONLY for paid online (Razorpay) orders.
 */
export async function sendConfirmedOrderEmailOnce(orderId: string): Promise<boolean> {
  await connectDB();

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      confirmationEmailSent: { $ne: true },
      isCancelled: { $ne: true },
      status: { $ne: "Cancelled" },
      isPaid: true,
    },
    { $set: { confirmationEmailSent: true } },
    { new: true }
  );

  if (!order) {
    return false;
  }

  const targetEmail =
    order.customerEmail || order.guestEmail || order.shippingAddress?.email;
  if (!targetEmail) {
    return false;
  }

  const orderNum = order.orderNumber || order._id.toString();
  const trackUrl = `${getAppBaseUrl()}${buildTrackOrderPath(orderNum, targetEmail)}`;

  try {
    await sendOrderConfirmationEmail({
      to: targetEmail,
      orderNumber: orderNum,
      customerName: order.shippingAddress?.fullName || "Valued Customer",
      totalPrice: order.totalPrice,
      shippingAddress: order.shippingAddress,
      orderItems: order.orderItems,
      trackUrl,
    });
    return true;
  } catch (err) {
    // Allow future retry (e.g. webhook) if SMTP transiently fails
    await Order.updateOne(
      { _id: order._id },
      { $set: { confirmationEmailSent: false } }
    ).catch(() => {});
    console.error("Order confirmation email failed:", err);
    return false;
  }
}

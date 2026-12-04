import "server-only";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { sendOrderConfirmationEmail } from "@/lib/mailer";

/**
 * Atomically marks confirmationEmailSent=true and sends the order confirmation email
 * exactly once, and ONLY for confirmed orders (COD or paid online orders).
 * Unpaid online (Razorpay) pending/cancelled orders are never emailed.
 */
export async function sendConfirmedOrderEmailOnce(orderId: string): Promise<boolean> {
  await connectDB();

  const order = await Order.findOneAndUpdate(
    {
      _id: orderId,
      confirmationEmailSent: { $ne: true },
      status: { $ne: "Cancelled" },
      $or: [{ paymentMethod: "COD" }, { isPaid: true }],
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

  try {
    await sendOrderConfirmationEmail({
      to: targetEmail,
      orderNumber: order.orderNumber || order._id.toString(),
      customerName: order.shippingAddress?.fullName || "Valued Customer",
      totalPrice: order.totalPrice,
      paymentMethod: order.paymentMethod,
      shippingAddress: order.shippingAddress,
      orderItems: order.orderItems,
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

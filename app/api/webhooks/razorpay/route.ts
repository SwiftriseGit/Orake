import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Cart } from "@/models/Cart";
import { sendConfirmedOrderEmailOnce } from "@/lib/order-confirmation";

async function handlePaidOrder(razorpayOrderId: string, razorpayPaymentId?: string) {
  const order = await Order.findOneAndUpdate(
    { "paymentResult.id": razorpayOrderId, isPaid: false },
    {
      $set: {
        isPaid: true,
        paidAt: new Date(),
        status: "Processing",
        "paymentResult.status": "paid",
        "paymentResult.update_time": new Date().toISOString(),
        ...(razorpayPaymentId ? { "paymentResult.paymentId": razorpayPaymentId } : {}),
      },
    },
    { new: true }
  );

  const targetOrder = order || (await Order.findOne({ "paymentResult.id": razorpayOrderId }));
  if (!targetOrder) return;

  if (targetOrder.userId) {
    await Cart.findOneAndUpdate({ userId: targetOrder.userId }, { items: [] }).catch(() => {});
  }

  await sendConfirmedOrderEmailOnce(targetOrder._id.toString());
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error("Webhook secret is missing");
      return NextResponse.json({ error: "Webhook secret not configured" }, { status: 500 });
    }

    if (!signature) {
      return NextResponse.json({ error: "Missing signature" }, { status: 400 });
    }

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(body)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "hex");
    const actualBuf = Buffer.from(signature, "hex");
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      console.error("Invalid signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }

    const payload = JSON.parse(body);
    const event = payload.event;

    await connectDB();

    switch (event) {
      case "order.paid": {
        const orderDetails = payload.payload?.order?.entity;
        const paymentDetails = payload.payload?.payment?.entity;
        if (orderDetails?.id) {
          await handlePaidOrder(orderDetails.id, paymentDetails?.id);
        }
        break;
      }

      case "payment.captured": {
        const paymentDetails = payload.payload?.payment?.entity;
        if (paymentDetails?.order_id) {
          await handlePaidOrder(paymentDetails.order_id, paymentDetails.id);
        }
        break;
      }

      case "payment.failed": {
        const failedDetails = payload.payload?.payment?.entity;
        if (failedDetails?.order_id) {
          await Order.findOneAndUpdate(
            { "paymentResult.id": failedDetails.order_id, isPaid: false },
            {
              $set: {
                status: "Cancelled",
                "paymentResult.status": "failed",
                "paymentResult.update_time": new Date().toISOString(),
              },
            }
          );
        }
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ status: "success" }, { status: 200 });
  } catch (error) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

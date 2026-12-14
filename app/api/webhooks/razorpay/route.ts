import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { revalidatePath, revalidateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Cart } from "@/models/Cart";
import { sendConfirmedOrderEmailOnce } from "@/lib/order-confirmation";
import { sendRefundProcessedEmail } from "@/lib/mailer";

function invalidateOrderCaches() {
  revalidateTag("orders", "max");
  revalidateTag("admin-orders", "max");
  revalidateTag("admin-cancellations", "max");
  revalidateTag("admin-stats", "max");
  revalidatePath("/account");
}

function buildRefundOrderQuery(refund: any) {
  const orClauses: Record<string, any>[] = [];
  if (refund?.id) {
    orClauses.push({ "refundResult.id": refund.id });
  }
  if (refund?.payment_id) {
    orClauses.push({ "paymentResult.paymentId": refund.payment_id });
  }
  const noteOrderId = refund?.notes?.orderId;
  if (noteOrderId && ObjectId.isValid(noteOrderId)) {
    orClauses.push({ _id: new ObjectId(noteOrderId) });
  }
  if (refund?.notes?.orderNumber) {
    orClauses.push({ orderNumber: refund.notes.orderNumber });
  }
  return orClauses.length > 0 ? { $or: orClauses } : null;
}

async function handlePaidOrder(razorpayOrderId: string, razorpayPaymentId?: string) {
  const order = await Order.findOneAndUpdate(
    { "paymentResult.id": razorpayOrderId, isPaid: false, isCancelled: { $ne: true } },
    {
      $set: {
        isPaid: true,
        paidAt: new Date(),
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
  } else if (targetOrder.guestId) {
    await Cart.findOneAndUpdate({ guestId: targetOrder.guestId }, { items: [] }).catch(() => {});
  }

  await sendConfirmedOrderEmailOnce(targetOrder._id.toString());
  invalidateOrderCaches();
}

async function handleRefundCreated(refund: any) {
  const match = buildRefundOrderQuery(refund);
  if (!match || !refund?.id) return;

  await Order.findOneAndUpdate(
    { ...match, refundStatus: { $ne: "PROCESSED" } },
    {
      $set: {
        cancellationStatus: "APPROVED",
        isCancelled: true,
        refundStatus: "PENDING",
        "refundResult.id": refund.id,
        "refundResult.status": refund.status || "pending",
        "refundResult.amount": Number(refund.amount || 0) / 100,
        "refundResult.speed": refund.speed_processed || refund.speed_requested || "normal",
        "refundResult.initiatedAt": new Date(),
      },
    }
  );

  invalidateOrderCaches();
}

async function handleRefundProcessed(refund: any) {
  const match = buildRefundOrderQuery(refund);
  if (!match || !refund?.id) return;

  const arn =
    refund.acquirer_data?.arn ||
    refund.acquirer_data?.rrn ||
    refund.acquirer_data?.utr ||
    "";

  // Atomic transition guard prevents duplicate completion emails
  const updated = (await Order.findOneAndUpdate(
    { ...match, refundStatus: { $ne: "PROCESSED" } },
    {
      $set: {
        cancellationStatus: "APPROVED",
        isCancelled: true,
        refundStatus: "PROCESSED",
        "refundResult.id": refund.id,
        "refundResult.status": "processed",
        "refundResult.amount": Number(refund.amount || 0) / 100,
        "refundResult.speed": refund.speed_processed || "normal",
        "refundResult.arn": arn,
        "refundResult.processedAt": new Date(),
      },
    },
    { new: true }
  ).lean()) as any;

  invalidateOrderCaches();

  if (updated) {
    const email =
      updated.customerEmail || updated.guestEmail || updated.shippingAddress?.email;
    if (email) {
      await sendRefundProcessedEmail({
        to: email,
        orderNumber: updated.orderNumber || updated._id.toString(),
        customerName: updated.shippingAddress?.fullName || "Valued Customer",
        amount: updated.refundResult?.amount ?? updated.totalPrice,
        refundId: refund.id,
        arn,
      }).catch((err) => console.error("Failed to send refund processed email:", err));
    }
  }
}

async function handleRefundFailed(refund: any, paymentEntity?: any) {
  const match = buildRefundOrderQuery(refund);
  if (!match || !refund?.id) return;

  await Order.findOneAndUpdate(
    { ...match, refundStatus: { $ne: "PROCESSED" } },
    {
      $set: {
        refundStatus: "FAILED",
        "refundResult.id": refund.id,
        "refundResult.status": "failed",
        "refundResult.failedReason":
          paymentEntity?.error_description || "Refund failed by bank or payment gateway.",
      },
    }
  );

  invalidateOrderCaches();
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
                isCancelled: true,
                "paymentResult.status": "failed",
                "paymentResult.update_time": new Date().toISOString(),
              },
            }
          );
        }
        break;
      }

      case "refund.created": {
        const refundDetails = payload.payload?.refund?.entity;
        if (refundDetails) {
          await handleRefundCreated(refundDetails);
        }
        break;
      }

      case "refund.processed": {
        const refundDetails = payload.payload?.refund?.entity;
        if (refundDetails) {
          await handleRefundProcessed(refundDetails);
        }
        break;
      }

      case "refund.failed": {
        const refundDetails = payload.payload?.refund?.entity;
        const paymentDetails = payload.payload?.payment?.entity;
        if (refundDetails) {
          await handleRefundFailed(refundDetails, paymentDetails);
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

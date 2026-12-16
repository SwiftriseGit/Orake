import mongoose, { Schema } from "mongoose";
import { OrderItemSchema, type IOrderItem } from "./OrderItem";
import { Counter } from "./Counter";

export interface IOrder {
    orderNumber?: string;
    customerEmail?: string;
    userId?: mongoose.Schema.Types.ObjectId;
    guestId?: string;
    guestEmail?: string;
    orderItems: IOrderItem[];
    shippingAddress: {
        fullName: string;
        phone: string;
        email?: string;
        street: string;
        city: string;
        state: string;
        postalCode: string;
        country: string;
    };
    paymentMethod: string;
    paymentResult?: {
        id: string;
        paymentId?: string;
        status: string;
        update_time: string;
        email_address: string;
    };
    taxPrice: number;
    shippingPrice: number;
    totalPrice: number;
    isPaid: boolean;
    paidAt?: Date;
    confirmationEmailSent?: boolean;
    trackingLink?: string;
    dispatchedAt?: Date;
    isCancelled?: boolean;
    cancelledAt?: Date;
    cancellationStatus: "NONE" | "PENDING" | "APPROVED" | "REJECTED";
    cancelReason?: string;
    cancelRequestedAt?: Date;
    cancelReviewedAt?: Date;
    cancelRejectionReason?: string;
    refundStatus: "NONE" | "PENDING" | "PROCESSED" | "FAILED";
    refundResult?: {
        id?: string;
        status?: string;
        amount?: number;
        speed?: string;
        arn?: string;
        initiatedAt?: Date;
        processedAt?: Date;
        failedReason?: string;
    };
    isDelivered?: boolean;
    status?: string;
    shippingLabelPrintedAt?: Date;
    shippingLabelPrintCount?: number;
    lastLabelPrintRequestId?: string;
    courierName?: string;
    courierTrackingNumber?: string;
    idempotencyKey?: string;
}

const OrderSchema = new Schema<IOrder>({
    orderNumber: {
        type: String,
        unique: true,
        sparse: true,
        index: true
    },
    customerEmail: {
        type: String,
        required: false
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: "User"
    },
    guestId: {
        type: String,
        required: false,
        index: true
    },
    guestEmail: {
        type: String,
        required: false
    },
    orderItems: [OrderItemSchema],
    shippingAddress: {
        fullName: { type: String, required: true },
        phone: { type: String, required: true },
        email: { type: String, required: false },
        street: { type: String, required: true },
        city: { type: String, required: true },
        state: { type: String, required: true },
        postalCode: { type: String, required: true },
        country: { type: String, required: true }
    },
    paymentMethod: { type: String, required: true, default: "Razorpay" },
    paymentResult: {
        id: String,
        paymentId: String,
        status: String,
        update_time: String,
        email_address: String,
    },
    taxPrice: { type: Number, required: true, default: 0.0 },
    shippingPrice: { type: Number, required: true, default: 0.0 },
    totalPrice: { type: Number, required: true, default: 0.0 },
    isPaid: { type: Boolean, required: true, default: false },
    paidAt: { type: Date },
    confirmationEmailSent: { type: Boolean, default: false },
    trackingLink: {
        type: String,
        required: false
    },
    dispatchedAt: { type: Date },
    isCancelled: { type: Boolean, default: false },
    cancelledAt: { type: Date },
    cancellationStatus: {
        type: String,
        enum: ["NONE", "PENDING", "APPROVED", "REJECTED"],
        default: "NONE"
    },
    cancelReason: { type: String },
    cancelRequestedAt: { type: Date },
    cancelReviewedAt: { type: Date },
    cancelRejectionReason: { type: String },
    refundStatus: {
        type: String,
        enum: ["NONE", "PENDING", "PROCESSED", "FAILED"],
        default: "NONE"
    },
    refundResult: {
        id: { type: String, index: true, sparse: true },
        status: { type: String },
        amount: { type: Number },
        speed: { type: String },
        arn: { type: String },
        initiatedAt: { type: Date },
        processedAt: { type: Date },
        failedReason: { type: String }
    },
    isDelivered: { type: Boolean, required: false },
    status: { type: String, required: false },
    shippingLabelPrintedAt: { type: Date, required: false },
    shippingLabelPrintCount: { type: Number, default: 0 },
    lastLabelPrintRequestId: { type: String, required: false },
    courierName: { type: String, required: false },
    courierTrackingNumber: { type: String, required: false },
    idempotencyKey: { type: String, required: false }
}, { timestamps: true });

OrderSchema.index({ createdAt: -1, isPaid: 1 });
OrderSchema.index(
    { idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: "string" } },
    }
);

OrderSchema.pre("save", async function () {
    // Generate sequential orderNumber if this is a new order
    if (!this.orderNumber) {
        const now = new Date();
        const istDate = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
        const yy = String(istDate.getFullYear()).slice(-2);
        const mm = String(istDate.getMonth() + 1).padStart(2, "0");
        const dd = String(istDate.getDate()).padStart(2, "0");
        const prefix = `${yy}${mm}${dd}`;

        const counter = await Counter.findByIdAndUpdate(
            `order_${prefix}`,
            { $inc: { seq: 1 } },
            { returnDocument: "after", upsert: true }
        );
        this.orderNumber = `${prefix}-${String(counter.seq).padStart(4, "0")}`;
    }
});

if (process.env.NODE_ENV !== "production") {
    delete (mongoose.models as Record<string, unknown>).Order;
}

export const Order = mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);

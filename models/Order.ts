import mongoose, { Schema } from "mongoose";
import { OrderItemSchema, IOrderItem } from "./OrderItem";
import { Counter } from "./Counter";

export interface IOrder {
    orderNumber?: string;
    customerEmail?: string;
    userId?: mongoose.Schema.Types.ObjectId;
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
    isDelivered: boolean;
    deliveredAt?: Date;
    status: "Pending" | "Processing" | "Shipped" | "Delivered" | "Cancelled";
    trackingLink?: string;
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
    guestEmail: {
        type: String,
        required: false
    },
    orderItems: [OrderItemSchema],
    shippingAddress: {
        fullName: { type: String, required: true },
        phone: { type: String, required: true },
        street: { type: String, required: true },
        city: { type: String, required: true },
        state: { type: String, required: true },
        postalCode: { type: String, required: true },
        country: { type: String, required: true }
    },
    paymentMethod: { type: String, required: true },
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
    isDelivered: { type: Boolean, required: true, default: false },
    deliveredAt: { type: Date },
    status: {
        type: String,
        enum: ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"],
        default: "Pending"
    },
    trackingLink: {
        type: String,
        required: false
    }
}, { timestamps: true });

OrderSchema.pre("save", async function () {
    // 1. Generate sequential orderNumber if this is a new order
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

    // 2. Status sync for Delivered
    if (this.status === "Delivered") {
        this.isDelivered = true;
        if (!this.deliveredAt) {
            this.deliveredAt = new Date();
        }
        if (!this.isPaid) {
            this.isPaid = true;
            if (!this.paidAt) {
                this.paidAt = new Date();
            }
        }
    } else {
        this.isDelivered = false;
    }
});

OrderSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function () {
    const update = this.getUpdate() as any;
    if (!update) return;

    const status = update.status ?? (update.$set && update.$set.status);
    if (status !== undefined) {
        if (status === "Delivered") {
            if (update.$set) {
                update.$set.isDelivered = true;
                if (!update.$set.deliveredAt) update.$set.deliveredAt = new Date();
                if (update.$set.isPaid === undefined) {
                    update.$set.isPaid = true;
                    if (!update.$set.paidAt) update.$set.paidAt = new Date();
                }
            } else {
                update.isDelivered = true;
                if (!update.deliveredAt) update.deliveredAt = new Date();
                if (update.isPaid === undefined) {
                    update.isPaid = true;
                    if (!update.paidAt) update.paidAt = new Date();
                }
            }
        } else {
            if (update.$set) {
                update.$set.isDelivered = false;
            } else {
                update.isDelivered = false;
            }
        }
    }
});

if (process.env.NODE_ENV !== "production") {
    delete (mongoose.models as any).Order;
}

export const Order = mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);

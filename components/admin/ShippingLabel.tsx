"use client";

import type { AdminOrder } from "@/lib/data/admin-orders";
import { ORAKE_LOGO_PATHS, ORAKE_LOGO_VIEWBOX } from "@/lib/brand-logo";
import {
  DRINK_ORAKE_SENDER,
  getOrderPaymentLabel,
} from "@/lib/order-state";

interface ShippingLabelProps {
  order: AdminOrder;
  id?: string;
}

function formatLabelDate(dateInput?: string): string {
  if (!dateInput) return "N/A";
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export default function ShippingLabel({ order, id }: ShippingLabelProps) {
  const internalOrderId = (order.orderNumber || order._id).trim();
  const paymentBadge = getOrderPaymentLabel(order);
  const recipientName =
    (order.shippingAddress?.fullName || order.customerName || "Valued Customer").trim();
  const street = (order.shippingAddress?.street || "Address not provided").trim();
  const city = (order.shippingAddress?.city || "").trim();
  const state = (order.shippingAddress?.state || "").trim();
  const pin = (order.shippingAddress?.postalCode || "").trim();
  const cityState = [city, state].filter(Boolean).join(", ");
  const cityStatePin =
    cityState && pin
      ? `${cityState} - ${pin}`
      : cityState || (pin ? `PIN - ${pin}` : "City / State / PIN unavailable");
  const phone = (order.shippingAddress?.phone || order.customerPhone || "Not provided").trim();

  const items = (order.orderItems || []).filter((it) => it && it.quantity > 0);
  const totalItems = items.reduce((sum, item) => sum + (item.quantity || 0), 0);

  return (
    <div
      id={id}
      className="shipping-label-sheet mx-auto bg-white text-black border border-gray-300 shadow-sm flex flex-col justify-between box-border"
    >
      <div>
        {/* Header */}
        <header className="flex items-start justify-between border-b-2 border-black pb-2">
          <div>
            <svg
              viewBox={`0 0 ${ORAKE_LOGO_VIEWBOX.width} ${ORAKE_LOGO_VIEWBOX.height}`}
              role="img"
              aria-label={DRINK_ORAKE_SENDER.headerTitle}
              className="h-[24px] w-auto text-black block"
            >
              {ORAKE_LOGO_PATHS.map((d, idx) => (
                <path key={idx} d={d} fill="currentColor" />
              ))}
            </svg>
            <p className="text-[9.5px] text-neutral-700 mt-0.5 leading-none">
              {DRINK_ORAKE_SENDER.website}
            </p>
          </div>
          <span
            className={`px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border border-black ${
              paymentBadge === "PREPAID"
                ? "bg-black text-white"
                : "bg-white text-black"
            }`}
          >
            {paymentBadge}
          </span>
        </header>

        {/* Ship To */}
        <section className="border-b border-black py-2.5">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600">
            SHIP TO
          </p>
          <p className="mt-1 text-[13px] font-bold uppercase text-black leading-tight break-words">
            {recipientName}
          </p>
          <p className="text-[11px] text-black leading-snug mt-0.5 break-words">
            {street}
          </p>
          <p className="text-[11px] font-semibold text-black leading-snug break-words">
            {cityStatePin}
          </p>
          <p className="text-[11px] text-black mt-0.5">
            Phone: <span className="font-semibold">{phone}</span>
          </p>
        </section>

        {/* Order ID & Date */}
        <section className="grid grid-cols-2 gap-3 border-b border-black py-2">
          <div className="min-w-0">
            <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600">
              ORDER ID
            </p>
            <p className="text-[12px] font-bold font-mono text-black truncate">
              {internalOrderId}
            </p>
          </div>
          <div>
            <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600">
              ORDER DATE
            </p>
            <p className="text-[12px] font-bold text-black">
              {formatLabelDate(order.createdAt)}
            </p>
          </div>
        </section>

        {/* Order Items */}
        <section className="border-b border-black py-2">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
            ORDER ITEMS
          </p>
          <div className="flex justify-between text-[10px] font-bold border-b border-neutral-400 pb-0.5 mb-1">
            <span>Product</span>
            <span>Qty</span>
          </div>
          <div className="space-y-0.5">
            {items.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex justify-between gap-2 text-[10.5px] leading-tight"
              >
                <span className="break-words min-w-0">{item.name}</span>
                <span className="font-bold shrink-0">{item.quantity}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between items-center mt-1.5 pt-1 border-t border-neutral-300 text-[10.5px] font-bold">
            <span>TOTAL ITEMS</span>
            <span>{totalItems}</span>
          </div>
        </section>
      </div>

      <div>
        {/* Ship From */}
        <section className="border-b border-neutral-400 py-2 text-[10.5px] leading-snug">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 mb-0.5">
            SHIP FROM
          </p>
          <p className="font-bold text-[11px]">{DRINK_ORAKE_SENDER.brand}</p>
          {DRINK_ORAKE_SENDER.addressLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>

        {/* Manual Courier Info (Separate from internal barcode) */}
        <section className="border-b border-black py-1.5 text-[10px] leading-snug">
          <p className="font-bold">
            Courier: {order.courierName?.trim() || "Manual Dispatch"}
          </p>
          {order.courierTrackingNumber?.trim() && (
            <p className="font-mono break-all">
              Tracking #: {order.courierTrackingNumber.trim()}
            </p>
          )}
        </section>

        {/* Order Barcode */}
        <section className="pt-2 text-center">
          <p className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 mb-1">
            ORDER BARCODE
          </p>
          <div className="flex justify-center bg-white py-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/orders/${encodeURIComponent(internalOrderId)}/barcode`}
              alt={`Code 128 barcode for ${internalOrderId}`}
              className="h-12 w-auto max-w-full object-contain"
            />
          </div>
          <p className="mt-1 text-[11px] font-bold font-mono tracking-wider text-black">
            {internalOrderId}
          </p>
        </section>

        {/* Footer */}
        <footer className="mt-1.5 pt-1 border-t border-neutral-300 text-center text-[8.5px] uppercase tracking-wider text-neutral-700">
          {DRINK_ORAKE_SENDER.thankYouText}
        </footer>
      </div>
    </div>
  );
}

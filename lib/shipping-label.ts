import "server-only";
import bwipjs from "bwip-js/node";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { ORAKE_LOGO_PATHS, ORAKE_LOGO_VIEWBOX } from "@/lib/brand-logo";
import {
  DRINK_ORAKE_SENDER,
  getOrderPaymentLabel,
  type OrderFulfillmentFields,
} from "@/lib/order-state";

export const LABEL_WIDTH_PT = 288; // 4 inches * 72 pt/in
export const LABEL_HEIGHT_PT = 432; // 6 inches * 72 pt/in

const MARGIN_X = 14;
const CONTENT_WIDTH = LABEL_WIDTH_PT - MARGIN_X * 2;
const BLACK = rgb(0, 0, 0);
const MUTED = rgb(0.25, 0.25, 0.25);
const WHITE = rgb(1, 1, 1);

export interface ShippingLabelOrderSource extends OrderFulfillmentFields {
  _id: string;
  orderNumber?: string;
  customerName?: string;
  shippingAddress?: {
    fullName?: string;
    phone?: string;
    street?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  customerPhone?: string;
  orderItems?: {
    name?: string;
    quantity?: number;
    price?: number;
  }[];
  totalPrice?: number;
}

export interface FormattedShippingLabel {
  mongoId: string;
  internalOrderId: string;
  orderDateFormatted: string;
  paymentBadge: "PREPAID" | "COD";
  recipientName: string;
  streetAddress: string;
  cityStatePin: string;
  phone: string;
  items: { name: string; quantity: number }[];
  totalItems: number;
  courierName: string;
  courierTrackingNumber: string;
}

export function formatShippingLabelDate(dateInput?: string | Date | null): string {
  const date = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(date.getTime())) return "N/A";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatShippingLabelOrder(
  order: ShippingLabelOrderSource
): FormattedShippingLabel {
  const internalOrderId = (order.orderNumber || order._id || "").trim() || String(order._id);
  const recipientName = (
    order.shippingAddress?.fullName ||
    order.customerName ||
    "Valued Customer"
  ).trim();
  const streetAddress = (order.shippingAddress?.street || "Address not provided").trim();

  const city = (order.shippingAddress?.city || "").trim();
  const state = (order.shippingAddress?.state || "").trim();
  const postalCode = (order.shippingAddress?.postalCode || "").trim();

  const cityState = [city, state].filter(Boolean).join(", ");
  const cityStatePin =
    cityState && postalCode
      ? `${cityState} - ${postalCode}`
      : cityState || (postalCode ? `PIN - ${postalCode}` : "City / State / PIN unavailable");

  const rawPhone = (order.shippingAddress?.phone || order.customerPhone || "").trim();
  const phone = rawPhone || "Not provided";

  const items = (order.orderItems || [])
    .filter((item) => item && (item.quantity ?? 0) > 0)
    .map((item) => ({
      name: (item.name || "ORAKE Item").trim(),
      quantity: Math.max(1, Number(item.quantity || 1)),
    }));

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    mongoId: String(order._id),
    internalOrderId,
    orderDateFormatted: formatShippingLabelDate(order.createdAt),
    paymentBadge: getOrderPaymentLabel(order),
    recipientName,
    streetAddress,
    cityStatePin,
    phone,
    items,
    totalItems,
    courierName: (order.courierName || "").trim(),
    courierTrackingNumber: (order.courierTrackingNumber || "").trim(),
  };
}

/**
 * Normalize text so pdf-lib's WinAnsi Helvetica fonts never throw on unsupported Unicode symbols.
 */
function toPdfSafeText(input: string): string {
  const normalized = (input || "")
    .replace(/\u20B9/g, "Rs.")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\r\n\t]+/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");

  let safe = "";
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code >= 0x20 && code <= 0x7e) {
      safe += normalized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      safe += normalized[i];
    }
  }
  return safe.trim();
}

function wrapTextToWidth(
  rawText: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = toPdfSafeText(rawText);
  if (!clean) return [];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  const pushWrappedToken = (token: string) => {
    let chunk = "";
    for (const ch of token) {
      const next = chunk + ch;
      if (font.widthOfTextAtSize(next, fontSize) <= maxWidth || !chunk) {
        chunk = next;
      } else {
        lines.push(chunk);
        chunk = ch;
      }
    }
    current = chunk;
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
      if (current) lines.push(current);
      current = "";
      pushWrappedToken(word);
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }

  if (current) lines.push(current);
  return lines;
}

export async function generateCode128BarcodePng(
  internalOrderId: string
): Promise<Uint8Array> {
  const text = toPdfSafeText(internalOrderId).replace(/\s+/g, "");
  if (!text) {
    throw new Error("Cannot generate barcode for empty order ID");
  }

  const buffer = await bwipjs.toBuffer({
    bcid: "code128",
    text,
    scale: 4,
    height: 14,
    includetext: false,
    paddingwidth: 8,
    paddingheight: 4,
    backgroundcolor: "ffffff",
    barcolor: "000000",
  });

  return new Uint8Array(buffer);
}

export async function generateShippingLabelsPdf(
  orderSources: ShippingLabelOrderSource[]
): Promise<Uint8Array> {
  if (orderSources.length === 0) {
    throw new Error("At least one eligible order is required to build a shipping label PDF.");
  }

  const formattedOrders = orderSources.map(formatShippingLabelOrder);
  const pdfTitle =
    formattedOrders.length === 1
      ? formattedOrders[0].internalOrderId
      : `ORAKE-Labels-${formattedOrders.length}-${new Date().toISOString().slice(0, 10)}`;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(pdfTitle);
  pdfDoc.setCreator("ORAKE Admin Panel");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Generate Code 128 PNGs concurrently before rendering pages
  const barcodeImages = await Promise.all(
    formattedOrders.map(async (label) => {
      const pngBytes = await generateCode128BarcodePng(label.internalOrderId);
      return pdfDoc.embedPng(pngBytes);
    })
  );

  for (let i = 0; i < formattedOrders.length; i += 1) {
    const label = formattedOrders[i];
    const barcodeImage = barcodeImages[i];
    const page = pdfDoc.addPage([LABEL_WIDTH_PT, LABEL_HEIGHT_PT]);

    // Pure white thermal label surface
    page.drawRectangle({
      x: 0,
      y: 0,
      width: LABEL_WIDTH_PT,
      height: LABEL_HEIGHT_PT,
      color: WHITE,
    });

    // Reserve fixed bottom band for ORDER BARCODE + FOOTER + SHIP FROM + COURIER
    const FOOTER_Y = 12;
    const BARCODE_DIVIDER_Y = 88;
    const BARCODE_HEADER_Y = 77;
    const BARCODE_IMG_HEIGHT = 38;
    const BARCODE_IMG_Y = 36;
    const BARCODE_TEXT_Y = 25;

    const courierHasTracking = Boolean(label.courierTrackingNumber);
    const COURIER_BLOCK_HEIGHT = courierHasTracking || label.courierName ? 28 : 18;
    const COURIER_TOP_Y = BARCODE_DIVIDER_Y + COURIER_BLOCK_HEIGHT;

    const SHIP_FROM_HEIGHT = 54;
    const SHIP_FROM_TOP_Y = COURIER_TOP_Y + SHIP_FROM_HEIGHT;

    const drawDivider = (yPos: number, thickness = 0.75) => {
      page.drawLine({
        start: { x: MARGIN_X, y: yPos },
        end: { x: LABEL_WIDTH_PT - MARGIN_X, y: yPos },
        thickness,
        color: BLACK,
      });
    };

    let y = LABEL_HEIGHT_PT - 11;

    // ─── HEADER ───────────────────────────────────────────────────────────────
    const logoHeight = 22;
    const logoScale = logoHeight / ORAKE_LOGO_VIEWBOX.height;
    const logoTopY = y;
    for (const logoPath of ORAKE_LOGO_PATHS) {
      page.drawSvgPath(logoPath, {
        x: MARGIN_X,
        y: logoTopY,
        scale: logoScale,
        color: BLACK,
      });
    }
    page.drawText(DRINK_ORAKE_SENDER.website, {
      x: MARGIN_X,
      y: logoTopY - logoHeight - 6,
      size: 7.5,
      font: fontRegular,
      color: MUTED,
    });

    const badgeText = label.paymentBadge;
    const badgeWidth = fontBold.widthOfTextAtSize(badgeText, 8) + 14;
    const badgeHeight = 16;
    const badgeX = LABEL_WIDTH_PT - MARGIN_X - badgeWidth;
    const badgeY = y - 18;

    page.drawRectangle({
      x: badgeX,
      y: badgeY,
      width: badgeWidth,
      height: badgeHeight,
      color: label.paymentBadge === "PREPAID" ? BLACK : WHITE,
      borderColor: BLACK,
      borderWidth: 1.25,
    });
    page.drawText(badgeText, {
      x: badgeX + 7,
      y: badgeY + 4.5,
      size: 8,
      font: fontBold,
      color: label.paymentBadge === "PREPAID" ? WHITE : BLACK,
    });

    y -= 34;
    drawDivider(y, 1.4);
    y -= 11;

    // ─── SHIP TO ──────────────────────────────────────────────────────────────
    page.drawText("SHIP TO", {
      x: MARGIN_X,
      y,
      size: 7,
      font: fontBold,
      color: MUTED,
    });
    y -= 11;

    const nameLines = wrapTextToWidth(label.recipientName.toUpperCase(), fontBold, 9.5, CONTENT_WIDTH).slice(0, 2);
    for (const line of nameLines) {
      page.drawText(line, { x: MARGIN_X, y, size: 9.5, font: fontBold, color: BLACK });
      y -= 11;
    }

    const streetLines = wrapTextToWidth(label.streetAddress, fontRegular, 8, CONTENT_WIDTH).slice(0, 3);
    for (const line of streetLines) {
      page.drawText(line, { x: MARGIN_X, y, size: 8, font: fontRegular, color: BLACK });
      y -= 9.5;
    }

    const cityLines = wrapTextToWidth(label.cityStatePin, fontBold, 8, CONTENT_WIDTH).slice(0, 2);
    for (const line of cityLines) {
      page.drawText(line, { x: MARGIN_X, y, size: 8, font: fontBold, color: BLACK });
      y -= 9.5;
    }

    const phoneLines = wrapTextToWidth(`Phone: ${label.phone}`, fontRegular, 8, CONTENT_WIDTH).slice(0, 1);
    for (const line of phoneLines) {
      page.drawText(line, { x: MARGIN_X, y, size: 8, font: fontRegular, color: BLACK });
      y -= 8;
    }

    drawDivider(y);
    y -= 10;

    // ─── ORDER ID & DATE ──────────────────────────────────────────────────────
    page.drawText("ORDER ID", {
      x: MARGIN_X,
      y,
      size: 6.5,
      font: fontBold,
      color: MUTED,
    });
    page.drawText("ORDER DATE", {
      x: LABEL_WIDTH_PT / 2 + 12,
      y,
      size: 6.5,
      font: fontBold,
      color: MUTED,
    });
    y -= 10;

    page.drawText(toPdfSafeText(label.internalOrderId).slice(0, 26), {
      x: MARGIN_X,
      y,
      size: 9.5,
      font: fontBold,
      color: BLACK,
    });
    page.drawText(toPdfSafeText(label.orderDateFormatted), {
      x: LABEL_WIDTH_PT / 2 + 12,
      y,
      size: 9,
      font: fontBold,
      color: BLACK,
    });
    y -= 7;
    drawDivider(y);
    y -= 10;

    // ─── ORDER ITEMS (Dynamic height budget above SHIP FROM) ──────────────────
    page.drawText("ORDER ITEMS", {
      x: MARGIN_X,
      y,
      size: 7,
      font: fontBold,
      color: MUTED,
    });
    y -= 10;

    page.drawText("Product", { x: MARGIN_X, y, size: 7.5, font: fontBold, color: BLACK });
    const qtyHeaderWidth = fontBold.widthOfTextAtSize("Qty", 7.5);
    page.drawText("Qty", {
      x: LABEL_WIDTH_PT - MARGIN_X - qtyHeaderWidth,
      y,
      size: 7.5,
      font: fontBold,
      color: BLACK,
    });
    y -= 4;
    drawDivider(y, 0.5);
    y -= 9.5;

    const MIN_ITEMS_FLOOR_Y = SHIP_FROM_TOP_Y + 20;
    const itemNameMaxWidth = CONTENT_WIDTH - 34;
    let renderedCount = 0;

    for (const item of label.items) {
      const wrappedItemName = wrapTextToWidth(item.name, fontRegular, 7.8, itemNameMaxWidth).slice(0, 2);
      const rowHeight = Math.max(1, wrappedItemName.length) * 9.5 + 2;
      const isLast = renderedCount === label.items.length - 1;
      const reserveForOverflowNotice = isLast ? 0 : 11;

      if (y - rowHeight - reserveForOverflowNotice < MIN_ITEMS_FLOOR_Y) {
        const remaining = label.items.length - renderedCount;
        page.drawText(`+ ${remaining} more item${remaining > 1 ? "s" : ""} (see packing list)`, {
          x: MARGIN_X,
          y,
          size: 7.5,
          font: fontBold,
          color: MUTED,
        });
        y -= 10;
        break;
      }

      wrappedItemName.forEach((line, lineIdx) => {
        page.drawText(line, {
          x: MARGIN_X,
          y: y - lineIdx * 9.5,
          size: 7.8,
          font: fontRegular,
          color: BLACK,
        });
      });

      const qtyText = String(item.quantity);
      const qtyWidth = fontBold.widthOfTextAtSize(qtyText, 8);
      page.drawText(qtyText, {
        x: LABEL_WIDTH_PT - MARGIN_X - qtyWidth,
        y,
        size: 8,
        font: fontBold,
        color: BLACK,
      });

      y -= rowHeight;
      renderedCount += 1;
    }

    const totalY = Math.max(SHIP_FROM_TOP_Y + 7, y - 2);
    page.drawText("TOTAL ITEMS:", {
      x: MARGIN_X,
      y: totalY,
      size: 7.5,
      font: fontBold,
      color: BLACK,
    });
    const totalCountText = String(label.totalItems);
    const totalCountWidth = fontBold.widthOfTextAtSize(totalCountText, 8.5);
    page.drawText(totalCountText, {
      x: LABEL_WIDTH_PT - MARGIN_X - totalCountWidth,
      y: totalY,
      size: 8.5,
      font: fontBold,
      color: BLACK,
    });

    // ─── SHIP FROM (Fixed anchor above Courier & Barcode) ─────────────────────
    drawDivider(SHIP_FROM_TOP_Y);
    let sfY = SHIP_FROM_TOP_Y - 10;
    page.drawText("SHIP FROM", { x: MARGIN_X, y: sfY, size: 7, font: fontBold, color: MUTED });
    sfY -= 9.5;
    page.drawText(DRINK_ORAKE_SENDER.brand, { x: MARGIN_X, y: sfY, size: 8, font: fontBold, color: BLACK });
    sfY -= 9;
    for (const addrLine of DRINK_ORAKE_SENDER.addressLines) {
      page.drawText(toPdfSafeText(addrLine), {
        x: MARGIN_X,
        y: sfY,
        size: 7.5,
        font: fontRegular,
        color: BLACK,
      });
      sfY -= 8.5;
    }

    // ─── COURIER DETAILS (Separate from internal ORAKE barcode) ───────────────
    drawDivider(COURIER_TOP_Y, 0.5);
    let cY = COURIER_TOP_Y - 10;
    const courierLabel = label.courierName
      ? `Courier: ${toPdfSafeText(label.courierName)}`
      : "Courier: Manual Dispatch";
    page.drawText(courierLabel.slice(0, 48), {
      x: MARGIN_X,
      y: cY,
      size: 7.5,
      font: fontBold,
      color: BLACK,
    });
    if (courierHasTracking) {
      cY -= 9.5;
      const trackLine = wrapTextToWidth(
        `Tracking #: ${label.courierTrackingNumber}`,
        fontRegular,
        7.5,
        CONTENT_WIDTH
      )[0];
      if (trackLine) {
        page.drawText(trackLine, {
          x: MARGIN_X,
          y: cY,
          size: 7.5,
          font: fontRegular,
          color: BLACK,
        });
      }
    }

    // ─── ORDER BARCODE (Code 128 internal ORAKE order ID) ──────────────────────
    drawDivider(BARCODE_DIVIDER_Y, 1.1);
    const hdrText = "ORDER BARCODE";
    const hdrW = fontBold.widthOfTextAtSize(hdrText, 7);
    page.drawText(hdrText, {
      x: (LABEL_WIDTH_PT - hdrW) / 2,
      y: BARCODE_HEADER_Y,
      size: 7,
      font: fontBold,
      color: MUTED,
    });

    const maxBarcodeW = CONTENT_WIDTH - 20;
    const aspectScale = Math.min(
      maxBarcodeW / barcodeImage.width,
      BARCODE_IMG_HEIGHT / barcodeImage.height
    );
    const drawW = barcodeImage.width * aspectScale;
    const drawH = barcodeImage.height * aspectScale;
    const drawX = (LABEL_WIDTH_PT - drawW) / 2;
    const drawY = BARCODE_IMG_Y + (BARCODE_IMG_HEIGHT - drawH) / 2;

    page.drawImage(barcodeImage, {
      x: drawX,
      y: drawY,
      width: drawW,
      height: drawH,
    });

    const codeLabel = toPdfSafeText(label.internalOrderId);
    const codeLabelW = fontBold.widthOfTextAtSize(codeLabel, 9);
    page.drawText(codeLabel, {
      x: (LABEL_WIDTH_PT - codeLabelW) / 2,
      y: BARCODE_TEXT_Y,
      size: 9,
      font: fontBold,
      color: BLACK,
    });

    const thankW = fontRegular.widthOfTextAtSize(DRINK_ORAKE_SENDER.thankYouText, 6.2);
    page.drawText(DRINK_ORAKE_SENDER.thankYouText, {
      x: (LABEL_WIDTH_PT - thankW) / 2,
      y: FOOTER_Y,
      size: 6.2,
      font: fontRegular,
      color: MUTED,
    });
  }

  return pdfDoc.save();
}

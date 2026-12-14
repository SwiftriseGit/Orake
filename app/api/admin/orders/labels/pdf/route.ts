import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getAdminSession } from "@/lib/session";
import {
  getAdminOrderByIdentifier,
  getAdminOrdersByIds,
  getFilteredAdminOrdersForLabels,
  getTodayEligibleOrders,
  type AdminOrder,
} from "@/lib/data/admin-orders";
import {
  getShippingLabelIneligibleReason,
  hasPrintedShippingLabel,
  normalizeFulfillmentFilter,
  normalizeOrderDateRange,
} from "@/lib/order-state";
import { generateShippingLabelsPdf } from "@/lib/shipping-label";

type PdfRequestBody =
  | { mode: "single"; orderId: string; allowReprint?: boolean }
  | { mode: "today_pending" }
  | { mode: "selected"; orderIds: string[] }
  | {
      mode: "filtered";
      filters: {
        search?: string;
        fulfillment?: string;
        dateFrom?: string;
        dateTo?: string;
      };
    };

const MAX_BULK_SELECTED = 100;

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = (await req.json()) as Partial<PdfRequestBody> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const mode = body.mode;

    if (
      mode !== "single" &&
      mode !== "today_pending" &&
      mode !== "selected" &&
      mode !== "filtered"
    ) {
      return NextResponse.json(
        { error: "Invalid print mode specified." },
        { status: 400 }
      );
    }

    let eligibleOrders: AdminOrder[] = [];
    const excludedOrders: { id: string; orderNumber: string; reason: string }[] = [];

    if (mode === "single") {
      const targetId =
        "orderId" in body && typeof body.orderId === "string" ? body.orderId.trim() : "";
      const forbidReprint = "allowReprint" in body && body.allowReprint === false;
      if (!targetId) {
        return NextResponse.json({ error: "Order ID is required." }, { status: 400 });
      }

      const freshOrder = await getAdminOrderByIdentifier(targetId);
      if (!freshOrder) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }

      const reason = getShippingLabelIneligibleReason(freshOrder);
      if (reason) {
        return NextResponse.json({ error: reason }, { status: 400 });
      }

      if (forbidReprint && hasPrintedShippingLabel(freshOrder)) {
        return NextResponse.json(
          { error: "Shipping label is already printed for this order." },
          { status: 409 }
        );
      }

      eligibleOrders = [freshOrder];
    } else if (mode === "today_pending") {
      eligibleOrders = await getTodayEligibleOrders({ onlyUnprinted: true });
      if (eligibleOrders.length === 0) {
        return NextResponse.json(
          { error: "No pending unprinted eligible orders left for today." },
          { status: 409 }
        );
      }
    } else if (mode === "selected") {
      const rawIds =
        "orderIds" in body && Array.isArray(body.orderIds)
          ? body.orderIds.filter((id): id is string => typeof id === "string")
          : [];
      const cleanIds = Array.from(
        new Set(rawIds.map((id) => id.trim()).filter((id) => ObjectId.isValid(id)))
      );

      if (cleanIds.length === 0) {
        return NextResponse.json(
          { error: "Select at least one valid order to print." },
          { status: 400 }
        );
      }
      if (cleanIds.length > MAX_BULK_SELECTED) {
        return NextResponse.json(
          { error: `Maximum ${MAX_BULK_SELECTED} labels can be generated per PDF batch.` },
          { status: 400 }
        );
      }

      const fetched = await getAdminOrdersByIds(cleanIds);
      const fetchedById = new Map(fetched.map((o) => [o._id, o]));

      for (const id of cleanIds) {
        const order = fetchedById.get(id);
        if (!order) {
          excludedOrders.push({
            id,
            orderNumber: id,
            reason: "Order not found.",
          });
          continue;
        }
        const reason = getShippingLabelIneligibleReason(order);
        if (reason) {
          excludedOrders.push({
            id: order._id,
            orderNumber: order.orderNumber || order._id,
            reason,
          });
          continue;
        }
        eligibleOrders.push(order);
      }

      if (eligibleOrders.length === 0) {
        return NextResponse.json(
          {
            error:
              excludedOrders[0]?.reason ||
              "None of the selected orders are eligible for shipping label printing.",
            excluded: excludedOrders,
          },
          { status: 400 }
        );
      }
    } else if (mode === "filtered") {
      const rawFilters =
        "filters" in body && body.filters && typeof body.filters === "object"
          ? body.filters
          : null;
      const search = typeof rawFilters?.search === "string" ? rawFilters.search.trim() : "";
      const fulfillment = normalizeFulfillmentFilter(
        typeof rawFilters?.fulfillment === "string" ? rawFilters.fulfillment : "all"
      );
      const { dateFrom, dateTo } = normalizeOrderDateRange(
        typeof rawFilters?.dateFrom === "string" ? rawFilters.dateFrom : "",
        typeof rawFilters?.dateTo === "string" ? rawFilters.dateTo : ""
      );

      if (!search && fulfillment === "all" && !dateFrom && !dateTo) {
        return NextResponse.json(
          { error: "Apply a date, search, or status filter before printing filtered orders." },
          { status: 400 }
        );
      }

      const { orders: matchingOrders, truncated } =
        await getFilteredAdminOrdersForLabels(
          { search, fulfillment, dateFrom, dateTo },
          MAX_BULK_SELECTED
        );

      if (truncated) {
        return NextResponse.json(
          {
            error: `More than ${MAX_BULK_SELECTED} orders match this filter. Narrow the date range and print in smaller batches.`,
          },
          { status: 400 }
        );
      }

      if (matchingOrders.length === 0) {
        return NextResponse.json(
          { error: "No orders matched the active filter." },
          { status: 404 }
        );
      }

      for (const order of matchingOrders) {
        const reason = getShippingLabelIneligibleReason(order);
        if (reason) {
          excludedOrders.push({
            id: order._id,
            orderNumber: order.orderNumber || order._id,
            reason,
          });
          continue;
        }
        eligibleOrders.push(order);
      }

      if (eligibleOrders.length === 0) {
        return NextResponse.json(
          {
            error:
              excludedOrders[0]?.reason ||
              "No eligible orders found for the active filter.",
            excluded: excludedOrders,
          },
          { status: 400 }
        );
      }
    }

    const pdfBytes = await generateShippingLabelsPdf(eligibleOrders);
    const includedIds = eligibleOrders.map((o) => o._id);
    const includedNumbers = eligibleOrders.map((o) => o.orderNumber || o._id);
    const filename =
      eligibleOrders.length === 1
        ? `orake-label-${includedNumbers[0].replace(/[^A-Za-z0-9_-]/g, "")}.pdf`
        : `orake-labels-batch-${new Date().toISOString().slice(0, 10)}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Included-Order-Ids": JSON.stringify(includedIds),
        "X-Included-Order-Numbers": JSON.stringify(includedNumbers),
        "X-Excluded-Count": String(excludedOrders.length),
        "X-Excluded-Order-Numbers": JSON.stringify(
          excludedOrders.map((item) => item.orderNumber)
        ),
      },
    });
  } catch (error) {
    console.error("Failed to generate shipping labels PDF:", error);
    return NextResponse.json(
      { error: "Failed to generate shipping label PDF" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminOrderByIdentifier } from "@/lib/data/admin-orders";
import { getShippingLabelIneligibleReason } from "@/lib/order-state";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { id } = await params;
    const order = await getAdminOrderByIdentifier(decodeURIComponent(id || ""));
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const ineligibleReason = getShippingLabelIneligibleReason(order);

    return NextResponse.json(
      {
        order,
        labelEligibility: {
          eligible: ineligibleReason === null,
          reason: ineligibleReason,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Failed to fetch admin order detail:", error);
    return NextResponse.json(
      { error: "Failed to fetch order details" },
      { status: 500 }
    );
  }
}

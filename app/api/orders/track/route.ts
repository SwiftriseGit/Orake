import { NextRequest, NextResponse } from "next/server";
import {
  serializeTrackedOrder,
  verifyOrderOwnershipByContactOrToken,
} from "@/lib/order-cancellation";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const orderNumber = (searchParams.get("order") || "").trim().replace(/^#/, "");
  const token = (searchParams.get("token") || "").trim();

  if (!orderNumber || !token) {
    return NextResponse.json(
      { error: "Please verify your order with an OTP to view details." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const check = await verifyOrderOwnershipByContactOrToken({ orderNumber, token });
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error },
        { status: check.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { order: serializeTrackedOrder(check.order) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Track order API error:", error);
    return NextResponse.json(
      { error: "Unable to look up order right now. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

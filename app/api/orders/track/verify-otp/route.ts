import { NextRequest, NextResponse } from "next/server";
import { verifyGuestOrderOtp } from "@/lib/order-cancellation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await verifyGuestOrderOtp({
      orderNumber: String(body.order || ""),
      contact: typeof body.contact === "string" ? body.contact : undefined,
      token: typeof body.token === "string" ? body.token : undefined,
      otp: String(body.otp || ""),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { order: result.order, cancelToken: result.cancelToken },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Track order verify OTP error:", error);
    return NextResponse.json(
      { error: "Unable to verify code right now. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

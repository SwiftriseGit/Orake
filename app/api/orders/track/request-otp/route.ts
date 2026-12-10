import { NextRequest, NextResponse } from "next/server";
import { issueGuestOrderOtp } from "@/lib/order-cancellation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await issueGuestOrderOtp({
      orderNumber: String(body.order || ""),
      contact: typeof body.contact === "string" ? body.contact : undefined,
      token: typeof body.token === "string" ? body.token : undefined,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: true, maskedEmail: result.maskedEmail },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Track order request OTP error:", error);
    return NextResponse.json(
      { error: "Unable to send verification code right now. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

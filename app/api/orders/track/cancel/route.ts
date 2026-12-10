import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { cancelGuestOrderWithToken } from "@/lib/order-cancellation";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await cancelGuestOrderWithToken({
      orderNumber: String(body.order || ""),
      cancelToken: String(body.cancelToken || ""),
      reason: typeof body.reason === "string" ? body.reason : undefined,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    revalidateTag("orders", "max");
    revalidateTag("admin-orders", "max");
    revalidateTag("admin-cancellations", "max");
    revalidateTag("admin-stats", "max");
    revalidatePath("/account");

    return NextResponse.json(
      { order: result.order },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Track order cancel error:", error);
    return NextResponse.json(
      { error: "Unable to submit cancellation request right now. Please try again." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { getAdminOrderByIdentifier } from "@/lib/data/admin-orders";
import { generateCode128BarcodePng } from "@/lib/shipping-label";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const { orderId } = await params;
    const cleanId = decodeURIComponent(orderId || "").trim();

    if (!/^[A-Za-z0-9_-]{3,64}$/.test(cleanId)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }

    const order = await getAdminOrderByIdentifier(cleanId);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const barcodeContent = (order.orderNumber || order._id || "").trim();
    const pngBytes = await generateCode128BarcodePng(barcodeContent);

    return new NextResponse(Buffer.from(pngBytes), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Barcode generation error:", error);
    return NextResponse.json(
      { error: "Could not generate barcode" },
      { status: 500 }
    );
  }
}

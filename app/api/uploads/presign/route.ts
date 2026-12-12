import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { MediaService } from "@/lib/media-service";

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const result = await MediaService.createUpload({
      userId: session.user.id,
      fileName: String(body.fileName || ""),
      contentType: String(body.contentType || ""),
      size: Number(body.size || 0),
      folder: body.folder === "blogs" ? "blogs" : "products",
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      uploadId: result.uploadId,
      uploadUrl: result.uploadUrl,
      key: result.key,
      url: result.url,
    });
  } catch (error) {
    console.error("Failed to generate R2 presigned URL:", error);
    return NextResponse.json(
      { error: "Failed to generate upload URL" },
      { status: 500 }
    );
  }
}

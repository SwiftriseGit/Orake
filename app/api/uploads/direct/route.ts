import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { MediaService } from "@/lib/media-service";

export async function POST(req: NextRequest) {
  const session = await getAdminSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folder = formData.get("folder") === "blogs" ? "blogs" : "products";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 });
    }

    const result = await MediaService.createDirectUpload({
      userId: session.user.id,
      file,
      folder,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({
      uploadId: result.uploadId,
      key: result.key,
      url: result.url,
    });
  } catch (error) {
    console.error("Failed direct R2 upload:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}

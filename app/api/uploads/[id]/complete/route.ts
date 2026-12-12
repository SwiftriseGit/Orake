import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { MediaService } from "@/lib/media-service";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const result = await MediaService.completeUpload({
    uploadId: id,
    userId: session.user.id,
  });

  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({
    uploadId: result.uploadId,
    key: result.key,
    url: result.url,
  });
}

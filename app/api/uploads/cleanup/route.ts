import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/session";
import { MediaService } from "@/lib/media-service";

export async function POST() {
  const session = await getAdminSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  try {
    const summary = await MediaService.cleanupExpiredUploads();
    return NextResponse.json({ success: true, ...summary });
  } catch (error) {
    console.error("Failed R2 orphan cleanup:", error);
    return NextResponse.json(
      { error: "Cleanup failed" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { Readable } from "stream";
import { r2Client, R2_BUCKET, R2_PREFIX } from "@/lib/r2";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  try {
    const { key } = await params;
    if (!key || key.length === 0) {
      return NextResponse.json({ error: "Missing file key" }, { status: 400 });
    }

    const objectKey = key.map((segment) => decodeURIComponent(segment)).join("/");
    if (!objectKey.startsWith(`${R2_PREFIX}/`) || objectKey.includes("..")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const response = await r2Client.send(
      new GetObjectCommand({
        Bucket: R2_BUCKET,
        Key: objectKey,
      })
    );

    if (!response.Body) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    let webStream: ReadableStream;
    const body = response.Body as { transformToWebStream?: () => ReadableStream } & Readable;
    if (typeof body.transformToWebStream === "function") {
      webStream = body.transformToWebStream();
    } else {
      webStream = new ReadableStream({
        start(controller) {
          body.on("data", (chunk) => controller.enqueue(chunk));
          body.on("end", () => controller.close());
          body.on("error", (err) => controller.error(err));
        },
      });
    }

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": response.ContentType || "application/octet-stream",
        ...(response.ContentLength !== undefined
          ? { "Content-Length": response.ContentLength.toString() }
          : {}),
        "Cache-Control": "public, max-age=31536000, immutable",
        ...(response.ETag ? { ETag: response.ETag } : {}),
      },
    });
  } catch (error: unknown) {
    const errObj = error as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (errObj?.name === "NoSuchKey" || errObj?.$metadata?.httpStatusCode === 404) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    console.error("Error streaming from Cloudflare R2:", error);
    return NextResponse.json(
      { error: "Failed to retrieve file from storage" },
      { status: 500 }
    );
  }
}

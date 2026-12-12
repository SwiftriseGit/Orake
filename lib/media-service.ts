import "server-only";
import crypto from "crypto";
import mongoose from "mongoose";
import {
  PutObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { connectDB } from "@/lib/db";
import {
  r2Client,
  R2_BUCKET,
  R2_PREFIX,
  getR2PublicUrl,
  extractR2Key,
  isR2KeyOrUrl,
} from "@/lib/r2";
import {
  MediaUpload,
  type IMediaUpload,
  type MediaFolder,
  type MediaResourceType,
} from "@/models/MediaUpload";
import { Product } from "@/models/Product";
import { Blog } from "@/models/Blog";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const TEMP_UPLOAD_TTL_MS = 2 * 60 * 60 * 1000;

type MediaUploadLean = IMediaUpload & { _id: unknown };

function safeImageExtension(fileName: string, contentType: string): string {
  const fromName = /\.(png|jpe?g|webp|gif|svg|avif)$/i.exec(fileName.trim());
  if (fromName) return `.${fromName[1].toLowerCase().replace("jpeg", "jpg")}`;

  const mimeMap: Record<string, string> = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "image/avif": ".avif",
  };
  return mimeMap[contentType.toLowerCase()] || ".png";
}

function normalizeFolder(folder?: string): MediaFolder {
  return folder === "blogs" ? "blogs" : "products";
}

async function headR2Object(key: string) {
  return await r2Client.send(
    new HeadObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    })
  );
}

async function deleteFromR2(key: string) {
  await r2Client.send(
    new DeleteObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
    })
  );
}

export async function isMediaKeyReferenced(key: string): Promise<boolean> {
  const url = getR2PublicUrl(key);
  const apiUrl = `/api/r2/${key}`;
  const candidates = Array.from(new Set([key, url, apiUrl]));

  const [inProduct, inBlog] = await Promise.all([
    Product.exists({
      $or: [
        { "image.publicId": { $in: candidates } },
        { "image.url": { $in: candidates } },
        { "subImages.publicId": { $in: candidates } },
        { "subImages.url": { $in: candidates } },
      ],
    }),
    Blog.exists({
      $or: [
        { "image.publicId": { $in: candidates } },
        { "image.url": { $in: candidates } },
      ],
    }),
  ]);

  return Boolean(inProduct || inBlog);
}

export const MediaService = {
  async createUpload(params: {
    userId: string;
    fileName: string;
    contentType: string;
    size: number;
    folder?: MediaFolder;
  }) {
    const { userId, fileName, contentType, size } = params;
    const folder = normalizeFolder(params.folder);

    if (!fileName || !contentType || !contentType.startsWith("image/")) {
      return { success: false as const, error: "Only valid image files are allowed." };
    }
    if (!Number.isFinite(size) || size <= 0 || size > MAX_UPLOAD_BYTES) {
      return {
        success: false as const,
        error: "Image file size must be between 1 byte and 5MB.",
      };
    }

    await connectDB();

    const ext = safeImageExtension(fileName, contentType);
    const key = `${R2_PREFIX}/${folder}/${crypto.randomUUID()}${ext}`;
    const url = getR2PublicUrl(key);

    const command = new PutObjectCommand({
      Bucket: R2_BUCKET,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(r2Client, command, { expiresIn: 120 });

    const created = await new MediaUpload({
      userId,
      key,
      url,
      folder,
      mimeType: contentType,
      size,
      status: "temporary",
      verified: false,
      expiresAt: new Date(Date.now() + TEMP_UPLOAD_TTL_MS),
    }).save();

    // Piggyback lightweight cleanup for abandoned/expired temporary objects
    void MediaService.cleanupExpiredUploads().catch(() => {});

    return {
      success: true as const,
      uploadId: created._id.toString(),
      uploadUrl,
      key,
      url,
    };
  },

  async completeUpload(params: { uploadId: string; userId: string }) {
    const { uploadId, userId } = params;
    if (!mongoose.Types.ObjectId.isValid(uploadId)) {
      return { success: false as const, error: "Invalid upload ID." };
    }

    await connectDB();
    const upload = await MediaUpload.findById(uploadId).lean<MediaUploadLean | null>();
    if (!upload) {
      return { success: false as const, error: "Upload record not found." };
    }
    if (upload.userId !== userId) {
      return { success: false as const, error: "Forbidden: Upload belongs to another user." };
    }
    if (upload.status === "abandoned" || upload.status === "deleted") {
      return { success: false as const, error: "This upload has already been discarded." };
    }

    try {
      const head = await headR2Object(upload.key);
      await MediaUpload.updateOne(
        { _id: uploadId },
        {
          $set: {
            verified: true,
            size: typeof head.ContentLength === "number" ? head.ContentLength : upload.size,
            mimeType: head.ContentType || upload.mimeType,
            expiresAt: new Date(Date.now() + TEMP_UPLOAD_TTL_MS),
          },
        }
      );

      return {
        success: true as const,
        uploadId,
        key: upload.key,
        url: upload.url,
      };
    } catch {
      return {
        success: false as const,
        error: "Uploaded file could not be verified in Cloudflare R2.",
      };
    }
  },

  async createDirectUpload(params: {
    userId: string;
    file: File;
    folder?: MediaFolder;
  }) {
    const { userId, file } = params;
    const folder = normalizeFolder(params.folder);

    if (!file || !file.type.startsWith("image/")) {
      return { success: false as const, error: "Only valid image files are allowed." };
    }
    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return {
        success: false as const,
        error: "Image file size must be between 1 byte and 5MB.",
      };
    }

    await connectDB();

    const ext = safeImageExtension(file.name, file.type);
    const key = `${R2_PREFIX}/${folder}/${crypto.randomUUID()}${ext}`;
    const url = getR2PublicUrl(key);
    const buffer = Buffer.from(await file.arrayBuffer());

    await r2Client.send(
      new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: file.type,
      })
    );

    const created = await new MediaUpload({
      userId,
      key,
      url,
      folder,
      mimeType: file.type,
      size: file.size,
      status: "temporary",
      verified: true,
      expiresAt: new Date(Date.now() + TEMP_UPLOAD_TTL_MS),
    }).save();

    void MediaService.cleanupExpiredUploads().catch(() => {});

    return {
      success: true as const,
      uploadId: created._id.toString(),
      key,
      url,
    };
  },

  async abandonUpload(params: { uploadId: string; userId: string }) {
    const { uploadId, userId } = params;
    if (!mongoose.Types.ObjectId.isValid(uploadId)) {
      return { success: false as const, error: "Invalid upload ID." };
    }

    await connectDB();
    const upload = await MediaUpload.findById(uploadId).lean<MediaUploadLean | null>();
    if (!upload) {
      return { success: true as const };
    }
    if (upload.userId !== userId) {
      return { success: false as const, error: "Forbidden: Upload belongs to another user." };
    }
    if (upload.status === "attached" || (await isMediaKeyReferenced(upload.key))) {
      return {
        success: false as const,
        error: "Cannot delete an image still attached to a published resource.",
      };
    }

    await MediaUpload.updateOne(
      { _id: uploadId, status: { $ne: "attached" } },
      { $set: { status: "abandoned", expiresAt: new Date() } }
    );

    try {
      await deleteFromR2(upload.key);
      await MediaUpload.updateOne(
        { _id: uploadId },
        { $set: { status: "deleted" } }
      );
    } catch (err) {
      console.error("Deferred R2 cleanup pending for upload:", uploadId, err);
    }

    return { success: true as const };
  },

  async verifyUploads(params: {
    uploadIds: string[];
    userId: string;
  }): Promise<{
    success: boolean;
    assets?: { uploadId: string; publicId: string; url: string }[];
    error?: string;
  }> {
    const { uploadIds, userId } = params;
    if (uploadIds.length === 0) {
      return { success: true, assets: [] };
    }

    const uniqueIds = Array.from(new Set(uploadIds));
    for (const id of uniqueIds) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return { success: false, error: "Invalid upload reference." };
      }
    }

    await connectDB();
    const docs = await MediaUpload.find({
      _id: { $in: uniqueIds },
    }).lean<MediaUploadLean[]>();

    const docMap = new Map(docs.map((d) => [String(d._id), d]));
    const resolved: { uploadId: string; publicId: string; url: string }[] = [];

    for (const id of uploadIds) {
      const doc = docMap.get(id);
      if (!doc) {
        return { success: false, error: "Uploaded image could not be found." };
      }
      if (doc.userId !== userId) {
        return { success: false, error: "Unauthorized upload attachment." };
      }
      if (doc.status === "abandoned" || doc.status === "deleted") {
        return { success: false, error: "One of the selected images was discarded." };
      }

      if (!doc.verified) {
        try {
          await headR2Object(doc.key);
        } catch {
          return {
            success: false,
            error: "Uploaded image was not found in Cloudflare R2.",
          };
        }
      }

      resolved.push({
        uploadId: id,
        publicId: doc.key,
        url: doc.url,
      });
    }

    return { success: true, assets: resolved };
  },

  async attachUploads(params: {
    uploadIds: string[];
    userId: string;
    resourceType: MediaResourceType;
    resourceId: string;
  }): Promise<{
    success: boolean;
    assets?: { uploadId: string; publicId: string; url: string }[];
    error?: string;
  }> {
    const { uploadIds, userId, resourceType, resourceId } = params;
    const verification = await MediaService.verifyUploads({ uploadIds, userId });
    if (!verification.success) {
      return verification;
    }

    const uniqueIds = Array.from(new Set(uploadIds));
    if (uniqueIds.length > 0) {
      await MediaUpload.updateMany(
        { _id: { $in: uniqueIds }, userId },
        {
          $set: {
            status: "attached",
            verified: true,
            resourceType,
            resourceId,
          },
          $unset: { expiresAt: 1 },
        }
      );
    }

    return { success: true, assets: verification.assets };
  },

  async detachUploads(params: { keysOrUrls: (string | undefined | null)[] }) {
    await connectDB();
    const keys = Array.from(
      new Set(
        params.keysOrUrls
          .filter((item): item is string => Boolean(item && isR2KeyOrUrl(item)))
          .map((item) => extractR2Key(item))
          .filter((k): k is string => Boolean(k))
      )
    );

    for (const key of keys) {
      try {
        const stillUsed = await isMediaKeyReferenced(key);
        if (stillUsed) continue;

        await deleteFromR2(key);
        await MediaUpload.updateMany(
          { key },
          { $set: { status: "deleted" } }
        );
      } catch (err) {
        console.error("Failed to detach/delete R2 object:", key, err);
        await MediaUpload.updateMany(
          { key },
          { $set: { status: "abandoned", expiresAt: new Date() } }
        ).catch(() => {});
      }
    }
  },

  async cleanupExpiredUploads() {
    await connectDB();
    const expired = await MediaUpload.find({
      status: { $in: ["temporary", "abandoned"] },
      expiresAt: { $lt: new Date() },
    })
      .limit(50)
      .lean<MediaUploadLean[]>();

    let deleted = 0;
    for (const upload of expired) {
      try {
        const stillUsed = await isMediaKeyReferenced(upload.key);
        if (stillUsed) {
          await MediaUpload.updateOne(
            { _id: upload._id },
            { $set: { status: "attached" }, $unset: { expiresAt: 1 } }
          );
          continue;
        }

        await deleteFromR2(upload.key);
        await MediaUpload.updateOne(
          { _id: upload._id },
          { $set: { status: "deleted" } }
        );
        deleted++;
      } catch (err) {
        console.error("Cleanup failed for upload:", upload._id, err);
      }
    }

    return { checked: expired.length, deleted };
  },
};

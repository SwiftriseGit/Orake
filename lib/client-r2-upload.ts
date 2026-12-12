export type UploadFolderTarget = "products" | "blogs";

export interface UploadedTempAsset {
  uploadId: string;
  key: string;
  url: string;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function validateClientImageFile(file: File): string | null {
  if (!file.type.startsWith("image/")) {
    return "Only image files are allowed.";
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return "Image file must be 5MB or smaller.";
  }
  return null;
}

/**
 * Upload an image immediately on selection using a Cloudflare R2 presigned PUT URL,
 * verify completion via /api/uploads/[id]/complete, and fall back to /api/uploads/direct
 * if browser CORS blocks direct bucket PUT.
 */
export async function uploadTempImageToR2(
  file: File,
  folder: UploadFolderTarget
): Promise<UploadedTempAsset> {
  const validationError = validateClientImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  // 1. Presigned URL flow (per how.md)
  let presignData: {
    uploadId?: string;
    uploadUrl?: string;
    key?: string;
    url?: string;
    error?: string;
  } | null = null;

  try {
    const presignRes = await fetch("/api/uploads/presign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type,
        size: file.size,
        folder,
      }),
    });

    const parsed = await presignRes.json();
    if (!presignRes.ok) {
      throw new Error(parsed.error || "Presign failed");
    }
    presignData = parsed;
  } catch (presignErr) {
    throw presignErr instanceof Error ? presignErr : new Error("Presign request failed");
  }

  if (presignData?.uploadId && presignData.uploadUrl) {
    try {
      const putRes = await fetch(presignData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });

      if (putRes.ok) {
        const completeRes = await fetch(
          `/api/uploads/${presignData.uploadId}/complete`,
          { method: "POST" }
        );
        const completePayload = await completeRes.json();
        if (!completeRes.ok) {
          throw new Error(completePayload.error || "Upload verification failed");
        }
        return {
          uploadId: completePayload.uploadId,
          key: completePayload.key,
          url: completePayload.url,
        };
      }
    } catch {
      // Browser CORS on direct R2 PUT may reject; clean up unused temp record and fall back
      void abandonTempUpload(presignData.uploadId);
    }
  }

  // 2. Fallback to same-origin /api/uploads/direct (also creates tracked MediaUpload)
  const fd = new FormData();
  fd.append("file", file);
  fd.append("folder", folder);

  const directRes = await fetch("/api/uploads/direct", {
    method: "POST",
    body: fd,
  });
  const directPayload = await directRes.json();
  if (!directRes.ok || !directPayload.uploadId) {
    throw new Error(directPayload.error || "Image upload failed");
  }

  return {
    uploadId: directPayload.uploadId,
    key: directPayload.key,
    url: directPayload.url,
  };
}

/**
 * Abandon & delete an unattached temporary R2 upload when the user deselects or cancels.
 */
export async function abandonTempUpload(uploadId?: string | null): Promise<void> {
  if (!uploadId) return;
  try {
    await fetch(`/api/uploads/${encodeURIComponent(uploadId)}`, {
      method: "DELETE",
      keepalive: true,
    });
  } catch {
    // Scheduled / opportunistic backend cleanup will sweep expired temp objects
  }
}

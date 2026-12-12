'use server';

import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/session";
import { calculateDiscountedPrice, clampDiscount } from "@/lib/pricing";
import { MediaService } from "@/lib/media-service";

export interface ProductSubImageRef {
  uploadId?: string;
  publicId?: string;
  url?: string;
}

interface ProductImageDoc {
  publicId?: string;
  url?: string;
}

interface ProductLeanDoc {
  _id: unknown;
  slug?: string;
  price?: number;
  oldPrice?: number;
  discount?: number;
  image?: ProductImageDoc;
  subImages?: ProductImageDoc[];
}

export async function createProduct(data: {
  name: string;
  description: string;
  basePrice: number;
  discount?: number;
  stock: number;
  mainUploadId?: string;
  image?: { publicId: string; url: string };
  subImageRefs?: ProductSubImageRef[];
  size?: string;
  isFeatured?: boolean;
}) {
  try {
    const session = await requireAdmin();
    await connectDB();

    const basePrice = Number(data.basePrice);
    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      return { success: false, error: "Price must be greater than 0" };
    }

    const uploadIdsToAttach: string[] = [];
    if (data.mainUploadId) uploadIdsToAttach.push(data.mainUploadId);
    for (const ref of data.subImageRefs || []) {
      if (ref.uploadId) uploadIdsToAttach.push(ref.uploadId);
    }

    const verification = await MediaService.verifyUploads({
      uploadIds: uploadIdsToAttach,
      userId: session.user.id,
    });
    if (!verification.success) {
      return { success: false, error: verification.error || "Invalid image upload." };
    }

    const assetById = new Map(
      (verification.assets || []).map((a) => [a.uploadId, { publicId: a.publicId, url: a.url }])
    );

    const resolvedMainImage = data.mainUploadId
      ? assetById.get(data.mainUploadId)
      : data.image;

    if (!resolvedMainImage?.url) {
      return { success: false, error: "Please upload a main product image." };
    }

    const resolvedSubImages: { publicId: string; url: string }[] = [];
    for (const ref of data.subImageRefs || []) {
      if (ref.uploadId) {
        const verified = assetById.get(ref.uploadId);
        if (verified) resolvedSubImages.push(verified);
      } else if (ref.url) {
        resolvedSubImages.push({ publicId: ref.publicId || ref.url, url: ref.url });
      }
    }

    if (resolvedSubImages.length > 5) {
      return { success: false, error: "Sub images cannot exceed 5 items." };
    }

    const discount = clampDiscount(data.discount);
    const discountedPrice = calculateDiscountedPrice(basePrice, discount);
    const slug = data.name
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    const created = await new Product({
      name: data.name,
      description: data.description,
      oldPrice: basePrice,
      price: discountedPrice,
      discount,
      stock: data.stock,
      image: resolvedMainImage,
      subImages: resolvedSubImages,
      size: data.size,
      isFeatured: data.isFeatured,
      slug,
    }).save();

    if (uploadIdsToAttach.length > 0) {
      await MediaService.attachUploads({
        uploadIds: uploadIdsToAttach,
        userId: session.user.id,
        resourceType: "product",
        resourceId: created._id.toString(),
      });
    }

    updateTag("products");
    updateTag("admin-products");
    updateTag("admin-stats");
    return { success: true };
  } catch (error: unknown) {
    const errObj = error as { code?: number; message?: string };
    if (errObj?.code === 11000) {
      return {
        success: false,
        error: "A product with this name already exists. Please choose a different name.",
      };
    }
    return { success: false, error: errObj?.message || "Failed to create product" };
  }
}

export async function updateProduct(
  id: string,
  data: {
    name?: string;
    description?: string;
    basePrice?: number;
    discount?: number;
    stock?: number;
    mainUploadId?: string;
    image?: { publicId: string; url: string };
    subImageRefs?: ProductSubImageRef[];
    size?: string;
    isFeatured?: boolean;
  }
) {
  try {
    const session = await requireAdmin();
    await connectDB();

    const oldProduct = await Product.findById(id).lean<ProductLeanDoc | null>();
    if (!oldProduct) {
      return { success: false, error: "Product not found." };
    }

    const uploadIdsToAttach: string[] = [];
    if (data.mainUploadId) uploadIdsToAttach.push(data.mainUploadId);
    for (const ref of data.subImageRefs || []) {
      if (ref.uploadId) uploadIdsToAttach.push(ref.uploadId);
    }

    const verification = await MediaService.verifyUploads({
      uploadIds: uploadIdsToAttach,
      userId: session.user.id,
    });
    if (!verification.success) {
      return { success: false, error: verification.error || "Invalid image upload." };
    }

    const assetById = new Map(
      (verification.assets || []).map((a) => [a.uploadId, { publicId: a.publicId, url: a.url }])
    );

    const updatePayload: Record<string, unknown> = {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.stock !== undefined ? { stock: data.stock } : {}),
      ...(data.size !== undefined ? { size: data.size } : {}),
      ...(data.isFeatured !== undefined ? { isFeatured: data.isFeatured } : {}),
    };

    if (data.mainUploadId) {
      const resolvedMain = assetById.get(data.mainUploadId);
      if (!resolvedMain) {
        return { success: false, error: "Main product image upload could not be verified." };
      }
      updatePayload.image = resolvedMain;
    } else if (data.image !== undefined) {
      updatePayload.image = data.image;
    }

    if (data.subImageRefs !== undefined) {
      const resolvedSubImages: { publicId: string; url: string }[] = [];
      for (const ref of data.subImageRefs) {
        if (ref.uploadId) {
          const verified = assetById.get(ref.uploadId);
          if (verified) resolvedSubImages.push(verified);
        } else if (ref.url) {
          resolvedSubImages.push({ publicId: ref.publicId || ref.url, url: ref.url });
        }
      }
      if (resolvedSubImages.length > 5) {
        return { success: false, error: "Sub images cannot exceed 5 items." };
      }
      updatePayload.subImages = resolvedSubImages;
    }

    if (data.basePrice !== undefined || data.discount !== undefined) {
      const resolvedBase = Number(
        data.basePrice ??
          (oldProduct.oldPrice && oldProduct.oldPrice > 0
            ? oldProduct.oldPrice
            : oldProduct.price ?? 0)
      );
      if (!Number.isFinite(resolvedBase) || resolvedBase <= 0) {
        return { success: false, error: "Price must be greater than 0" };
      }
      const resolvedDiscount = clampDiscount(data.discount ?? oldProduct.discount ?? 0);
      updatePayload.oldPrice = resolvedBase;
      updatePayload.discount = resolvedDiscount;
      updatePayload.price = calculateDiscountedPrice(resolvedBase, resolvedDiscount);
    }

    if (data.name) {
      updatePayload.slug = data.name
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9-]/g, "");
    }

    await Product.findByIdAndUpdate(id, { $set: updatePayload });

    if (uploadIdsToAttach.length > 0) {
      await MediaService.attachUploads({
        uploadIds: uploadIdsToAttach,
        userId: session.user.id,
        resourceType: "product",
        resourceId: id,
      });
    }

    // Delete replaced/removed old R2 objects ONLY after DB commit succeeded
    const keysToCheckForCleanup: string[] = [];
    const nextMain = updatePayload.image as { publicId?: string; url?: string } | undefined;
    if (nextMain && oldProduct.image?.url !== nextMain.url) {
      if (oldProduct.image?.publicId) keysToCheckForCleanup.push(oldProduct.image.publicId);
      if (oldProduct.image?.url) keysToCheckForCleanup.push(oldProduct.image.url);
    }

    if (updatePayload.subImages) {
      const nextSubList = updatePayload.subImages as { publicId: string; url: string }[];
      const keptUrls = new Set(nextSubList.map((s) => s.url));
      const keptIds = new Set(nextSubList.map((s) => s.publicId));
      for (const oldSub of oldProduct.subImages || []) {
        if ((!oldSub.url || !keptUrls.has(oldSub.url)) && (!oldSub.publicId || !keptIds.has(oldSub.publicId))) {
          if (oldSub.publicId) keysToCheckForCleanup.push(oldSub.publicId);
          if (oldSub.url) keysToCheckForCleanup.push(oldSub.url);
        }
      }
    }

    if (keysToCheckForCleanup.length > 0) {
      void MediaService.detachUploads({ keysOrUrls: keysToCheckForCleanup }).catch((err) =>
        console.error("Failed async R2 detach after product update:", err)
      );
    }

    updateTag("products");
    if (oldProduct.slug) {
      updateTag(`products-${oldProduct.slug}`);
    }
    const newSlug = typeof updatePayload.slug === "string" ? updatePayload.slug : undefined;
    if (newSlug && newSlug !== oldProduct.slug) {
      updateTag(`products-${newSlug}`);
    }
    updateTag("admin-products");
    updateTag("admin-stats");
    return { success: true };
  } catch (error: unknown) {
    const errObj = error as { code?: number; message?: string };
    if (errObj?.code === 11000) {
      return {
        success: false,
        error: "A product with this name already exists. Please choose a different name.",
      };
    }
    return { success: false, error: errObj?.message || "Failed to update product" };
  }
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  await connectDB();
  const product = await Product.findById(id).lean<ProductLeanDoc | null>();

  if (product) {
    await Product.findByIdAndDelete(id);

    const keysToDetach: string[] = [];
    if (product.image?.publicId) keysToDetach.push(product.image.publicId);
    if (product.image?.url) keysToDetach.push(product.image.url);
    for (const sub of product.subImages || []) {
      if (sub.publicId) keysToDetach.push(sub.publicId);
      if (sub.url) keysToDetach.push(sub.url);
    }
    if (keysToDetach.length > 0) {
      void MediaService.detachUploads({ keysOrUrls: keysToDetach }).catch((err) =>
        console.error("Failed R2 cleanup after product delete:", err)
      );
    }
  }

  updateTag("products");
  if (product?.slug) {
    updateTag(`products-${product.slug}`);
  }
  updateTag("admin-products");
  updateTag("admin-stats");
  return { success: true };
}

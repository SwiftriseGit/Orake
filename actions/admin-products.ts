'use server';

import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { updateTag } from "next/cache";
import { deleteImageAction } from "./upload";
import { requireAdmin } from "@/lib/session";
import { calculateDiscountedPrice, clampDiscount } from "@/lib/pricing";

export async function createProduct(data: {
  name: string; description: string;
  basePrice: number; discount?: number; stock: number;
  image: { publicId: string; url: string };
  subImages?: { publicId: string; url: string }[];
  size?: string; isFeatured?: boolean;
}) {
  try {
    await requireAdmin();
    await connectDB();
    const basePrice = Number(data.basePrice);
    if (!Number.isFinite(basePrice) || basePrice <= 0) {
      return { success: false, error: "Price must be greater than 0" };
    }
    const discount = clampDiscount(data.discount);
    const discountedPrice = calculateDiscountedPrice(basePrice, discount);
    const slug = data.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    await new Product({
      name: data.name,
      description: data.description,
      oldPrice: basePrice,
      price: discountedPrice,
      discount,
      stock: data.stock,
      image: data.image,
      subImages: data.subImages,
      size: data.size,
      isFeatured: data.isFeatured,
      slug,
    }).save();
    updateTag('products');
    updateTag('admin-products');
    updateTag('admin-stats');
    return { success: true };
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, error: "A product with this name already exists. Please choose a different name." };
    }
    return { success: false, error: error.message || "Failed to create product" };
  }
}

export async function updateProduct(id: string, data: {
  name?: string; description?: string;
  basePrice?: number; discount?: number; stock?: number;
  image?: { publicId: string; url: string };
  subImages?: { publicId: string; url: string }[];
  size?: string; isFeatured?: boolean;
}) {
  try {
    await requireAdmin();
    await connectDB();
    const oldProduct = await Product.findById(id);
    
    // Cleanup old images if they are being replaced
    if (oldProduct && data.image && oldProduct.image?.publicId && oldProduct.image.publicId !== data.image.publicId) {
      await deleteImageAction(oldProduct.image.publicId);
    }
    
    if (oldProduct && data.subImages) {
      const newSubImageIds = data.subImages.map(img => img.publicId);
      for (const oldSubImage of oldProduct.subImages || []) {
        if (oldSubImage.publicId && !newSubImageIds.includes(oldSubImage.publicId)) {
          await deleteImageAction(oldSubImage.publicId);
        }
      }
    }

    const updatePayload: Record<string, any> = {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.stock !== undefined ? { stock: data.stock } : {}),
      ...(data.image !== undefined ? { image: data.image } : {}),
      ...(data.subImages !== undefined ? { subImages: data.subImages } : {}),
      ...(data.size !== undefined ? { size: data.size } : {}),
      ...(data.isFeatured !== undefined ? { isFeatured: data.isFeatured } : {}),
    };

    if (data.basePrice !== undefined || data.discount !== undefined) {
      const resolvedBase = Number(
        data.basePrice ?? (oldProduct?.oldPrice && oldProduct.oldPrice > 0 ? oldProduct.oldPrice : oldProduct?.price ?? 0)
      );
      if (!Number.isFinite(resolvedBase) || resolvedBase <= 0) {
        return { success: false, error: "Price must be greater than 0" };
      }
      const resolvedDiscount = clampDiscount(data.discount ?? oldProduct?.discount ?? 0);
      updatePayload.oldPrice = resolvedBase;
      updatePayload.discount = resolvedDiscount;
      updatePayload.price = calculateDiscountedPrice(resolvedBase, resolvedDiscount);
    }

    if (data.name) {
      updatePayload.slug = data.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    }

    await Product.findByIdAndUpdate(id, updatePayload);
    updateTag('products');
    if (oldProduct?.slug) {
      updateTag(`products-${oldProduct.slug}`);
    }
    const newSlug = updatePayload.slug;
    if (newSlug && newSlug !== oldProduct?.slug) {
      updateTag(`products-${newSlug}`);
    }
    updateTag('admin-products');
    updateTag('admin-stats');
    return { success: true };
  } catch (error: any) {
    if (error.code === 11000) {
      return { success: false, error: "A product with this name already exists. Please choose a different name." };
    }
    return { success: false, error: error.message || "Failed to update product" };
  }
}

export async function deleteProduct(id: string) {
  await requireAdmin();
  await connectDB();
  const product = await Product.findById(id);
  
  if (product) {
    if (product.image?.publicId) {
      await deleteImageAction(product.image.publicId);
    }
    if (product.subImages && product.subImages.length > 0) {
      for (const subImage of product.subImages) {
        if (subImage.publicId) {
          await deleteImageAction(subImage.publicId);
        }
      }
    }
    await Product.findByIdAndDelete(id);
  }

  updateTag('products');
  if (product?.slug) {
    updateTag(`products-${product.slug}`);
  }
  updateTag('admin-products');
  updateTag('admin-stats');
  return { success: true };
}

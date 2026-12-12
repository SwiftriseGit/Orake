'use server';

import { revalidatePath, updateTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { Blog, type IBlog } from "@/models/Blog";
import { requireAdmin } from "@/lib/session";
import { ensureBlogsSeeded } from "@/lib/data/blog";
import { estimateReadTimeMinutes, slugifyBlogTitle } from "@/lib/blog-utils";
import { MediaService } from "@/lib/media-service";

function getErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error) {
    const msg = (error as { message?: unknown }).message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code?: unknown }).code === 11000
  );
}

function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

type BlogLeanDoc = IBlog & { _id: unknown };

function revalidateBlogCaches(slugs: (string | undefined | null)[]) {
  updateTag("blogs");
  updateTag("admin-blogs");
  revalidatePath("/blog");
  for (const slug of slugs) {
    if (slug) {
      updateTag(`blog-${slug}`);
      revalidatePath(`/blog/${slug}`);
    }
  }
}

export interface BlogInputPayload {
  title: string;
  slug?: string;
  excerpt: string;
  tag: string;
  author: string;
  publishedDate?: string;
  imageUploadId?: string;
  image?: {
    publicId?: string;
    url: string;
  };
  content: string;
  isPublished: boolean;
}

export async function createBlogPost(data: BlogInputPayload) {
  try {
    const session = await requireAdmin();
    await ensureBlogsSeeded();
    await connectDB();

    const title = data.title?.trim();
    const excerpt = data.excerpt?.trim();
    const content = data.content?.trim();
    const tag = data.tag?.trim() || "Gut Health";
    const author = data.author?.trim() || "ORAKE TEAM";
    const slug = slugifyBlogTitle(data.slug?.trim() || title || "");

    if (!title || !excerpt || !content) {
      return { success: false, error: "Title, excerpt, and article content are required." };
    }
    if (!slug) {
      return { success: false, error: "Please provide a valid URL slug or title." };
    }

    let resolvedImage: { publicId?: string; url: string } | undefined;
    if (data.imageUploadId) {
      const verified = await MediaService.verifyUploads({
        uploadIds: [data.imageUploadId],
        userId: session.user.id,
      });
      if (!verified.success || !verified.assets?.[0]) {
        return { success: false, error: verified.error || "Uploaded cover image is invalid." };
      }
      resolvedImage = {
        publicId: verified.assets[0].publicId,
        url: verified.assets[0].url,
      };
    } else if (data.image?.url && isValidImageUrl(data.image.url)) {
      resolvedImage = {
        ...(data.image.publicId ? { publicId: data.image.publicId } : {}),
        url: data.image.url.trim(),
      };
    }

    if (!resolvedImage?.url) {
      return { success: false, error: "Please upload a cover image or enter a valid image URL." };
    }

    const parsedDate = data.publishedDate ? new Date(data.publishedDate) : new Date();
    const publishedDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const created = await new Blog({
      title,
      slug,
      excerpt,
      tag,
      author,
      publishedDate,
      image: resolvedImage,
      content,
      readTimeMinutes: estimateReadTimeMinutes(content),
      isPublished: Boolean(data.isPublished),
    }).save();

    if (data.imageUploadId) {
      await MediaService.attachUploads({
        uploadIds: [data.imageUploadId],
        userId: session.user.id,
        resourceType: "blog",
        resourceId: created._id.toString(),
      });
    }

    revalidateBlogCaches([created.slug]);
    return { success: true, slug: created.slug };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return {
        success: false,
        error: "A blog post with this URL slug already exists. Please use a different slug or title.",
      };
    }
    return { success: false, error: getErrorMessage(error, "Failed to create blog post.") };
  }
}

export async function updateBlogPost(id: string, data: Partial<BlogInputPayload>) {
  try {
    const session = await requireAdmin();
    await connectDB();

    const existing = await Blog.findById(id).lean<BlogLeanDoc | null>();
    if (!existing) {
      return { success: false, error: "Blog post not found." };
    }

    const updatePayload: Record<string, unknown> = {};
    if (data.title !== undefined) {
      const t = data.title.trim();
      if (!t) return { success: false, error: "Title cannot be empty." };
      updatePayload.title = t;
    }
    if (data.excerpt !== undefined) {
      const ex = data.excerpt.trim();
      if (!ex) return { success: false, error: "Excerpt cannot be empty." };
      updatePayload.excerpt = ex;
    }
    if (data.tag !== undefined) {
      updatePayload.tag = data.tag.trim() || "Gut Health";
    }
    if (data.author !== undefined) {
      updatePayload.author = data.author.trim() || "ORAKE TEAM";
    }
    if (data.publishedDate !== undefined) {
      const parsedDate = new Date(data.publishedDate);
      if (!Number.isNaN(parsedDate.getTime())) {
        updatePayload.publishedDate = parsedDate;
      }
    }
    if (data.content !== undefined) {
      const body = data.content.trim();
      if (!body) return { success: false, error: "Article content cannot be empty." };
      updatePayload.content = body;
      updatePayload.readTimeMinutes = estimateReadTimeMinutes(body);
    }
    if (data.isPublished !== undefined) {
      updatePayload.isPublished = Boolean(data.isPublished);
    }
    if (data.slug !== undefined) {
      const normalizedSlug = slugifyBlogTitle(data.slug || data.title || existing.title);
      if (!normalizedSlug) {
        return { success: false, error: "Please provide a valid URL slug." };
      }
      updatePayload.slug = normalizedSlug;
    }

    if (data.imageUploadId) {
      const verified = await MediaService.verifyUploads({
        uploadIds: [data.imageUploadId],
        userId: session.user.id,
      });
      if (!verified.success || !verified.assets?.[0]) {
        return { success: false, error: verified.error || "Uploaded cover image is invalid." };
      }
      updatePayload.image = {
        publicId: verified.assets[0].publicId,
        url: verified.assets[0].url,
      };
    } else if (data.image?.url !== undefined) {
      const url = data.image.url.trim();
      if (!url || !isValidImageUrl(url)) {
        return { success: false, error: "Invalid cover image URL." };
      }
      updatePayload.image = {
        ...(data.image.publicId ? { publicId: data.image.publicId } : {}),
        url,
      };
    }

    await Blog.findByIdAndUpdate(id, { $set: updatePayload });

    if (data.imageUploadId) {
      await MediaService.attachUploads({
        uploadIds: [data.imageUploadId],
        userId: session.user.id,
        resourceType: "blog",
        resourceId: id,
      });
    }

    // Delete replaced R2 cover ONLY after DB commit succeeds
    const nextImg = updatePayload.image as { publicId?: string; url?: string } | undefined;
    if (nextImg && existing.image?.url && existing.image.url !== nextImg.url) {
      void MediaService.detachUploads({
        keysOrUrls: [existing.image.publicId, existing.image.url],
      }).catch((err) => console.error("Failed async R2 detach after blog update:", err));
    }

    const nextSlug = typeof updatePayload.slug === "string" ? updatePayload.slug : undefined;
    revalidateBlogCaches([existing.slug, nextSlug]);
    return { success: true, slug: nextSlug || existing.slug };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return {
        success: false,
        error: "A blog post with this URL slug already exists. Please use a different slug.",
      };
    }
    return { success: false, error: getErrorMessage(error, "Failed to update blog post.") };
  }
}

export async function toggleBlogPublished(id: string, isPublished: boolean) {
  try {
    await requireAdmin();
    await connectDB();

    const updated = await Blog.findByIdAndUpdate(
      id,
      { $set: { isPublished: Boolean(isPublished) } },
      { new: true }
    ).lean<BlogLeanDoc | null>();

    if (!updated) {
      return { success: false, error: "Blog post not found." };
    }

    revalidateBlogCaches([updated.slug]);
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error, "Failed to update publish status.") };
  }
}

export async function deleteBlogPost(id: string) {
  try {
    await requireAdmin();
    await connectDB();

    const blog = await Blog.findById(id).lean<BlogLeanDoc | null>();
    if (!blog) {
      return { success: false, error: "Blog post not found." };
    }

    await Blog.findByIdAndDelete(id);

    if (blog.image?.publicId || blog.image?.url) {
      void MediaService.detachUploads({
        keysOrUrls: [blog.image?.publicId, blog.image?.url],
      }).catch((err) => console.error("Failed R2 cleanup after blog delete:", err));
    }

    revalidateBlogCaches([blog.slug]);
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: getErrorMessage(error, "Failed to delete blog post.") };
  }
}

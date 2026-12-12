import "server-only";
import { connectDB } from "@/lib/db";
import { Blog } from "@/models/Blog";
import { ensureBlogsSeeded } from "@/lib/data/blog";
import type { SerializedBlogPost } from "@/lib/blog-utils";

export type BlogStatusFilter = "all" | "published" | "draft";

export interface BlogFilters {
  search?: string;
  status?: BlogStatusFilter;
  page?: number;
  limit?: number;
}

export type AdminBlog = SerializedBlogPost;

export async function getAdminBlogs(filters: BlogFilters = {}): Promise<{
  blogs: AdminBlog[];
  total: number;
  totalPages: number;
  page: number;
}> {
  const { search = "", status = "all", page = 1, limit = 8 } = filters;
  await ensureBlogsSeeded();
  await connectDB();

  const query: Record<string, unknown> = {};
  if (status === "published") {
    query.isPublished = true;
  } else if (status === "draft") {
    query.isPublished = false;
  }

  const trimmed = search.trim();
  if (trimmed) {
    query.$or = [
      { title: { $regex: trimmed, $options: "i" } },
      { slug: { $regex: trimmed, $options: "i" } },
      { tag: { $regex: trimmed, $options: "i" } },
      { author: { $regex: trimmed, $options: "i" } },
    ];
  }

  const skip = (page - 1) * limit;
  const [total, data] = await Promise.all([
    Blog.countDocuments(query),
    Blog.find(query)
      .sort({ publishedDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  return {
    blogs: JSON.parse(JSON.stringify(data)) as AdminBlog[],
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

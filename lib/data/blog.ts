import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db";
import { Blog } from "@/models/Blog";
import { Counter } from "@/models/Counter";
import { type SerializedBlogPost } from "@/lib/blog-utils";
import { DEFAULT_BLOG_SEED_POSTS } from "@/lib/blog-seed";

export async function ensureBlogsSeeded() {
  await connectDB();
  const seededFlag = await Counter.findById("seed_blogs_v1").lean();
  if (seededFlag) return;

  const existingCount = await Blog.countDocuments();
  if (existingCount === 0) {
    await Blog.insertMany(DEFAULT_BLOG_SEED_POSTS, { ordered: false }).catch(() => {});
  }

  await Counter.findByIdAndUpdate(
    "seed_blogs_v1",
    { $setOnInsert: { seq: 1 } },
    { upsert: true }
  ).catch(() => {});
}

export async function getPublishedBlogs(): Promise<SerializedBlogPost[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("blogs");

  try {
    await ensureBlogsSeeded();
    const posts = await Blog.find({ isPublished: true })
      .sort({ publishedDate: -1, createdAt: -1 })
      .lean();
    return JSON.parse(JSON.stringify(posts)) as SerializedBlogPost[];
  } catch (error) {
    console.error("Failed to fetch published blogs:", error);
    return [];
  }
}

export async function getPublishedBlogBySlug(
  rawSlug: string
): Promise<SerializedBlogPost | null> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return null;

  return getCachedBlogBySlug(slug);
}

async function getCachedBlogBySlug(slug: string): Promise<SerializedBlogPost | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("blogs");
  cacheTag(`blog-${slug}`);

  try {
    await ensureBlogsSeeded();
    const post = await Blog.findOne({ slug, isPublished: true }).lean();
    if (!post) return null;
    return JSON.parse(JSON.stringify(post)) as SerializedBlogPost;
  } catch (error) {
    console.error(`Failed to fetch blog ${slug}:`, error);
    return null;
  }
}

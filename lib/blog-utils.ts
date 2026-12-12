export interface SerializedBlogPost {
  _id: string;
  title: string;
  slug: string;
  excerpt: string;
  tag: string;
  author: string;
  publishedDate: string;
  image: {
    publicId?: string;
    url: string;
  };
  content: string;
  readTimeMinutes: number;
  isPublished: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export function slugifyBlogTitle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function estimateReadTimeMinutes(content: string): number {
  const words = content.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

export function formatBlogDateLabel(value?: string | Date | null): string {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed
    .toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    })
    .toUpperCase();
}

const DEFAULT_BLOG_IMAGE_URL =
  "/api/r2/orake/blogs/532944a2-a22b-498b-a2e4-64ad854a1271.png";

export function getBlogImageUrl(
  image?: { publicId?: string; url?: string } | string | null
): string {
  if (typeof image === "string") return image || DEFAULT_BLOG_IMAGE_URL;
  return image?.url || DEFAULT_BLOG_IMAGE_URL;
}

export function isBlogImageOptimizedByNext(url: string): boolean {
  if (url.startsWith("/api/r2/")) return false;
  return (
    url.startsWith("/") ||
    url.includes(".r2.cloudflarestorage.com/") ||
    url.includes(".r2.dev/")
  );
}

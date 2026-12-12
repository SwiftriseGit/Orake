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

export function getBlogImageUrl(
  image?: { publicId?: string; url?: string } | string | null
): string {
  if (typeof image === "string") return image || "/blog-hydration.png";
  return image?.url || "/blog-hydration.png";
}

export function isBlogImageOptimizedByNext(url: string): boolean {
  return url.startsWith("/") || url.startsWith("https://res.cloudinary.com/");
}

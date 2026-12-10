import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Rating } from "@/models/Rating";
import { cacheLife, cacheTag } from "next/cache";
import { ProductType } from "@/models/Product"

async function attachRatings(products: any[]): Promise<ProductType[]> {
  if (products.length === 0) return [];

  const productIds = products.map((p) => p._id);
  const ratingStats = await Rating.aggregate([
    { $match: { procutID: { $in: productIds } } },
    {
      $group: {
        _id: "$procutID",
        count: { $sum: 1 },
        avg: { $avg: "$rating" },
      },
    },
  ]);

  const ratingMap = new Map<string, { count: number; avg: number }>(
    ratingStats.map((stat: any) => [
      stat._id?.toString(),
      {
        count: stat.count || 0,
        avg: stat.avg ? Number(stat.avg.toFixed(1)) : 0,
      },
    ])
  );

  for (const product of products) {
    const stat = ratingMap.get(product._id.toString());
    product.numReviews = stat?.count ?? 0;
    product.rating = stat?.avg ?? 0;
  }

  return JSON.parse(JSON.stringify(products)) as ProductType[];
}

export async function getAllProducts() {
  'use cache'
  cacheLife('hours')
  cacheTag('products')

  try {
    await connectDB();
    const products = await Product.find({}).sort({ createdAt: -1 }).lean() as any[];
    return await attachRatings(products);
  } catch (error) {
    console.error("Failed to fetch products:", error);
    return [];
  }
}

export async function getFeaturedProducts() {
  'use cache'
  cacheLife('hours')
  cacheTag('products')

  try {
    await connectDB();
    const products = await Product.find({ isFeatured: true }).sort({ createdAt: -1 }).lean() as any[];
    return await attachRatings(products);
  } catch (error) {
    console.error("Failed to fetch featured products:", error);
    return [];
  }
}

export async function getProductsBySlugs(slugs: string[]) {
  const normalized = [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].sort();
  if (normalized.length === 0) return [];

  return getCachedProductsBySlugs(normalized);
}

async function getCachedProductsBySlugs(sortedSlugs: string[]) {
  'use cache'
  cacheLife('hours')
  cacheTag('products')

  try {
    await connectDB();
    const products = await Product.find({ slug: { $in: sortedSlugs } })
      .select("_id name slug price oldPrice size image stock discount numReviews")
      .lean();

    return JSON.parse(JSON.stringify(products)) as ProductType[];
  } catch (error) {
    console.error("Failed to fetch products by slugs:", error);
    return [];
  }
}

export async function getProductBySlug(slug: string) {
  'use cache'
  cacheLife('hours')
  cacheTag(`products-${slug}`)

  try {
    await connectDB();
    const product = await Product.findOne({ slug }).lean() as any;
    if (!product) return null;
    
    // Fetch dynamic reviews
    const reviews = await Rating.find({ procutID: product._id }).lean();
    product.numReviews = reviews.length;
    if (reviews.length > 0) {
      const totalRating = reviews.reduce((sum, rev) => sum + rev.rating, 0);
      product.rating = Number((totalRating / reviews.length).toFixed(1));
    } else {
      product.rating = 0; // Default if no reviews
    }

    return JSON.parse(JSON.stringify(product)) as ProductType;
  } catch (error) {
    console.error(`Failed to fetch product with slug ${slug}:`, error);
    return null;
  }
}

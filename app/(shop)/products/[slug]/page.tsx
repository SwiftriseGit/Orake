import { notFound } from "next/navigation";
import { getProductBySlug, getAllProducts } from "@/lib/data/product";
import { getProductReviews } from "@/lib/data/review";
import { getUserWishlist } from "@/lib/data/wishlist";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import ProductGallery from "@/components/Product/ProductGallery";
import ProductInfo from "@/components/Product/ProductInfo";
import ProductTabs from "@/components/Product/ProductTabs";
import { bodyFont } from "@/lib/fonts";

import { Suspense } from "react";

import { getSession } from "@/lib/session";
import { ProductDetailContentSkeleton } from "@/components/ShopSkeletons";

async function ProductDetailsContent({ params }: { params: Promise<{ slug: string }> }) {
    const resolvedParams = await params;
    const { slug } = resolvedParams;
    const product = await getProductBySlug(slug);
    
    if (!product) {
        return notFound();
    }

    // Fetch session, product reviews, wishlist status, and all products in parallel
    const [session, wishlistItems, reviews, allProducts] = await Promise.all([
        getSession(),
        getUserWishlist(),
        getProductReviews(product._id),
        getAllProducts(),
    ]);
    const isLoggedIn = !!session?.user;
    
    const isWishlisted = wishlistItems.includes(product._id.toString());

    // Prepare gallery images
    const mainImageUrl = typeof product.image === 'string' ? product.image : (product.image as any)?.url || '';
    let galleryImages = [mainImageUrl];
    
    if (product.subImages && product.subImages.length > 0) {
        galleryImages = product.subImages.map((img: any) => typeof img === 'string' ? img : img?.url || '');
    }

    const relatedProducts = allProducts.filter(p => p._id !== product._id);
    const relatedProduct = relatedProducts.length > 0 ? relatedProducts[0] : allProducts[0];

    return (
        <>
            {/* Product Top Section */}
            <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-14 xl:gap-20 mb-14 md:mb-20 items-start">
                {/* LEFT: Image Gallery */}
                <div className="w-full max-w-[560px] mx-auto lg:max-w-none">
                    <ProductGallery galleryImages={galleryImages} productName={product.name} />
                </div>

                {/* RIGHT: Product Info */}
                <ProductInfo product={product} relatedProduct={relatedProduct} initialIsWishlisted={isWishlisted} isLoggedIn={isLoggedIn} />
            </div>

            {/* Bottom Info Tabs */}
            <ProductTabs product={product} reviews={reviews} />
        </>
    );
}

export default function ProductDetailsPage({ params }: { params: Promise<{ slug: string }> }) {
    return (
        <main className="bg-[#fafafa] min-h-dvh pt-20 sm:pt-24 pb-16 sm:pb-20 selection:bg-[#c25b5e] selection:text-white">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-14 xl:px-20 mb-6 sm:mb-8 mt-2">
                <Link href="/products" className={`${bodyFont.className} inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gray-400 hover:text-[#c25b5e] transition-colors`}>
                    <ArrowLeft size={16} strokeWidth={2.5} />
                    Back to Products
                </Link>
            </div>

            <Suspense fallback={<ProductDetailContentSkeleton />}>
                <ProductDetailsContent params={params} />
            </Suspense>
        </main>
    );
}

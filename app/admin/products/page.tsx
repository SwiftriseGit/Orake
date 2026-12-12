import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys, normalizeProductFilters } from "@/lib/queries/admin";
import { getAdminProducts } from "@/lib/data/admin-products";
import AdminProductsClient from "./AdminProductsClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminProductsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeProductFilters({
    search: params.search || "",
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  await queryClient
    .query({
      queryKey: adminKeys.products(filters),
      queryFn: () => getAdminProducts(filters),
    })
    .catch(() => {});

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminProductsClient initialFilters={filters} />
    </HydrationBoundary>
  );
}

export default function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton hasAction filtersCount={0} />}>
      <AdminProductsContent searchParams={searchParams} />
    </Suspense>
  );
}

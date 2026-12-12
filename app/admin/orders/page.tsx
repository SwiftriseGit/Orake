import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys, normalizeOrderFilters } from "@/lib/queries/admin";
import { getAdminOrders } from "@/lib/data/admin-orders";
import AdminOrdersClient from "./AdminOrdersClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

import { normalizeFulfillmentFilter } from "@/lib/order-state";

async function AdminOrdersContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; fulfillment?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeOrderFilters({
    search: params.search || "",
    fulfillment: normalizeFulfillmentFilter(params.fulfillment),
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  await queryClient
    .query({
      queryKey: adminKeys.orders(filters),
      queryFn: () => getAdminOrders(filters),
    })
    .catch(() => {});

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminOrdersClient initialFilters={filters} />
    </HydrationBoundary>
  );
}

export default function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; fulfillment?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton filtersCount={6} />}>
      <AdminOrdersContent searchParams={searchParams} />
    </Suspense>
  );
}

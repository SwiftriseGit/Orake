import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import {
  adminKeys,
  adminTodayLabelsSummaryQueryOptions,
  normalizeOrderFilters,
} from "@/lib/queries/admin";
import { getAdminOrders, getTodayLabelSummary } from "@/lib/data/admin-orders";
import AdminOrdersClient from "./AdminOrdersClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

import { normalizeFulfillmentFilter } from "@/lib/order-state";

async function AdminOrdersContent({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    fulfillment?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
  }>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeOrderFilters({
    search: params.search || "",
    fulfillment: normalizeFulfillmentFilter(params.fulfillment),
    dateFrom: params.dateFrom || "",
    dateTo: params.dateTo || "",
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  await Promise.all([
    queryClient
      .query({
        queryKey: adminKeys.orders(filters),
        queryFn: () => getAdminOrders(filters),
      })
      .catch(() => {}),
    queryClient
      .query({
        ...adminTodayLabelsSummaryQueryOptions(),
        queryFn: () => getTodayLabelSummary(),
      })
      .catch(() => {}),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminOrdersClient initialFilters={filters} />
    </HydrationBoundary>
  );
}

export default function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    fulfillment?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
  }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton filtersCount={6} />}>
      <AdminOrdersContent searchParams={searchParams} />
    </Suspense>
  );
}

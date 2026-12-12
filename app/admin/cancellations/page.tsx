import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys, normalizeCancellationFilters } from "@/lib/queries/admin";
import { getAdminCancellations } from "@/lib/data/admin-cancellations";
import { normalizeCancellationFilterValue } from "@/lib/order-state";
import AdminCancellationsClient from "./AdminCancellationsClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminCancellationsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; filter?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeCancellationFilters({
    search: params.search || "",
    filter: normalizeCancellationFilterValue(params.filter),
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  await queryClient
    .query({
      queryKey: adminKeys.cancellations(filters),
      queryFn: () => getAdminCancellations(filters),
    })
    .catch(() => {});

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminCancellationsClient initialFilters={filters} />
    </HydrationBoundary>
  );
}

export default function AdminCancellationsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; filter?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton filtersCount={5} />}>
      <AdminCancellationsContent searchParams={searchParams} />
    </Suspense>
  );
}

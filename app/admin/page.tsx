import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys } from "@/lib/queries/admin";
import { getAdminStats } from "@/lib/data/admin-stats";
import { getAdminOrders } from "@/lib/data/admin-orders";
import { getAdminProducts } from "@/lib/data/admin-products";
import AdminDashboardClient from "./AdminDashboardClient";
import { AdminDashboardSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminDashboardContent() {
  await connection();
  const queryClient = makeQueryClient();

  await Promise.all([
    queryClient.prefetchQuery({
      queryKey: adminKeys.stats(),
      queryFn: getAdminStats,
    }),
    queryClient.prefetchQuery({
      queryKey: adminKeys.orders({ limit: 5 }),
      queryFn: () => getAdminOrders({ limit: 5 }),
    }),
    queryClient.prefetchQuery({
      queryKey: adminKeys.products({ limit: 3 }),
      queryFn: () => getAdminProducts({ limit: 3 }),
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminDashboardClient />
    </HydrationBoundary>
  );
}

export default function AdminDashboard() {
  return (
    <Suspense fallback={<AdminDashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}

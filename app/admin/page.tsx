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
    queryClient
      .query({
        queryKey: adminKeys.stats(),
        queryFn: getAdminStats,
      })
      .catch(() => {}),
    queryClient
      .query({
        queryKey: adminKeys.orders({ limit: 5 }),
        queryFn: () => getAdminOrders({ limit: 5 }),
      })
      .catch(() => {}),
    queryClient
      .query({
        queryKey: adminKeys.products({ limit: 3 }),
        queryFn: () => getAdminProducts({ limit: 3 }),
      })
      .catch(() => {}),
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

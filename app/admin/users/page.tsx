import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys, normalizeUserFilters } from "@/lib/queries/admin";
import { getAdminUsers, type UserStatusFilter } from "@/lib/data/admin-users";
import { getAdminSession } from "@/lib/session";
import AdminUsersClient from "./AdminUsersClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminUsersContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string; provider?: string; status?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const filters = normalizeUserFilters({
    search: params.search || "",
    role: params.role || "all",
    provider: params.provider || "all",
    status: (params.status as UserStatusFilter) || "active",
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  const [adminSession] = await Promise.all([
    getAdminSession(),
    queryClient.prefetchQuery({
      queryKey: adminKeys.users(filters),
      queryFn: () => getAdminUsers(filters),
    }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminUsersClient
        initialFilters={filters}
        currentUserRole={(adminSession?.user as any)?.role || "admin"}
        currentUserId={adminSession?.user?.id || ""}
      />
    </HydrationBoundary>
  );
}

export default function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; role?: string; provider?: string; status?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton filtersCount={2} />}>
      <AdminUsersContent searchParams={searchParams} />
    </Suspense>
  );
}

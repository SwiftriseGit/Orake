import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys, normalizeBlogFilters } from "@/lib/queries/admin";
import { getAdminBlogs, type BlogStatusFilter } from "@/lib/data/admin-blogs";
import AdminBlogsClient from "./AdminBlogsClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminBlogsContent({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; page?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const rawStatus = params.status;
  const status: BlogStatusFilter =
    rawStatus === "published" || rawStatus === "draft" ? rawStatus : "all";

  const filters = normalizeBlogFilters({
    search: params.search || "",
    status,
    page: Number(params.page) || 1,
    limit: 8,
  });

  const queryClient = makeQueryClient();
  await queryClient
    .query({
      queryKey: adminKeys.blogs(filters),
      queryFn: () => getAdminBlogs(filters),
    })
    .catch(() => {});

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminBlogsClient initialFilters={filters} />
    </HydrationBoundary>
  );
}

export default function AdminBlogsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; status?: string; page?: string }>;
}) {
  return (
    <Suspense fallback={<AdminTableSkeleton hasAction filtersCount={3} />}>
      <AdminBlogsContent searchParams={searchParams} />
    </Suspense>
  );
}

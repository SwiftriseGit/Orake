import { Suspense } from "react";
import { connection } from "next/server";
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { makeQueryClient } from "@/lib/query-client";
import { adminKeys } from "@/lib/queries/admin";
import { getOrCreateNewUserOffer } from "@/lib/data/offers";
import AdminOffersClient from "./AdminOffersClient";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

async function AdminOffersContent() {
  await connection();
  const queryClient = makeQueryClient();
  await queryClient
    .query({
      queryKey: adminKeys.offer(),
      queryFn: () => getOrCreateNewUserOffer().then((offer) => ({ offer })),
    })
    .catch(() => {});

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AdminOffersClient />
    </HydrationBoundary>
  );
}

export default function AdminOffersPage() {
  return (
    <Suspense fallback={<AdminTableSkeleton filtersCount={2} />}>
      <AdminOffersContent />
    </Suspense>
  );
}

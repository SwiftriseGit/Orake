import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isAdminRole } from "@/lib/roles";
import AdminClientLayout from "./AdminClientLayout";
import { Suspense } from "react";

async function AdminDynamicShell({ children }: { children: React.ReactNode }) {
  // Force dynamic rendering for all admin subroutes by accessing request headers.
  await headers();
  const session = await getSession();

  if (!session?.user) {
    redirect("/?auth=login&redirect=/admin");
  }

  if (!isAdminRole((session.user as any).role)) {
    redirect("/account");
  }

  return (
    <AdminClientLayout>
      {children}
    </AdminClientLayout>
  );
}

export default function AdminServerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AdminDynamicShell>{children}</AdminDynamicShell>
    </Suspense>
  );
}

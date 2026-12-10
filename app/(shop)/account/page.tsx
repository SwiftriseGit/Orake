import type { Metadata } from "next";
import AccountHero from "@/components/Account/AccountHero";
import AccountTabs from "@/components/Account/AccountTabs";
import { getAddresses } from "@/lib/data/address";
import { getOrders } from "@/lib/data/order";
import { getSession } from "@/lib/session";
import { headers } from "next/headers";
import { Suspense } from "react";
import TabSkeleton from "@/components/Account/TabSkeleton";

export const metadata: Metadata = {
  title: "My Account — Orake",
  description: "Manage your Orake account, orders, addresses, and settings.",
};

async function AccountHeroWrapper() {
  const session = await getSession();
  return <AccountHero name={session?.user?.name} email={session?.user?.email} />;
}

async function AccountContent() {
  await headers();
  const [session, addresses, ordersData] = await Promise.all([
    getSession(),
    getAddresses(),
    getOrders(),
  ]);

  return (
    <AccountTabs
      initialAddresses={addresses}
      initialOrders={ordersData.orders}
      userRole={(session?.user as any)?.role || "user"}
    />
  );
}

export default function AccountPage() {
  return (
    <div className="min-h-screen bg-white">
      <Suspense fallback={<AccountHero />}>
        <AccountHeroWrapper />
      </Suspense>
      <Suspense fallback={<div className="max-w-4xl mx-auto px-6 sm:px-12 lg:px-20 py-12"><TabSkeleton /></div>}>
        <AccountContent />
      </Suspense>
    </div>
  );
}


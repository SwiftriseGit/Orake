"use client";
import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { titleFont, textFont } from "@/lib/fonts";
import {
  LayoutDashboard, Package, ShoppingCart, Users, RotateCcw, FileText, Tag, LogOut,
  Menu, X, User, Loader2
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  adminStatsQueryOptions,
  adminOrdersQueryOptions,
  adminTodayLabelsSummaryQueryOptions,
  adminCancellationsQueryOptions,
  adminProductsQueryOptions,
  adminBlogsQueryOptions,
  adminOfferQueryOptions,
  adminUsersQueryOptions,
} from "@/lib/queries/admin";

const navItems = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Orders", href: "/admin/orders", icon: ShoppingCart },
  { label: "Cancellations", href: "/admin/cancellations", icon: RotateCcw },
  { label: "Offers", href: "/admin/offers", icon: Tag },
  { label: "Blogs", href: "/admin/blogs", icon: FileText },
  { label: "Users", href: "/admin/users", icon: Users },
];

function isRouteMatch(itemHref: string, currentPath: string) {
  return currentPath === itemHref || (itemHref !== "/admin" && currentPath.startsWith(itemHref));
}

function AdminNavItemContent({
  icon: Icon,
  label,
  isActive,
}: {
  icon: typeof LayoutDashboard;
  label: string;
  isActive: boolean;
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      <Icon size={18} strokeWidth={isActive ? 2.5 : 1.5} />
      <span className="flex-1">{label}</span>
      {pending && <Loader2 size={14} className="animate-spin opacity-80" />}
    </>
  );
}

export default function AdminClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<{ from: string; to: string } | null>(null);
  const pathname = usePathname();
  const queryClient = useQueryClient();

  const effectivePath =
    pendingNav && pendingNav.from === pathname ? pendingNav.to : pathname;

  const prefetchRouteData = (href: string) => {
    const safePrefetch = (promise: Promise<unknown>) => {
      void promise.catch(() => {});
    };

    if (href === "/admin") {
      safePrefetch(queryClient.query(adminStatsQueryOptions()));
      safePrefetch(queryClient.query(adminOrdersQueryOptions({ limit: 5 })));
      safePrefetch(queryClient.query(adminProductsQueryOptions({ limit: 3 })));
    } else if (href === "/admin/products") {
      safePrefetch(queryClient.query(adminProductsQueryOptions({ page: 1, limit: 8 })));
    } else if (href === "/admin/orders") {
      safePrefetch(
        queryClient.query(adminOrdersQueryOptions({ page: 1, fulfillment: "all", limit: 8 }))
      );
      safePrefetch(queryClient.query(adminTodayLabelsSummaryQueryOptions()));
    } else if (href === "/admin/cancellations") {
      safePrefetch(
        queryClient.query(adminCancellationsQueryOptions({ page: 1, filter: "all", limit: 8 }))
      );
    } else if (href === "/admin/offers") {
      safePrefetch(queryClient.query(adminOfferQueryOptions()));
    } else if (href === "/admin/blogs") {
      safePrefetch(queryClient.query(adminBlogsQueryOptions({ page: 1, status: "all", limit: 8 })));
    } else if (href === "/admin/users") {
      safePrefetch(
        queryClient.query(adminUsersQueryOptions({ page: 1, role: "all", status: "active", limit: 8 }))
      );
    }
  };

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden bg-[#f5f5f7] flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`fixed lg:relative top-0 left-0 h-dvh w-[260px] bg-[#15161b] flex flex-col z-50 shrink-0 transition-transform duration-300 ${sidebarOpen ? "translate-x-0 visible pointer-events-auto" : "-translate-x-full lg:translate-x-0 invisible lg:visible pointer-events-none lg:pointer-events-auto"}`}>
        {/* Logo */}
        <div className="px-6 py-6 flex items-center justify-between border-b border-white/5 shrink-0">
          <Link
            href="/admin"
            onClick={() => {
              if (pathname !== "/admin") setPendingNav({ from: pathname, to: "/admin" });
            }}
            className="flex items-center gap-3"
          >
            <div>
              <span className={`${titleFont.className} text-white text-xl tracking-wider uppercase`}>ORAKE</span>
              <span className={`${textFont.className} block text-gray-500 text-[10px] uppercase tracking-[0.3em] -mt-0.5`}>Admin Panel</span>
            </div>
          </Link>
          <button onClick={() => setSidebarOpen(false)} aria-label="Close sidebar" className="lg:hidden text-gray-400 hover:text-white w-10 h-10 -mr-2 flex items-center justify-center rounded-lg">
            <X size={20} />
          </button>
        </div>

        {/* Nav — scrollable if many items */}
        <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = isRouteMatch(item.href, effectivePath);
            return (
              <Link
                key={item.href}
                href={item.href}
                onMouseEnter={() => prefetchRouteData(item.href)}
                onFocus={() => prefetchRouteData(item.href)}
                onClick={() => {
                  if (!isRouteMatch(item.href, pathname)) {
                    setPendingNav({ from: pathname, to: item.href });
                  }
                  setSidebarOpen(false);
                }}
                className={`${textFont.className} flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold uppercase tracking-wider transition-all ${
                  isActive
                    ? "bg-[#c25b5e] text-white shadow-lg shadow-[#c25b5e]/20"
                    : "text-gray-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <AdminNavItemContent icon={item.icon} label={item.label} isActive={isActive} />
              </Link>
            );
          })}
        </nav>

        {/* Bottom — fixed at bottom */}
        <div className="px-4 py-4 border-t border-white/5 shrink-0">
          <Link href="/account" className={`${textFont.className} flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold uppercase tracking-wider text-gray-400 hover:text-white hover:bg-white/5 transition-all`}>
            <User size={18} strokeWidth={1.5} />
            My Account
          </Link>
          <Link href="/" className={`${textFont.className} flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold uppercase tracking-wider text-gray-500 hover:text-white hover:bg-white/5 transition-all`}>
            <span className="text-xs">🌐</span> View Store
          </Link>
          <button
            onClick={async () => {
              await authClient.signOut();
              window.location.href = "/";
            }}
            className={`${textFont.className} flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold uppercase tracking-wider text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all w-full`}
          >
            <LogOut size={18} strokeWidth={1.5} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Right side — topbar + scrollable content */}
      <div className="flex-1 flex flex-col min-w-0 min-h-dvh lg:h-dvh lg:min-h-0">
        {/* Topbar — sticky on mobile, fixed inside flex col on lg+ */}
        <header className="sticky lg:static top-0 bg-white border-b border-gray-200/50 px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between shrink-0 z-30">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <button onClick={() => setSidebarOpen(true)} aria-label="Open sidebar" className="lg:hidden text-gray-600 hover:text-[#15161b] w-10 h-10 -ml-2 flex items-center justify-center rounded-lg shrink-0">
              <Menu size={22} />
            </button>
            <h2 className={`${titleFont.className} text-lg sm:text-xl uppercase tracking-wide text-[#15161b] truncate`}>
              {navItems.find((n) => isRouteMatch(n.href, effectivePath))?.label || "Dashboard"}
            </h2>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 lg:overflow-y-auto p-4 sm:p-6 md:p-8">
          <div className="max-w-[1600px] mx-auto w-full lg:h-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

"use client";
import { useState, useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  Eye,
  X,
  Loader2,
  Ban,
  ShieldCheck,
  ShieldAlert,
  Phone,
  Mail,
  Calendar,
  UserPlus,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import { adminTitleFont as tf, adminTextFont as tx } from "@/lib/fonts";
import { blockUser, unblockUser, setUserAdminRole } from "@/actions/admin-users";
import { formatRoleLabel, isAdminRole, isSuperAdminRole } from "@/lib/roles";
import type { AdminUser, UserFilters, UserStatusFilter } from "@/lib/data/admin-users";
import {
  adminKeys,
  adminUsersQueryOptions,
  normalizeUserFilters,
  type AdminUsersResponse,
} from "@/lib/queries/admin";
import { useDebouncedCallback } from "@/hooks/useDebounce";
import Pagination from "@/components/admin/Pagination";
import { AdminTableSkeleton } from "@/components/admin/AdminSkeletons";

function ProviderBadge({ provider }: { provider?: string }) {
  const isGoogle = provider === "google";
  return (
    <span className={`${tx.className} inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${isGoogle ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-600"}`}>
      {isGoogle ? "Google" : "Email"}
    </span>
  );
}

function Avatar({ user }: { user: Pick<AdminUser, "image" | "name"> }) {
  if (user.image) return <img src={user.image} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />;
  return <span className="text-white text-xs font-bold">{user.name?.charAt(0)?.toUpperCase() || "?"}</span>;
}

function getRoleBadgeStyle(role?: string) {
  if (role === "super_admin") {
    return "bg-[#15161b] text-[#f2c56f] ring-1 ring-[#f2c56f]/40";
  }
  if (role === "admin") {
    return "bg-[#c25b5e]/10 text-[#c25b5e] ring-1 ring-[#c25b5e]/20";
  }
  return "bg-gray-100 text-gray-500";
}

function getUserStatusBadge(user: Pick<AdminUser, "isDelete" | "isBlocked" | "emailVerified">) {
  if (user.isDelete) return { label: "Deleted", cls: "bg-gray-200 text-gray-600" };
  if (user.isBlocked) return { label: "Blocked", cls: "bg-red-100 text-red-600" };
  if (user.emailVerified) return { label: "Verified", cls: "bg-green-100 text-green-700" };
  return { label: "Pending", cls: "bg-yellow-100 text-yellow-700" };
}

function syncUrl(filters: ReturnType<typeof normalizeUserFilters>) {
  const url = new URL(window.location.href);
  if (filters.search) url.searchParams.set("search", filters.search);
  else url.searchParams.delete("search");

  if (filters.role && filters.role !== "all") url.searchParams.set("role", filters.role);
  else url.searchParams.delete("role");

  if (filters.provider && filters.provider !== "all") url.searchParams.set("provider", filters.provider);
  else url.searchParams.delete("provider");

  if (filters.status && filters.status !== "active") url.searchParams.set("status", filters.status);
  else url.searchParams.delete("status");

  if (filters.page > 1) url.searchParams.set("page", String(filters.page));
  else url.searchParams.delete("page");

  const qs = url.searchParams.toString();
  const nextUrl = qs ? `${url.pathname}?${qs}` : url.pathname;
  if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
    window.history.replaceState(null, "", nextUrl);
  }
}

export default function AdminUsersClient({
  initialFilters,
  currentUserRole = "admin",
  currentUserId = "",
}: {
  initialFilters: Required<UserFilters>;
  currentUserRole?: string;
  currentUserId?: string;
}) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState(() => normalizeUserFilters(initialFilters));
  const [searchValue, setSearchValue] = useState(filters.search);
  const [viewUser, setViewUser] = useState<AdminUser | null>(null);
  const [confirmBlock, setConfirmBlock] = useState<AdminUser | null>(null);
  const [confirmRoleChange, setConfirmRoleChange] = useState<{
    user: AdminUser;
    makeAdmin: boolean;
  } | null>(null);

  const { data, isPending, isFetching } = useQuery({
    ...adminUsersQueryOptions(filters),
    placeholderData: keepPreviousData,
  });

  const updateFilters = (patch: Partial<UserFilters>) => {
    setFilters((prev) => normalizeUserFilters({ ...prev, ...patch }));
  };

  const applyDebouncedSearch = useDebouncedCallback((value: string) => {
    setFilters((prev) => {
      const trimmed = value.trim();
      if (trimmed === prev.search) return prev;
      return normalizeUserFilters({ ...prev, search: trimmed, page: 1 });
    });
  }, 350);

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    if (!value.trim()) {
      setFilters((prev) =>
        prev.search === "" ? prev : normalizeUserFilters({ ...prev, search: "", page: 1 })
      );
      return;
    }
    applyDebouncedSearch(value);
  };

  useEffect(() => {
    syncUrl(filters);
  }, [filters]);

  const blockMutation = useMutation({
    mutationFn: (userId: string) => blockUser(userId),
    onMutate: async (userId) => {
      const key = adminKeys.users(filters);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AdminUsersResponse>(key);

      queryClient.setQueryData<AdminUsersResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          users: old.users.map((u) => (u._id === userId ? { ...u, isBlocked: true } : u)),
        };
      });

      return { previous, key };
    },
    onSuccess: (res, userId) => {
      setConfirmBlock(null);
      if (viewUser?._id === userId) setViewUser(null);
      if (res.success) toast.success(res.message);
      else toast.error(res.message);
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(ctx.key, ctx.previous);
      }
      toast.error("Failed to block user");
    },
  });

  const unblockMutation = useMutation({
    mutationFn: (userId: string) => unblockUser(userId),
    onMutate: async (userId) => {
      const key = adminKeys.users(filters);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AdminUsersResponse>(key);

      queryClient.setQueryData<AdminUsersResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          users: old.users.map((u) => (u._id === userId ? { ...u, isBlocked: false } : u)),
        };
      });

      return { previous, key };
    },
    onSuccess: (res) => {
      if (res.success) toast.success(res.message);
      else toast.error(res.message);
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(ctx.key, ctx.previous);
      }
      toast.error("Failed to unblock user");
    },
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, makeAdmin }: { userId: string; makeAdmin: boolean }) =>
      setUserAdminRole(userId, makeAdmin),
    onMutate: async ({ userId, makeAdmin }) => {
      const key = adminKeys.users(filters);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<AdminUsersResponse>(key);
      const nextRole = makeAdmin ? "admin" : "user";

      queryClient.setQueryData<AdminUsersResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          users: old.users.map((u) => (u._id === userId ? { ...u, role: nextRole } : u)),
        };
      });

      return { previous, key };
    },
    onSuccess: (res, { userId, makeAdmin }) => {
      setConfirmRoleChange(null);
      if (viewUser?._id === userId) {
        setViewUser((prev) => (prev ? { ...prev, role: makeAdmin ? "admin" : "user" } : prev));
      }
      if (res.success) toast.success(res.message);
      else toast.error(res.message);
      queryClient.invalidateQueries({ queryKey: adminKeys.all });
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(ctx.key, ctx.previous);
      }
      toast.error("Failed to update user role");
    },
  });

  if (isPending && !data) {
    return <AdminTableSkeleton filtersCount={3} />;
  }

  const users = data?.users ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const currentPage = data?.page ?? filters.page;
  const canManageAdmins = isSuperAdminRole(currentUserRole);
  const isMutating =
    blockMutation.isPending || unblockMutation.isPending || roleMutation.isPending;
  const hasActiveFilters = Boolean(filters.search) || filters.role !== "all" || filters.provider !== "all";

  const statusTabs: { key: UserStatusFilter; label: string; activeCls: string }[] = [
    { key: "active", label: "Active", activeCls: "bg-[#15161b] text-white border-[#15161b]" },
    { key: "blocked", label: "Blocked", activeCls: "bg-red-500 text-white border-red-500" },
    { key: "deleted", label: "Deleted", activeCls: "bg-gray-600 text-white border-gray-600" },
  ];

  return (
    <div className="flex flex-col h-full gap-4">
      {/* HEADER */}
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className={`${tf.className} text-2xl md:text-3xl uppercase tracking-wide text-[#15161b]`}>Users</h1>
            <p className={`${tx.className} text-gray-400 text-xs uppercase tracking-wider mt-0.5`}>
              {isFetching || isMutating ? "Updating…" : `${total} ${filters.status} user${total !== 1 ? "s" : ""}`}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            {statusTabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => updateFilters({ status: tab.key, page: 1 })}
                className={`${tx.className} px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${
                  filters.status === tab.key
                    ? tab.activeCls
                    : "bg-white text-gray-400 border-gray-200 hover:border-gray-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Name, email, phone…"
              value={searchValue}
              onChange={(e) => handleSearchChange(e.target.value)}
              className={`${tx.className} bg-white border border-gray-200 pl-9 pr-8 py-2 rounded-xl text-sm text-[#15161b] placeholder-gray-400 focus:border-[#c25b5e] focus:outline-none w-52 sm:w-64`}
            />
            {searchValue && (
              <button onClick={() => handleSearchChange("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X size={12} />
              </button>
            )}
          </div>
          <select
            value={filters.role}
            onChange={(e) => updateFilters({ role: e.target.value, page: 1 })}
            className={`${tx.className} bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs font-semibold text-gray-500 focus:border-[#c25b5e] focus:outline-none cursor-pointer`}
          >
            <option value="all">All Roles</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
          <select
            value={filters.provider}
            onChange={(e) => updateFilters({ provider: e.target.value, page: 1 })}
            className={`${tx.className} bg-white border border-gray-200 px-3 py-2 rounded-xl text-xs font-semibold text-gray-500 focus:border-[#c25b5e] focus:outline-none cursor-pointer`}
          >
            <option value="all">All Providers</option>
            <option value="google">Google</option>
            <option value="credential">Email</option>
          </select>
          {hasActiveFilters && (
            <button
              onClick={() => {
                setSearchValue("");
                updateFilters({ search: "", role: "all", provider: "all", page: 1 });
              }}
              className={`${tx.className} px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest bg-gray-100 text-gray-500 hover:bg-gray-200 flex items-center gap-1`}
            >
              <X size={10} /> Clear
            </button>
          )}
        </div>
      </div>

      {/* TABLE */}
      <div className={`flex-1 min-h-0 bg-white rounded-2xl border border-gray-100 shadow-sm flex flex-col overflow-hidden transition-opacity ${isFetching ? "opacity-70" : "opacity-100"}`}>
        <div className="flex-1 overflow-y-auto overflow-x-auto">
          {users.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2">
              <p className={`${tx.className} text-sm text-gray-400`}>No users found</p>
              {hasActiveFilters && (
                <button
                  onClick={() => {
                    setSearchValue("");
                    updateFilters({ search: "", role: "all", provider: "all", page: 1 });
                  }}
                  className={`${tx.className} text-xs text-[#c25b5e] underline`}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[640px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-100">
                  {["User", "Provider", "Role", "Orders", "Status", "Joined", ""].map((h) => (
                    <th key={h} className={`${tx.className} text-left px-5 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400 whitespace-nowrap`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {users.map((user) => {
                  const statusBadge = getUserStatusBadge(user);
                  const mutedRow = user.isBlocked || user.isDelete;
                  return (
                    <tr key={user._id} className={`transition-colors ${mutedRow ? "bg-red-50/20" : "hover:bg-gray-50/60"}`}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center overflow-hidden shrink-0 ${!user.image ? (mutedRow ? "bg-gray-300" : "bg-gradient-to-br from-[#c25b5e] to-[#de3e4f]") : "bg-gray-100"}`}>
                            <Avatar user={user} />
                          </div>
                          <div className="min-w-0">
                            <p className={`${tx.className} text-sm font-bold truncate max-w-[130px] ${mutedRow ? "line-through text-gray-400" : "text-[#15161b]"}`}>
                              {user.name || "—"}
                            </p>
                            <p className={`${tx.className} text-[11px] text-gray-400 truncate max-w-[130px]`}>{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3"><ProviderBadge provider={user.provider} /></td>
                      <td className="px-5 py-3">
                        <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full whitespace-nowrap ${getRoleBadgeStyle(user.role)}`}>
                          {formatRoleLabel(user.role)}
                        </span>
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-sm font-semibold text-[#15161b]`}>{user.orderCount ?? 0}</td>
                      <td className="px-5 py-3">
                        <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full ${statusBadge.cls}`}>
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className={`${tx.className} px-5 py-3 text-xs text-gray-400 whitespace-nowrap`}>
                        {new Date(user.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5">
                          <button onClick={() => setViewUser(user)} title="View" className="w-8 h-8 rounded-lg bg-gray-100 text-gray-500 hover:bg-[#c25b5e] hover:text-white flex items-center justify-center transition-colors">
                            <Eye size={13} />
                          </button>
                          {canManageAdmins &&
                            !user.isDelete &&
                            !isSuperAdminRole(user.role) &&
                            user._id !== currentUserId &&
                            (user.role === "admin" ? (
                              <button
                                onClick={() => setConfirmRoleChange({ user, makeAdmin: false })}
                                disabled={isMutating}
                                title="Remove Admin Access"
                                className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 flex items-center justify-center transition-colors disabled:opacity-40"
                              >
                                <UserMinus size={13} />
                              </button>
                            ) : !user.isBlocked ? (
                              <button
                                onClick={() => setConfirmRoleChange({ user, makeAdmin: true })}
                                disabled={isMutating}
                                title="Make Admin"
                                className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 flex items-center justify-center transition-colors disabled:opacity-40"
                              >
                                <UserPlus size={13} />
                              </button>
                            ) : null)}
                          {!user.isDelete &&
                            !isSuperAdminRole(user.role) &&
                            user._id !== currentUserId &&
                            (canManageAdmins || !isAdminRole(user.role)) && (
                              user.isBlocked ? (
                                <button
                                  onClick={() => unblockMutation.mutate(user._id.toString())}
                                  disabled={isMutating}
                                  title="Unblock User"
                                  className="w-8 h-8 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 flex items-center justify-center transition-colors disabled:opacity-40"
                                >
                                  <ShieldCheck size={13} />
                                </button>
                              ) : (
                                <button
                                  onClick={() => setConfirmBlock(user)}
                                  disabled={isMutating}
                                  title="Block User"
                                  className="w-8 h-8 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center transition-colors disabled:opacity-40"
                                >
                                  <Ban size={13} />
                                </button>
                              )
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <Pagination
          page={currentPage}
          totalPages={totalPages}
          total={total}
          itemLabel="user"
          itemsPerPage={filters.limit}
          onPage={(p) => updateFilters({ page: p })}
        />
      </div>

      {/* BLOCK CONFIRM */}
      {confirmBlock && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setConfirmBlock(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <ShieldAlert size={22} className="text-red-500" />
            </div>
            <h3 className={`${tf.className} text-xl uppercase text-center text-[#15161b] mb-1`}>Block User?</h3>
            <p className={`${tx.className} text-center text-xs text-gray-400 mb-5`}>
              Blocks login &amp; sign-up with this email · ends active sessions · keeps existing orders
            </p>
            <div className="bg-gray-50 rounded-xl p-3 mb-5 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${!confirmBlock.image ? "bg-gradient-to-br from-[#c25b5e] to-[#de3e4f]" : "bg-gray-100"}`}>
                <Avatar user={confirmBlock} />
              </div>
              <div>
                <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>{confirmBlock.name}</p>
                <p className={`${tx.className} text-xs text-gray-400`}>{confirmBlock.email}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setConfirmBlock(null)} className={`${tx.className} flex-1 bg-gray-100 hover:bg-gray-200 text-[#15161b] py-3 rounded-xl text-xs font-bold uppercase tracking-widest`}>
                Cancel
              </button>
              <button
                onClick={() => blockMutation.mutate(confirmBlock._id.toString())}
                disabled={blockMutation.isPending}
                className={`${tx.className} flex-1 flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-red-500/20 disabled:opacity-50`}
              >
                {blockMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <Ban size={13} />}
                {blockMutation.isPending ? "Blocking…" : "Confirm Block"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ROLE CHANGE CONFIRM */}
      {confirmRoleChange && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setConfirmRoleChange(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-4 ${confirmRoleChange.makeAdmin ? "bg-indigo-100 text-indigo-600" : "bg-amber-100 text-amber-700"}`}>
              {confirmRoleChange.makeAdmin ? <UserPlus size={22} /> : <UserMinus size={22} />}
            </div>
            <h3 className={`${tf.className} text-xl uppercase text-center text-[#15161b] mb-1`}>
              {confirmRoleChange.makeAdmin ? "Make Admin?" : "Remove Admin Access?"}
            </h3>
            <p className={`${tx.className} text-center text-xs text-gray-400 mb-5`}>
              {confirmRoleChange.makeAdmin
                ? "Grants access to Admin Dashboard, products, orders, cancellations, and user blocking."
                : "Reverts this user back to a standard customer account and removes Admin Panel access."}
            </p>
            <div className="bg-gray-50 rounded-xl p-3 mb-5 flex items-center gap-3">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${!confirmRoleChange.user.image ? "bg-gradient-to-br from-[#c25b5e] to-[#de3e4f]" : "bg-gray-100"}`}>
                <Avatar user={confirmRoleChange.user} />
              </div>
              <div>
                <p className={`${tx.className} text-sm font-bold text-[#15161b]`}>{confirmRoleChange.user.name}</p>
                <p className={`${tx.className} text-xs text-gray-400`}>{confirmRoleChange.user.email}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setConfirmRoleChange(null)} className={`${tx.className} flex-1 bg-gray-100 hover:bg-gray-200 text-[#15161b] py-3 rounded-xl text-xs font-bold uppercase tracking-widest`}>
                Cancel
              </button>
              <button
                onClick={() =>
                  roleMutation.mutate({
                    userId: confirmRoleChange.user._id.toString(),
                    makeAdmin: confirmRoleChange.makeAdmin,
                  })
                }
                disabled={roleMutation.isPending}
                className={`${tx.className} flex-1 flex items-center justify-center gap-2 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50 ${
                  confirmRoleChange.makeAdmin
                    ? "bg-[#15161b] hover:bg-[#c25b5e]"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {roleMutation.isPending ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : confirmRoleChange.makeAdmin ? (
                  <UserPlus size={13} />
                ) : (
                  <UserMinus size={13} />
                )}
                {roleMutation.isPending ? "Saving…" : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* USER DETAIL DRAWER */}
      {viewUser && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-end" onClick={() => setViewUser(null)}>
          <div className="bg-white w-full max-w-md h-full overflow-y-auto shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
              <h3 className={`${tf.className} text-lg uppercase tracking-wide text-[#15161b]`}>User Profile</h3>
              <button onClick={() => setViewUser(null)} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400 hover:text-[#15161b]">
                <X size={16} />
              </button>
            </div>
            <div className="p-6 flex-1 space-y-5">
              <div className="flex items-center gap-4">
                <div className={`w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center shrink-0 ${!viewUser.image ? "bg-gradient-to-br from-[#c25b5e] to-[#de3e4f]" : "bg-gray-100"}`}>
                  <Avatar user={viewUser} />
                </div>
                <div className="min-w-0">
                  <p className={`${tf.className} text-xl text-[#15161b] uppercase tracking-wide truncate`}>{viewUser.name}</p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <ProviderBadge provider={viewUser.provider} />
                    <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${getRoleBadgeStyle(viewUser.role)}`}>
                      {formatRoleLabel(viewUser.role)}
                    </span>
                    <span className={`${tx.className} text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full ${getUserStatusBadge(viewUser).cls}`}>
                      {getUserStatusBadge(viewUser).label}
                    </span>
                  </div>
                </div>
              </div>
              <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Mail size={13} className="text-gray-400 shrink-0" />
                  <span className={`${tx.className} text-sm text-gray-700 break-all`}>{viewUser.email}</span>
                </div>
                {viewUser.phone && (
                  <div className="flex items-center gap-3">
                    <Phone size={13} className="text-gray-400 shrink-0" />
                    <span className={`${tx.className} text-sm text-gray-700`}>{viewUser.phone}</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar size={13} className="text-gray-400 shrink-0" />
                  <span className={`${tx.className} text-sm text-gray-700`}>
                    Joined {new Date(viewUser.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                  </span>
                </div>
              </div>
              <div>
                <p className={`${tx.className} text-[10px] text-gray-400 uppercase tracking-widest mb-2`}>Activity</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Orders", value: viewUser.orderCount ?? 0 },
                    { label: "Cart", value: viewUser.cartCount ?? 0 },
                    { label: "Wishlist", value: viewUser.wishlistCount ?? 0 },
                  ].map((s) => (
                    <div key={s.label} className="bg-gray-50 rounded-xl p-3 text-center border border-gray-100">
                      <p className={`${tf.className} text-2xl text-[#15161b]`}>{s.value}</p>
                      <p className={`${tx.className} text-[9px] text-gray-400 uppercase tracking-widest mt-0.5`}>{s.label}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-gray-50 rounded-2xl p-4">
                <p className={`${tx.className} text-[9px] text-gray-400 uppercase tracking-widest mb-1`}>User ID</p>
                <p className={`${tx.className} text-[10px] font-mono text-gray-500 break-all select-all`}>{viewUser._id?.toString()}</p>
              </div>
            </div>
            <div className="p-6 border-t border-gray-100 sticky bottom-0 bg-white space-y-2.5">
              {canManageAdmins &&
                !viewUser.isDelete &&
                !isSuperAdminRole(viewUser.role) &&
                viewUser._id !== currentUserId &&
                (viewUser.role === "admin" ? (
                  <button
                    onClick={() => {
                      setConfirmRoleChange({ user: viewUser, makeAdmin: false });
                      setViewUser(null);
                    }}
                    disabled={isMutating}
                    className={`${tx.className} w-full flex items-center justify-center gap-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 py-3 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50`}
                  >
                    <UserMinus size={13} /> Remove Admin Access
                  </button>
                ) : !viewUser.isBlocked ? (
                  <button
                    onClick={() => {
                      setConfirmRoleChange({ user: viewUser, makeAdmin: true });
                      setViewUser(null);
                    }}
                    disabled={isMutating}
                    className={`${tx.className} w-full flex items-center justify-center gap-2 bg-[#15161b] hover:bg-[#c25b5e] text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest disabled:opacity-50`}
                  >
                    <UserPlus size={13} /> Make Admin
                  </button>
                ) : null)}
              {viewUser.isDelete ? (
                <div className={`${tx.className} w-full text-center text-xs font-bold uppercase tracking-widest text-gray-400 py-3 bg-gray-50 rounded-xl`}>
                  Account Self-Deleted
                </div>
              ) : isSuperAdminRole(viewUser.role) || viewUser._id === currentUserId ? (
                <div className={`${tx.className} w-full text-center text-xs font-bold uppercase tracking-widest text-gray-400 py-2.5 bg-gray-50 rounded-xl`}>
                  {viewUser._id === currentUserId ? "Your Account" : "Protected Super Admin"}
                </div>
              ) : !canManageAdmins && isAdminRole(viewUser.role) ? (
                <div className={`${tx.className} w-full text-center text-xs font-bold uppercase tracking-widest text-gray-400 py-2.5 bg-gray-50 rounded-xl`}>
                  Admin Account
                </div>
              ) : viewUser.isBlocked ? (
                <button
                  onClick={() => {
                    unblockMutation.mutate(viewUser._id.toString());
                    setViewUser(null);
                  }}
                  disabled={isMutating}
                  className={`${tx.className} w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-green-500/20 disabled:opacity-50`}
                >
                  {isMutating ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Unblock Account
                </button>
              ) : (
                <button
                  onClick={() => {
                    setConfirmBlock(viewUser);
                    setViewUser(null);
                  }}
                  disabled={isMutating}
                  className={`${tx.className} w-full flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-red-500/20 disabled:opacity-50`}
                >
                  <Ban size={13} /> Block Account
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

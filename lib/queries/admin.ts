import { queryOptions } from "@tanstack/react-query";
import type { AdminStats } from "@/lib/data/admin-stats";
import type { AdminOrder, OrderFilters } from "@/lib/data/admin-orders";
import {
  normalizeCancellationFilterValue,
  normalizeFulfillmentFilter,
  type CancellationFilters,
} from "@/lib/order-state";
import type { AdminProduct, ProductFilters } from "@/lib/data/admin-products";
import type { AdminUser, UserFilters, UserStatusFilter } from "@/lib/data/admin-users";
import type { AdminBlog, BlogFilters, BlogStatusFilter } from "@/lib/data/admin-blogs";

export interface AdminOrdersResponse {
  orders: AdminOrder[];
  total: number;
  totalPages: number;
  page: number;
}

export interface AdminProductsResponse {
  products: AdminProduct[];
  total: number;
  totalPages: number;
  page: number;
}

export interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  totalPages: number;
  page: number;
}

export interface AdminBlogsResponse {
  blogs: AdminBlog[];
  total: number;
  totalPages: number;
  page: number;
}

export function normalizeOrderFilters(filters: OrderFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  return {
    search: filters.search?.trim() || "",
    fulfillment: normalizeFulfillmentFilter(filters.fulfillment),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
  };
}

export function normalizeProductFilters(filters: ProductFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  return {
    search: filters.search?.trim() || "",
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
  };
}

export function normalizeUserFilters(filters: UserFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  const rawStatus = filters.status;
  const status: UserStatusFilter =
    rawStatus === "blocked" || rawStatus === "deleted" ? rawStatus : "active";
  return {
    search: filters.search?.trim() || "",
    role: filters.role || "all",
    provider: filters.provider || "all",
    status,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
  };
}

export function normalizeCancellationFilters(filters: CancellationFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  return {
    search: filters.search?.trim() || "",
    filter: normalizeCancellationFilterValue(filters.filter),
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
  };
}

export function normalizeBlogFilters(filters: BlogFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  const status: BlogStatusFilter =
    filters.status === "published" || filters.status === "draft" ? filters.status : "all";
  return {
    search: filters.search?.trim() || "",
    status,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
  };
}

export const adminKeys = {
  all: ["admin"] as const,
  stats: () => ["admin", "stats"] as const,
  ordersRoot: () => ["admin", "orders"] as const,
  orders: (filters: OrderFilters = {}) =>
    ["admin", "orders", normalizeOrderFilters(filters)] as const,
  cancellationsRoot: () => ["admin", "cancellations"] as const,
  cancellations: (filters: CancellationFilters = {}) =>
    ["admin", "cancellations", normalizeCancellationFilters(filters)] as const,
  productsRoot: () => ["admin", "products"] as const,
  products: (filters: ProductFilters = {}) =>
    ["admin", "products", normalizeProductFilters(filters)] as const,
  blogsRoot: () => ["admin", "blogs"] as const,
  blogs: (filters: BlogFilters = {}) =>
    ["admin", "blogs", normalizeBlogFilters(filters)] as const,
  usersRoot: () => ["admin", "users"] as const,
  users: (filters: UserFilters = {}) =>
    ["admin", "users", normalizeUserFilters(filters)] as const,
};

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

export const adminStatsQueryOptions = () =>
  queryOptions({
    queryKey: adminKeys.stats(),
    queryFn: () => fetchJson<AdminStats>("/api/admin/stats"),
    staleTime: 30 * 1000,
  });

export const adminOrdersQueryOptions = (filters: OrderFilters = {}) => {
  const normalized = normalizeOrderFilters(filters);
  const params = new URLSearchParams({
    search: normalized.search,
    fulfillment: normalized.fulfillment,
    page: String(normalized.page),
    limit: String(normalized.limit),
  });
  return queryOptions({
    queryKey: adminKeys.orders(normalized),
    queryFn: () => fetchJson<AdminOrdersResponse>(`/api/admin/orders?${params.toString()}`),
    staleTime: 15 * 1000,
  });
};

export const adminCancellationsQueryOptions = (filters: CancellationFilters = {}) => {
  const normalized = normalizeCancellationFilters(filters);
  const params = new URLSearchParams({
    search: normalized.search,
    filter: normalized.filter,
    page: String(normalized.page),
    limit: String(normalized.limit),
  });
  return queryOptions({
    queryKey: adminKeys.cancellations(normalized),
    queryFn: () =>
      fetchJson<AdminOrdersResponse>(`/api/admin/cancellations?${params.toString()}`),
    staleTime: 15 * 1000,
  });
};

export const adminProductsQueryOptions = (filters: ProductFilters = {}) => {
  const normalized = normalizeProductFilters(filters);
  const params = new URLSearchParams({
    search: normalized.search,
    page: String(normalized.page),
    limit: String(normalized.limit),
  });
  return queryOptions({
    queryKey: adminKeys.products(normalized),
    queryFn: () => fetchJson<AdminProductsResponse>(`/api/admin/products?${params.toString()}`),
    staleTime: 20 * 1000,
  });
};

export const adminUsersQueryOptions = (filters: UserFilters = {}) => {
  const normalized = normalizeUserFilters(filters);
  const params = new URLSearchParams({
    search: normalized.search,
    role: normalized.role,
    provider: normalized.provider,
    status: normalized.status,
    page: String(normalized.page),
    limit: String(normalized.limit),
  });
  return queryOptions({
    queryKey: adminKeys.users(normalized),
    queryFn: () => fetchJson<AdminUsersResponse>(`/api/admin/users?${params.toString()}`),
    staleTime: 20 * 1000,
  });
};

export const adminBlogsQueryOptions = (filters: BlogFilters = {}) => {
  const normalized = normalizeBlogFilters(filters);
  const params = new URLSearchParams({
    search: normalized.search,
    status: normalized.status,
    page: String(normalized.page),
    limit: String(normalized.limit),
  });
  return queryOptions({
    queryKey: adminKeys.blogs(normalized),
    queryFn: () => fetchJson<AdminBlogsResponse>(`/api/admin/blogs?${params.toString()}`),
    staleTime: 20 * 1000,
  });
};

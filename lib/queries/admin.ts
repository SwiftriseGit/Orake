import { queryOptions } from "@tanstack/react-query";
import type { AdminStats } from "@/lib/data/admin-stats";
import type { AdminOrder, OrderFilters, TodayLabelSummary } from "@/lib/data/admin-orders";
import {
  normalizeCancellationFilterValue,
  normalizeFulfillmentFilter,
  normalizeOrderDateRange,
  type CancellationFilters,
} from "@/lib/order-state";
import type { AdminProduct, ProductFilters } from "@/lib/data/admin-products";
import type { AdminUser, UserFilters, UserStatusFilter } from "@/lib/data/admin-users";
import type { AdminBlog, BlogFilters, BlogStatusFilter } from "@/lib/data/admin-blogs";
import type { NewUserOfferDTO } from "@/lib/offer-utils";

export interface AdminOrdersResponse {
  orders: AdminOrder[];
  total: number;
  totalPages: number;
  page: number;
}

export interface AdminOrderDetailResponse {
  order: AdminOrder;
  labelEligibility: {
    eligible: boolean;
    reason: string | null;
  };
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

export interface AdminOfferResponse {
  offer: NewUserOfferDTO;
}

export function normalizeOrderFilters(filters: OrderFilters = {}) {
  const page = Number(filters.page);
  const limit = Number(filters.limit);
  const { dateFrom, dateTo } = normalizeOrderDateRange(filters.dateFrom, filters.dateTo);
  return {
    search: filters.search?.trim() || "",
    fulfillment: normalizeFulfillmentFilter(filters.fulfillment),
    dateFrom,
    dateTo,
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
  orderDetail: (id: string) => ["admin", "orders", "detail", id] as const,
  todayLabelsSummary: () => ["admin", "orders", "labels-summary"] as const,
  cancellationsRoot: () => ["admin", "cancellations"] as const,
  cancellations: (filters: CancellationFilters = {}) =>
    ["admin", "cancellations", normalizeCancellationFilters(filters)] as const,
  productsRoot: () => ["admin", "products"] as const,
  products: (filters: ProductFilters = {}) =>
    ["admin", "products", normalizeProductFilters(filters)] as const,
  blogsRoot: () => ["admin", "blogs"] as const,
  blogs: (filters: BlogFilters = {}) =>
    ["admin", "blogs", normalizeBlogFilters(filters)] as const,
  offer: () => ["admin", "offer"] as const,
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
  if (normalized.dateFrom) params.set("dateFrom", normalized.dateFrom);
  if (normalized.dateTo) params.set("dateTo", normalized.dateTo);
  return queryOptions({
    queryKey: adminKeys.orders(normalized),
    queryFn: () => fetchJson<AdminOrdersResponse>(`/api/admin/orders?${params.toString()}`),
    staleTime: 15 * 1000,
  });
};

export const adminOrderDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: adminKeys.orderDetail(id),
    queryFn: () =>
      fetchJson<AdminOrderDetailResponse>(`/api/admin/orders/${encodeURIComponent(id)}`),
    staleTime: 0,
    enabled: Boolean(id),
  });

export const adminTodayLabelsSummaryQueryOptions = () =>
  queryOptions({
    queryKey: adminKeys.todayLabelsSummary(),
    queryFn: () => fetchJson<TodayLabelSummary>("/api/admin/orders/labels/summary"),
    staleTime: 10 * 1000,
    refetchOnWindowFocus: true,
  });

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

export const adminOfferQueryOptions = () =>
  queryOptions({
    queryKey: adminKeys.offer(),
    queryFn: () => fetchJson<AdminOfferResponse>("/api/admin/offers"),
    staleTime: 20 * 1000,
  });

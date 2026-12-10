import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { isAdminRole, isSuperAdminRole } from "@/lib/roles";

/**
 * Get the current Better Auth session from server-side API routes.
 * Returns the session object or null if not authenticated.
 */
export async function getSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if ((session?.user as any)?.isDelete || (session?.user as any)?.isBlocked) {
    return null;
  }

  return session;
}

/**
 * Return the active session if the user has role "admin" or "super_admin", otherwise null.
 */
export async function getAdminSession() {
  const session = await getSession();
  if (!session?.user || !isAdminRole((session.user as any).role)) {
    return null;
  }
  return session;
}

/**
 * Return the active session only if the user has role === "super_admin", otherwise null.
 */
export async function getSuperAdminSession() {
  const session = await getSession();
  if (!session?.user || !isSuperAdminRole((session.user as any).role)) {
    return null;
  }
  return session;
}

/**
 * Ensure the caller has an active session with role "admin" or "super_admin".
 */
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) {
    throw new Error("Unauthorized: Admin access required");
  }
  return session;
}

/**
 * Ensure the caller has an active session with role === "super_admin".
 */
export async function requireSuperAdmin() {
  const session = await getSuperAdminSession();
  if (!session) {
    throw new Error("Unauthorized: Super Admin access required");
  }
  return session;
}

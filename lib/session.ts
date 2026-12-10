import { auth } from "@/lib/auth";
import { headers } from "next/headers";

/**
 * Get the current Better Auth session from server-side API routes.
 * Returns the session object or null if not authenticated.
 */
export async function getSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  
  if (session?.user?.isDelete) {
    return null;
  }
  
  return session;
}

/**
 * Ensure the caller has an active session with role === "admin".
 */
export async function requireAdmin() {
  const session = await getSession();
  if (!session?.user || (session.user as any).role !== "admin") {
    throw new Error("Unauthorized: Admin access required");
  }
  return session;
}

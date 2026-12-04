import { neon } from "@neondatabase/serverless";
import { cookies } from "next/headers";
import { memberRole } from "./membership";

// Kept at this boundary so route tests can provide an authenticated session.
export const authAccess = {
  async role(_request?: Request): Promise<"editor" | "viewer" | null> {
    if (!process.env.NEON_AUTH_BASE_URL) return null;
    // Establish request-time rendering before the SDK reads its cookies.
    await cookies();
    const { neonAuth } = await import("./server");
    const { data: session, error } = await neonAuth().getSession();
    if (error || !session?.user) return null;
    if (!process.env.DATABASE_URL) throw Error("Database is not configured.");
    const sql = neon(process.env.DATABASE_URL);
    return memberRole(session.user, (text, params) => sql.query(text, params));
  },
};

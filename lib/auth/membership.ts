import type { Query } from "../postgres-storage";

export const membershipSchema = `CREATE TABLE IF NOT EXISTS mind_tree_members (
  email text PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('editor', 'viewer'))
)`;

export async function memberRole(
  user: { email: string; emailVerified: boolean } | null | undefined,
  query: Query,
): Promise<"editor" | "viewer" | null> {
  if (!user?.emailVerified) return null;
  const [member] = await query("SELECT role FROM mind_tree_members WHERE email = $1", [user.email.toLowerCase()]);
  return member?.role === "editor" || member?.role === "viewer" ? member.role : null;
}

import { loadEnvConfig } from "@next/env";
import { neon } from "@neondatabase/serverless";
import { membershipSchema } from "../lib/auth/membership";

async function main() {
  loadEnvConfig(process.cwd());
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error("Supply the owner's email address.");
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL is required.");
  const sql = neon(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL);
  await sql.query(membershipSchema);
  await sql.query("INSERT INTO mind_tree_members (email, role) VALUES ($1, 'editor') ON CONFLICT (email) DO NOTHING", [email]);
  console.log("Owner membership configured. Account provisioning is managed through Neon Auth; public sign-up is disabled.");
}
main().catch(() => { console.error("Auth setup failed. Check the database connection and owner email."); process.exitCode = 1; });

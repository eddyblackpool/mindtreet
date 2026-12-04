import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { validMap, type MindMap } from "./model";

type Row = { id: string; map: MindMap; revision: string; updated_at: string };
export type Query = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
export const schema = `CREATE TABLE IF NOT EXISTS mind_tree_projects (
  id text PRIMARY KEY,
  map jsonb NOT NULL,
  revision text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
)`;

export function postgresStorage(query: Query) {
  function decode(row: Record<string, unknown>) {
    if (!validMap(row.map)) throw Error("Invalid database map.");
    const record = row as Row;
    return { map: record.map, revision: `"${record.revision}"`, updatedAt: new Date(record.updated_at).toISOString(), mode: "shared" as const };
  }
  return {
    async setup() { await query(schema); },
    async read(id: string) {
      const [row] = await query("SELECT * FROM mind_tree_projects WHERE id = $1", [id]);
      if (!row) throw Error("Project not found. Run the database migration first.");
      return decode(row);
    },
    async write(id: string, map: MindMap, revision?: string | null) {
      if (!validMap(map)) throw Error("Invalid map.");
      if (!revision) return null;
      const next = randomUUID();
      const rows = revision === "seed"
        ? await query(`INSERT INTO mind_tree_projects (id, map, revision) VALUES ($1, $2::jsonb, $3)
            ON CONFLICT (id) DO NOTHING RETURNING *`, [id, JSON.stringify(map), next])
        : await query(`UPDATE mind_tree_projects SET map = $2::jsonb, revision = $3, updated_at = now()
            WHERE id = $1 AND revision = $4 RETURNING *`, [id, JSON.stringify(map), next, revision.replace(/^"|"$/g, "")]);
      return rows[0] ? decode(rows[0]) : null;
    },
    async list() {
      const rows = await query("SELECT * FROM mind_tree_projects ORDER BY id");
      return rows.map((row) => {
        const { map, updatedAt } = decode(row);
        return { id: String(row.id), title: map.title, updatedAt, branches: map.branches.filter((branch) => !branch.archived).length };
      });
    },
  };
}
export function database() {
  if (!process.env.DATABASE_URL) throw Error("DATABASE_URL is not configured.");
  const sql = neon(process.env.DATABASE_URL);
  return postgresStorage((text, params) => sql.query(text, params));
}

import { loadEnvConfig } from "@next/env";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { database } from "../lib/postgres-storage";
import { listLegacyProjects, readLegacyMapStorage } from "../lib/map-storage";

async function main() {
  loadEnvConfig(process.cwd());
  const source = process.argv.includes("--source=blob") ? "blob" : "local";
  if (source === "blob") {
    const env = parseEnv(await readFile(".vercel/production.env", "utf8"));
    process.env.BLOB_READ_WRITE_TOKEN ||= env.BLOB_READ_WRITE_TOKEN;
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw Error("Blob credentials are missing.");
    process.env.VERCEL = "1";
  } else delete process.env.VERCEL;
  const projects = await listLegacyProjects();
  const snapshots = await Promise.all(projects.map(async ({ id }) => ({ id, ...await readLegacyMapStorage(id) })));
  const folder = `data/backups/neon-${source}-${Date.now()}`;
  await mkdir(folder, { recursive: true });
  for (const snapshot of snapshots) await writeFile(`${folder}/${snapshot.id}.json`, JSON.stringify(snapshot, null, 2));
  console.log(`Backed up ${snapshots.length} ${source} projects to ${folder}.`);
  const db = database();
  await db.setup();
  const existing = new Set((await db.list()).map((project) => project.id));
  for (const snapshot of snapshots) {
    let id = snapshot.id;
    if (existing.has(id)) {
      if (isDeepStrictEqual((await db.read(id)).map, snapshot.map)) {
        console.log(`Already migrated: ${id}`);
        continue;
      }
      if (!process.argv.includes("--preserve-conflicts")) throw Error(`Project ${id} already exists with different data. Use --preserve-conflicts to import a separate copy.`);
      const hex = createHash("sha256").update(`${source}:${id}`).digest("hex");
      id = `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
      if (existing.has(id)) {
        if (isDeepStrictEqual((await db.read(id)).map, snapshot.map)) { console.log(`Already migrated separate copy: ${id}`); continue; }
        throw Error(`The separate copy ${id} has changed. No data was overwritten.`);
      }
      console.log(`Preserving different ${source} version as a separate project: ${id}`);
    }
    const saved = await db.write(id, snapshot.map, "seed");
    if (!saved) throw Error(`Project ${id} was created elsewhere. No data was overwritten.`);
    if (!isDeepStrictEqual((await db.read(id)).map, snapshot.map)) throw Error(`Verification failed for ${id}.`);
    existing.add(id);
    console.log(`Migrated and verified: ${id}`);
  }
  console.log("Migration complete. Original storage was kept intact.");
}
main().catch(() => { console.error("Migration failed. Original data and backups are intact. Check database access and source configuration, or existing project conflicts."); process.exitCode = 1; });

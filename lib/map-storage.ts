import {
  readFile,
  writeFile,
  rename,
  mkdir,
  stat,
  readdir,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  get,
  list,
  put,
  BlobNotFoundError,
  BlobPreconditionFailedError,
} from "@vercel/blob";
import { validMap, type MindMap } from "./model";
import { database } from "./postgres-storage";
const directory = path.join(process.cwd(), "data");
const file = path.join(directory, "mind-tree.json");
export const SHARED_MAP_PATH = "mind-tree/avora8.json";
// Private GET responses can carry weak HTTP ETags; Blob writes require the strong revision.
export const blobRevision = (etag: string) => etag.replace(/^W\//, "");
export class MapConflictError extends Error {
  constructor() {
    super(
      "A newer version of this map was saved. Export your current edits, then reload before continuing.",
    );
  }
}
export class StorageSetupError extends Error {
  constructor() {
    super("Shared JSON storage is not configured yet.");
  }
}
let queue: Promise<unknown> = Promise.resolve();
function hash(raw: string) {
  return `"${createHash("sha256").update(raw).digest("hex")}"`;
}
export function validProjectId(id: string) {
  return (
    id === "default" ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
  );
}
function projectLocation(id: string) {
  if (!validProjectId(id)) throw Error("Invalid project.");
  return {
    file:
      id === "default" ? file : path.join(directory, "projects", `${id}.json`),
    blob: id === "default" ? SHARED_MAP_PATH : `mind-tree/projects/${id}.json`,
  };
}
export async function readMapStorage(projectId = "default"): Promise<{
  map: MindMap;
  revision: string;
  updatedAt: string | null;
  mode: "file" | "shared";
}> {
  projectLocation(projectId);
  if (process.env.DATABASE_URL) return database().read(projectId);
  return readLegacyMapStorage(projectId);
}
export async function readLegacyMapStorage(projectId = "default"): Promise<{
  map: MindMap; revision: string; updatedAt: string | null; mode: "file" | "shared";
}> {
  const location = projectLocation(projectId);
  if (process.env.VERCEL) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new StorageSetupError();
    let result;
    try {
      result = await get(location.blob, {
        access: "private",
        useCache: false,
      });
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
    if (result && result.statusCode === 200) {
      const document = await new Response(result.stream).json();
      if (!validMap(document.map))
        throw Error("The shared map has an invalid format.");
      return {
        map: document.map,
        revision: blobRevision(result.blob.etag),
        updatedAt:
          typeof document.updatedAt === "string" ? document.updatedAt : null,
        mode: "shared",
      };
    }
    if (projectId !== "default") throw Error("Project not found.");
    const seed = JSON.parse(await readFile(location.file, "utf8"));
    if (!validMap(seed)) throw Error("Invalid map seed.");
    return { map: seed, revision: "seed", updatedAt: null, mode: "shared" };
  }
  const raw = await readFile(location.file, "utf8");
  const map: unknown = JSON.parse(raw);
  if (!validMap(map)) throw Error("Invalid map file.");
  return {
    map,
    revision: hash(raw),
    updatedAt: (await stat(location.file)).mtime.toISOString(),
    mode: "file",
  };
}
export async function writeMapStorage(
  map: MindMap,
  revision?: string | null,
  projectId = "default",
) {
  const location = projectLocation(projectId);
  const updatedAt = new Date().toISOString();
  if (process.env.DATABASE_URL) {
    const saved = await database().write(projectId, map, revision);
    if (!saved) throw new MapConflictError();
    return { revision: saved.revision, updatedAt: saved.updatedAt };
  }
  if (process.env.VERCEL) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new StorageSetupError();
    if (!revision) throw new MapConflictError();
    try {
      const blob = await put(
        location.blob,
        JSON.stringify({ version: 1, updatedAt, map }),
        {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: revision !== "seed",
          ...(revision !== "seed" ? { ifMatch: blobRevision(revision) } : {}),
          contentType: "application/json",
          cacheControlMaxAge: 60,
        },
      );
      return { revision: blob.etag, updatedAt };
    } catch (error) {
      if (
        error instanceof BlobPreconditionFailedError ||
        (error instanceof Error && /already exists/i.test(error.message))
      )
        throw new MapConflictError();
      throw error;
    }
  }
  const operation = queue
    .catch(() => {})
    .then(async () => {
      if (revision && revision !== "seed") {
        const raw = await readFile(location.file, "utf8");
        if (hash(raw) !== revision) throw new MapConflictError();
      }
      await mkdir(path.dirname(location.file), { recursive: true });
      const temp = `${location.file}.${crypto.randomUUID()}.tmp`;
      const raw = JSON.stringify(map, null, 2) + "\n";
      await writeFile(temp, raw);
      await rename(temp, location.file);
      return { revision: hash(raw), updatedAt };
    });
  queue = operation;
  return operation;
}

export async function listProjects() {
  if (process.env.DATABASE_URL) return database().list();
  return listLegacyProjects();
}
export async function listLegacyProjects() {
  const ids = ["default"];
  if (process.env.VERCEL) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) throw new StorageSetupError();
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: "mind-tree/projects/", cursor });
      for (const blob of page.blobs) {
        const id = blob.pathname
          .slice("mind-tree/projects/".length)
          .replace(/\.json$/, "");
        if (validProjectId(id)) ids.push(id);
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  } else {
    try {
      for (const name of await readdir(path.join(directory, "projects"))) {
        const id = name.replace(/\.json$/, "");
        if (name.endsWith(".json") && validProjectId(id)) ids.push(id);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return Promise.all(
    ids.map(async (id) => {
      const { map, updatedAt } = await readLegacyMapStorage(id);
      return {
        id,
        title: map.title,
        updatedAt,
        branches: map.branches.filter((b) => !b.archived).length,
      };
    }),
  );
}

import { validMap, type MindMap } from "./model";
export type StorageMode = "file" | "browser" | "shared";
export const MAP_STORAGE_KEY = "mind-tree:map:v1";
type JsonStorage = Pick<Storage, "getItem" | "setItem">;
type Options = { fetcher?: typeof fetch; storage?: JsonStorage; projectId?: string };
export async function loadMap(
  options: Options = {},
): Promise<{ map: MindMap; mode: StorageMode; revision?: string }> {
  const response = await (options.fetcher ?? fetch)(options.projectId ? `/api/map?project=${encodeURIComponent(options.projectId)}` : "/api/map", {
    cache: "no-store",
  });
  if (!response.ok) throw Error("Unable to open your map. Please try again.");
  const header = response.headers.get("X-Mind-Tree-Storage");
  const mode: StorageMode =
    header === "shared" ? "shared" : header === "browser" ? "browser" : "file";
  const revision = mapRevision(response);
  const seed: unknown = await response.json();
  if (!validMap(seed)) throw Error("The map file has an invalid format.");
  if (mode !== "browser") return { map: seed, mode, revision };
  const storage = options.storage ?? window.localStorage;
  const saved = storage.getItem(MAP_STORAGE_KEY);
  if (saved !== null) {
    let map: unknown;
    try {
      map = JSON.parse(saved);
    } catch {
      throw Error(
        "Your browser’s saved map is unreadable. It has been kept intact.",
      );
    }
    if (!validMap(map))
      throw Error(
        "Your browser’s saved map has an invalid format. It has been kept intact.",
      );
    return { map, mode };
  }
  storage.setItem(MAP_STORAGE_KEY, JSON.stringify(seed));
  return { map: seed, mode };
}
export async function saveMap(
  map: MindMap,
  mode: StorageMode,
  options: Options & {
    keepalive?: boolean;
    signal?: AbortSignal;
    revision?: string;
  } = {},
) {
  if (mode === "browser") {
    (options.storage ?? window.localStorage).setItem(
      MAP_STORAGE_KEY,
      JSON.stringify(map),
    );
    return { revision: undefined };
  }
  const response = await (options.fetcher ?? fetch)(options.projectId ? `/api/map?project=${encodeURIComponent(options.projectId)}` : "/api/map", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...(options.revision ? { "X-Mind-Tree-Revision": options.revision } : {}),
    },
    body: JSON.stringify(map),
    keepalive: options.keepalive,
    signal: options.signal,
  });
  if (!response.ok) {
    if (response.status === 409)
      throw Error(
        "A newer version was saved elsewhere. Export your edits, then reload this page before continuing.",
      );
    const detail = await response.json().catch(() => null);
    throw Error(
      typeof detail?.error === "string"
        ? `Could not save your map. ${detail.error}`
        : "Could not save your map.",
    );
  }
  return { revision: mapRevision(response) };
}

// HTTP caches can rewrite ETags. Keep the storage revision independent of them.
function mapRevision(response: Response) {
  return response.headers.get("X-Mind-Tree-Revision") ?? response.headers.get("etag") ?? undefined;
}

// Autosave and pagehide must share the same revision and never write concurrently.
export function createMapSaver(initial: MindMap, revision: string | undefined, mode: StorageMode, options: Options = {}) {
  let savedMap = initial;
  let queue = Promise.resolve();
  return (map: MindMap, keepalive = false) => {
    const operation = queue.then(async () => {
      if (map === savedMap) return;
      const saved = await saveMap(map, mode, { ...options, revision, keepalive });
      revision = saved.revision;
      savedMap = map;
    });
    queue = operation.catch(() => {});
    return operation;
  };
}

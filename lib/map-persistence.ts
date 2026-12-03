import { validMap, type MindMap } from "./model";
export type StorageMode = "file" | "browser";
export const MAP_STORAGE_KEY = "mind-tree:map:v1";
type JsonStorage = Pick<Storage, "getItem" | "setItem">;
type Options = { fetcher?: typeof fetch; storage?: JsonStorage };
export async function loadMap(
  options: Options = {},
): Promise<{ map: MindMap; mode: StorageMode }> {
  const response = await (options.fetcher ?? fetch)("/api/map", {
    cache: "no-store",
  });
  if (!response.ok) throw Error("Unable to open your map. Please try again.");
  const mode =
    response.headers.get("X-Mind-Tree-Storage") === "browser"
      ? "browser"
      : "file";
  const seed: unknown = await response.json();
  if (!validMap(seed)) throw Error("The map file has an invalid format.");
  if (mode === "file") return { map: seed, mode };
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
  options: Options & { keepalive?: boolean; signal?: AbortSignal } = {},
) {
  if (mode === "browser") {
    (options.storage ?? window.localStorage).setItem(
      MAP_STORAGE_KEY,
      JSON.stringify(map),
    );
    return;
  }
  const response = await (options.fetcher ?? fetch)("/api/map", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(map),
    keepalive: options.keepalive,
    signal: options.signal,
  });
  if (!response.ok) throw Error("Could not save your map.");
}

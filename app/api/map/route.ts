import { validMap } from "@/lib/model";
import { requestRole, sameOrigin } from "@/lib/access";
import {
  readMapStorage,
  writeMapStorage,
  MapConflictError,
  StorageSetupError,
  validProjectId,
} from "@/lib/map-storage";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request?: Request) {
  if ((await requestRole(request)) !== "editor")
    return Response.json({ error: "Editor access required." }, { status: 401 });
  const projectId = request ? new URL(request.url).searchParams.get("project") ?? "default" : "default";
  if (!validProjectId(projectId)) return Response.json({ error: "Invalid project." }, { status: 400 });
  try {
    const stored = await readMapStorage(projectId);
    return Response.json(stored.map, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Mind-Tree-Storage": stored.mode,
        "X-Mind-Tree-Revision": stored.revision,
        ETag: stored.revision,
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof StorageSetupError
            ? error.message
            : "Could not open the project map.",
      },
      { status: 503 },
    );
  }
}
export async function PUT(request: Request) {
  if ((await requestRole(request)) !== "editor")
    return Response.json({ error: "Editor access required." }, { status: 403 });
  if (!sameOrigin(request))
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  const projectId = new URL(request.url).searchParams.get("project") ?? "default";
  if (!validProjectId(projectId)) return Response.json({ error: "Invalid project." }, { status: 400 });
  try {
    const raw = await request.text();
    if (raw.length > 1_000_000)
      return Response.json({ error: "Map is too large." }, { status: 413 });
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Invalid JSON." }, { status: 400 });
    }
    if (!validMap(data))
      return Response.json({ error: "Invalid map format." }, { status: 400 });
    const saved = await writeMapStorage(data, request.headers.get("X-Mind-Tree-Revision") ?? request.headers.get("if-match"), projectId);
    return Response.json(
      { saved: true, updatedAt: saved.updatedAt },
      { headers: { "X-Mind-Tree-Revision": saved.revision, ETag: saved.revision, "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof MapConflictError ||
          error instanceof StorageSetupError
            ? error.message
            : "Could not save the project map.",
      },
      { status: error instanceof MapConflictError ? 409 : 503 },
    );
  }
}

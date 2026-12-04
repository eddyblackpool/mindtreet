import { requestRole, requestSharedProject } from "@/lib/access";
import { readMapStorage, validProjectId } from "@/lib/map-storage";
import { progressSnapshot } from "@/lib/progress";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const role = await requestRole(request);
  if (!role && !requestSharedProject(request))
    return Response.json({ error: "View access required." }, { status: 401 });
  const project = new URL(request.url).searchParams.get("project") ?? "default";
  if (!validProjectId(project)) return Response.json({ error: "Invalid project." }, { status: 400 });
  if (role !== "editor" && requestSharedProject(request) !== project)
    return Response.json({ error: "Project access required." }, { status: 403 });
  try {
    const stored = await readMapStorage(project);
    return Response.json(progressSnapshot(stored.map, stored.updatedAt), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(
      { error: "Progress is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}

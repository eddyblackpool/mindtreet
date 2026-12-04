import { readMapStorage, validProjectId } from "@/lib/map-storage";
import { createProjectShare, requestRole } from "@/lib/access";
export async function GET(request: Request) {
  if ((await requestRole(request)) !== "editor")
    return Response.json({ error: "Editor access required." }, { status: 403 });
  const project = new URL(request.url).searchParams.get("project") ?? "default";
  if (!validProjectId(project)) return Response.json({ error: "Invalid project." }, { status: 400 });
  try {
    await readMapStorage(project);
    const token = createProjectShare(project);
    return Response.json({ path: `/share?token=${encodeURIComponent(token)}` }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json({ error: "Could not generate a share link for this project." }, { status: 503 });
  }
}

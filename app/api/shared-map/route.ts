import { requestSharedProject } from "@/lib/access";
import { readMapStorage } from "@/lib/map-storage";
import { sharedMap } from "@/lib/shared-map";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const project = new URL(request.url).searchParams.get("project") ?? "default";
  if (requestSharedProject(request) !== project)
    return Response.json({ error: "This link only grants access to its shared project." }, { status: 403 });
  try {
    return Response.json(sharedMap((await readMapStorage(project)).map), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load this project." }, { status: 503 });
  }
}

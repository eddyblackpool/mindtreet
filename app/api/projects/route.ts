import { requestRole, sameOrigin } from "@/lib/access";
import { listProjects, writeMapStorage } from "@/lib/map-storage";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  if ((await requestRole(request)) !== "editor") return Response.json({ error: "Editor access required." }, { status: 403 });
  try {
    return Response.json(await listProjects(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load projects." }, { status: 503 });
  }
}
export async function POST(request: Request) {
  if ((await requestRole(request)) !== "editor") return Response.json({ error: "Editor access required." }, { status: 403 });
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { title } = await request.json();
    if (typeof title !== "string" || !title.trim() || title.length > 160)
      return Response.json({ error: "Enter a project name (up to 160 characters)." }, { status: 400 });
    const id = crypto.randomUUID();
    await writeMapStorage({ title: title.trim(), branches: [], notes: [], rootPosition: { x: 540, y: 300 } }, "seed", id);
    return Response.json({ id, title: title.trim() }, { status: 201 });
  } catch {
    return Response.json({ error: "Could not create project. Please try again." }, { status: 503 });
  }
}

import { requestRole } from "@/lib/access";

export async function GET() {
  try {
    const role = await requestRole();
    if (!role) return Response.json({ error: "This account has not been granted access to this workspace." }, { status: 403 });
    return Response.json({ redirect: role === "editor" ? "/list" : "/progress" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Could not check workspace access. Please try again." }, { status: 503 });
  }
}

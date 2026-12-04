import { sharedProject, PROJECT_VIEW_COOKIE } from "@/lib/access";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") ?? "";
  const project = sharedProject(token);
  if (!project)
    return new Response(
      "This share link is invalid or has expired. Ask the project owner for a new link.",
      { status: 403 },
    );
  return new Response(null, {
    status: 303,
    headers: {
      Location: `${url.searchParams.get("view") === "progress" ? "/progress" : "/view"}?project=${encodeURIComponent(project)}`,
      "Set-Cookie": `${PROJECT_VIEW_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}${process.env.VERCEL ? "; Secure" : ""}`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

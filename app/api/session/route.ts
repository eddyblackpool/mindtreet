import { sameOrigin, SESSION_COOKIE, PROJECT_VIEW_COOKIE } from "@/lib/access";
import { neonAuth } from "@/lib/auth/server";

export async function DELETE(request: Request) {
  if (!sameOrigin(request))
    return Response.json({ error: "Invalid request." }, { status: 403 });
  try {
    if (process.env.NEON_AUTH_BASE_URL) {
      const { error } = await neonAuth().signOut();
      if (error) return Response.json({ error: "Could not sign out. Please try again." }, { status: 503 });
    }
  } catch {
    return Response.json({ error: "Could not sign out. Please try again." }, { status: 503 });
  }
  const response = Response.json({ redirect: "/" }, { headers: { "Cache-Control": "no-store" } });
  for (const name of [SESSION_COOKIE, PROJECT_VIEW_COOKIE]) {
    response.headers.append("Set-Cookie", `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.VERCEL ? "; Secure" : ""}`);
  }
  return response;
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request." }, { status: 403 });
  return Response.json({ error: "Sign in with your Neon Auth email and password." }, { status: 410 });
}

import { roleForKey, roleForCredentials, sessionCookie, sameOrigin, SESSION_COOKIE, PROJECT_VIEW_COOKIE } from "@/lib/access";

export async function DELETE(request: Request) {
  if (!sameOrigin(request))
    return Response.json({ error: "Invalid request." }, { status: 403 });
  const response = Response.json({ redirect: "/" }, {
    headers: { "Cache-Control": "no-store" },
  });
  for (const name of [SESSION_COOKIE, PROJECT_VIEW_COOKIE]) {
    response.headers.append("Set-Cookie", `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.VERCEL ? "; Secure" : ""}`);
  }
  return response;
}
export async function POST(request: Request) {
  if (!sameOrigin(request))
    return Response.json({ error: "Invalid request." }, { status: 403 });
  try {
    const body = await request.text();
    if (body.length > 1000)
      return Response.json({ error: "Invalid login request." }, { status: 400 });
    const { key, username, password } = JSON.parse(body);
    const role = typeof key === "string" ? roleForKey(key) : roleForCredentials(username, password);
    if (!role)
      return Response.json(
        { error: "Invalid username, password, or access key." },
        { status: 401 },
      );
    return Response.json(
      { redirect: role === "editor" ? "/list" : "/progress" },
      {
        headers: {
          "Set-Cookie": sessionCookie(role),
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return Response.json(
      { error: "Unable to open this project." },
      { status: 400 },
    );
  }
}

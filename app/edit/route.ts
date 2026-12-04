import { roleForKey, sessionCookie } from "@/lib/access";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const role = roleForKey(url.searchParams.get("key") ?? "");
  if (role !== "editor")
    return Response.redirect(new URL("/?access=invalid", url), 303);
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/list",
      "Set-Cookie": sessionCookie("editor"),
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

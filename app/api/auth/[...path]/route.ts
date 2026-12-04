import { neonAuth } from "@/lib/auth/server";

// Initialize at request time so builds do not need live service credentials.
const handle = async (request: Request, context: { params: Promise<{ path: string[] }> }) => {
  const { path } = await context.params;
  if (path[0] === "sign-up")
    return Response.json({ code: "SIGN_UP_DISABLED", message: "New account registration is disabled." }, { status: 403 });
  return neonAuth().handler()[request.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE"](request, context);
};
export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };

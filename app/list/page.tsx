import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionRole, SESSION_COOKIE } from "@/lib/access";
import MindTree from "@/components/mind-tree";
import AccessGate from "@/components/access-gate";

export default async function ListPage() {
  const role = sessionRole((await cookies()).get(SESSION_COOKIE)?.value);
  if (role === "viewer") redirect("/progress");
  if (!role) return <AccessGate />;
  return <MindTree initialView="List" />;
}

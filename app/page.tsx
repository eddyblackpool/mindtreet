import { redirect } from "next/navigation";
import { requestRole } from "@/lib/access";
import MindTree from "@/components/mind-tree";
import AccessGate from "@/components/access-gate";
export default async function Home() {
  const role = await requestRole();
  if (role === "viewer") redirect("/progress");
  if (!role) return <AccessGate />;
  return <MindTree />;
}

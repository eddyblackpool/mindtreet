import { cookies } from "next/headers";
import {
  sessionRole,
  SESSION_COOKIE,
  sharedProject,
  PROJECT_VIEW_COOKIE,
} from "@/lib/access";
import AccessGate from "@/components/access-gate";
import ProgressView from "@/components/progress-view";
export default async function Progress({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const project = (await searchParams).project ?? "default";
  const jar = await cookies();
  const role = sessionRole(jar.get(SESSION_COOKIE)?.value);
  const shared = sharedProject(jar.get(PROJECT_VIEW_COOKIE)?.value);
  if (role !== "editor" && shared !== project) return <AccessGate />;
  return <ProgressView project={project} showMap={shared === project} />;
}

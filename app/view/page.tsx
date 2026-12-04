import { cookies } from "next/headers";
import { sharedProject, PROJECT_VIEW_COOKIE } from "@/lib/access";
import SharedProjectView from "@/components/shared-project-view";
export default async function View({ searchParams }: { searchParams: Promise<{ project?: string; view?: string }> }) {
  const params = await searchParams;
  const project = params.project ?? "default";
  if (sharedProject((await cookies()).get(PROJECT_VIEW_COOKIE)?.value) !== project)
    return <main className="access-screen"><p>Open the project’s share link to view it.</p></main>;
  return <SharedProjectView project={project} view={params.view === "list" ? "list" : "map"} />;
}

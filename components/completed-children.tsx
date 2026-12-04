import { Check } from "lucide-react";
import { isTaskComplete, type Task } from "@/lib/model";

export function CompletedChildren({ children }: { children?: Task[] }) {
  if (!children?.length || !children.every(isTaskComplete)) return null;
  return <section className="completed-children" aria-label="Completed children">
    <h3>Completed children</h3>
    <CompletedList tasks={children} />
  </section>;
}

function CompletedList({ tasks }: { tasks: Task[] }) {
  return <ul>{tasks.map((task) => <li key={task.id}>
    <div><span className="shared-task-status done" role="img" aria-label="Completed"><Check size={15} strokeWidth={3} /></span><span>{task.title}</span></div>
    {!!task.children?.length && <CompletedList tasks={task.children} />}
  </li>)}</ul>;
}

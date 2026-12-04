import test from "node:test";
import assert from "node:assert/strict";
import { setTaskStatus, taskStatus, type MindMap, type TaskStatus } from "../lib/model";
import { sharedMap } from "../lib/shared-map";

test("status changes remain visible in the shared tree, including nested tasks", () => {
  const map: MindMap = {
    title: "Project", rootPosition: { x: 0, y: 0 }, notes: [],
    branches: [{ id: "branch", title: "Branch", color: "#123456", icon: "leaf", side: "right", position: { x: 0, y: 0 }, collapsed: false, archived: false,
      tasks: [{ id: "parent", title: "Parent", done: false, children: [{ id: "child", title: "Child", done: false }] }],
    }],
  };
  for (const status of ["blocked", "in-progress", "done", "todo"] satisfies TaskStatus[]) {
    setTaskStatus(map.branches[0].tasks[0], status);
    const visible = sharedMap(JSON.parse(JSON.stringify(map))).branches[0].tasks[0];
    assert.equal(taskStatus(visible), status);
    assert.equal(taskStatus(visible.children![0]), status);
  }
});

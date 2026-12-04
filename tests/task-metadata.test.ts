import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { countTasks, setTaskStatus, taskStatus, validMap, type Task } from "../lib/model";

test("task status updates nested completion and reopening preserves progress accuracy", () => {
  const parent: Task = { id: "parent", title: "Parent", done: false, children: [{ id: "child", title: "Child", done: false }] };
  setTaskStatus(parent, "done");
  assert.equal(taskStatus(parent), "done");
  assert.deepEqual(countTasks([parent]), { done: 1, total: 1 });
  setTaskStatus(parent, "blocked");
  assert.equal(taskStatus(parent), "blocked");
  assert.equal(taskStatus(parent.children![0]), "blocked");
  assert.deepEqual(countTasks([parent]), { done: 0, total: 1 });
  setTaskStatus(parent.children![0], "done");
  assert.equal(taskStatus(parent), "done");
});

test("metadata round-trips and malformed tags or statuses are rejected", async () => {
  const map = JSON.parse(await readFile(new URL("../data/mind-tree.json", import.meta.url), "utf8"));
  assert.ok(validMap(map));
  const task = map.branches[0].tasks[0];
  task.tags = ["Work", "Urgent"];
  task.status = "in-progress";
  assert.ok(validMap(JSON.parse(JSON.stringify(map))));
  Object.assign(task, { status: "invalid" });
  assert.equal(validMap(map), false);
  task.status = "todo";
  for (const tags of [[""], ["x".repeat(41)], Array(21).fill("tag"), [42]]) {
    task.tags = tags;
    assert.equal(validMap(map), false);
  }
});

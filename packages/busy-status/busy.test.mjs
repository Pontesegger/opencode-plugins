import assert from "node:assert/strict";
import { test } from "node:test";
import { isBusy } from "./busy.mjs";

function fixture() {
  const sessions = {
    root: { id: "root", location: { directory: "/root" } },
    child: { id: "child", parentID: "root", location: { directory: "/child" } },
    grandchild: { id: "grandchild", parentID: "child" },
    sibling: { id: "sibling", parentID: "root" },
    other: { id: "other" },
  };
  const statuses = {};
  const jobs = [];
  const locations = [];
  const data = {
    session: {
      family: () => Object.keys(sessions),
      get: (id) => sessions[id],
      status: (id) => statuses[id] ?? "idle",
    },
    shell: { list: (location) => {
      locations.push(location.directory);
      return jobs.filter((job) => job.directory === location.directory);
    } },
    location: { default: () => ({ directory: "/default" }) },
  };
  return { sessions, statuses, jobs, locations, data };
}

test("running main sessions and nested descendants keep the scanner visible", () => {
  const { data, statuses } = fixture();
  assert.equal(isBusy("root", data), false);
  for (const id of ["root", "child", "grandchild"]) {
    statuses[id] = "running";
    assert.equal(isBusy("root", data), true, id);
    statuses[id] = "idle";
    assert.equal(isBusy("root", data), false, `${id} finished`);
  }
});

test("parents, siblings, unrelated sessions and archived subtrees do not count", () => {
  const { data, statuses, sessions } = fixture();
  statuses.root = statuses.sibling = statuses.other = "running";
  assert.equal(isBusy("child", data), false);
  statuses.root = statuses.sibling = "idle";
  sessions.child.time = { archived: 123 };
  statuses.child = statuses.grandchild = "running";
  assert.equal(isBusy("root", data), false);
});

test("shells belong to their session, including descendants in other locations", () => {
  const { data, jobs, locations } = fixture();
  for (const [owner, directory] of [["root", "/root"], ["child", "/child"], ["grandchild", "/fallback"]]) {
    const job = { status: "running", metadata: { sessionID: owner }, directory };
    jobs.push(job);
    assert.equal(isBusy("root", data, { directory: "/fallback" }), true, owner);
    assert.ok(locations.includes(directory));
    for (const status of ["exited", "killed", "timeout"]) {
      job.status = status;
      assert.equal(isBusy("root", data, { directory: "/fallback" }), false, status);
    }
    jobs.pop();
  }
  jobs.push({ status: "running", metadata: { sessionID: "sibling" }, directory: "/child" });
  jobs.push({ status: "running", metadata: {}, directory: "/child" });
  assert.equal(isBusy("child", data), false, "Ignore sibling and unowned shells");
});

test("the last outstanding work owns visibility, not the last completion event", () => {
  const { data, jobs, statuses } = fixture();
  statuses.child = statuses.grandchild = "running";
  jobs.push({ status: "running", metadata: { sessionID: "root" }, directory: "/root" });
  statuses.child = "idle";
  assert.equal(isBusy("root", data), true);
  statuses.grandchild = "idle";
  assert.equal(isBusy("root", data), true);
  jobs[0].status = "exited";
  assert.equal(isBusy("root", data), false);
});

test("missing sessions, cyclic ancestry and an absent prompt are safe", () => {
  const { data, sessions, statuses, jobs } = fixture();
  sessions.loop = { id: "loop", parentID: "loop" };
  sessions.orphan = { id: "orphan", parentID: "missing" };
  statuses.loop = statuses.orphan = "running";
  assert.equal(isBusy(undefined, data), false);
  assert.equal(isBusy("root", data), false);
  assert.equal(isBusy("missing", data), true, "Known descendants still belong to an uncached parent");
  assert.equal(isBusy("unknown", data), false);
  jobs.push({ status: "running", metadata: { sessionID: "unknown" }, directory: "/default" });
  assert.equal(isBusy("unknown", data), true, "Default location supports an uncached owner");
});

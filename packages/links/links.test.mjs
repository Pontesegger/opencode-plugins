import assert from "node:assert/strict";
import { test } from "node:test";
import { createLinks, normalizeLink, tooltipPlacement } from "./links.mjs";

const memory = () => {
  const values = new Map();
  return {
    get: async (key) => structuredClone(values.get(key)),
    set: async (key, value) => { values.set(key, structuredClone(value)); },
  };
};

test("labels are short, nonempty, plain text, and counted as Unicode code points", () => {
  const link = (label) => normalizeLink({ url: "https://example.com", label });
  assert.equal(link("  API   docs  ").label, "API docs");
  assert.equal(link("a".repeat(30)).label.length, 30);
  assert.equal(link("😀".repeat(30)).label, "😀".repeat(30));
  for (const label of ["", "   ", "a".repeat(31), "😀".repeat(31), "bad\x1b[31m", "bad\u202etext"]) {
    assert.throws(() => link(label), /1–30 characters/);
  }
});

test("only absolute HTTP(S) URLs without credentials or control characters are accepted", () => {
  assert.equal(normalizeLink({ url: " HTTPS://EXAMPLE.COM ", label: "Docs" }).url, "https://example.com/");
  assert.equal(normalizeLink({ url: "http://localhost:3000/preview?q=1#test", label: "Preview" }).url,
    "http://localhost:3000/preview?q=1#test");
  for (const url of ["/relative", "not a URL", "javascript:alert(1)", "data:text/plain,test", "file:///etc/passwd", "ftp://example.com", "https://user:pass@example.com", "https://example.com/\npath", "https://example.com/\x1b"]) {
    assert.throws(() => normalizeLink({ url, label: "Bad" }));
  }
  for (const input of [null, {}, { url: 3, label: "Bad" }, { url: "https://example.com", label: false }]) {
    assert.throws(() => normalizeLink(input));
  }
});

test("optional hover descriptions are validated without changing the short label", () => {
  const link = (description) => normalizeLink({ url: "https://example.com", label: "Docs", description });
  assert.deepEqual(link("  Detailed\n API   reference  "), {
    url: "https://example.com/", label: "Docs", description: "Detailed API reference",
  });
  assert.equal(link(undefined).description, undefined, "Old calls still work without a description");
  assert.equal(link("😀".repeat(1000)).description, "😀".repeat(1000));
  for (const description of ["", "  ", 3, null, "a".repeat(1001), "bad\x1b[31m", "bad\u202etext"]) {
    assert.throws(() => link(description), /description/);
  }
});

test("hover cards sit beside the sidebar and stay within terminal bounds", () => {
  assert.deepEqual(tooltipPlacement(92, 4, 120, 30), { width: 52, height: 12, left: 39, top: 4 });
  for (const [columns, rows] of [[120, 30], [36, 15], [12, 4], [1, 1]]) {
    const card = tooltipPlacement(columns - 1, rows - 1, columns, rows);
    assert.ok(card.left >= 0 && card.top >= 0);
    assert.ok(card.left + card.width <= columns && card.top + card.height <= rows);
  }
});

test("symbols accept only the dedicated set, omission, or explicit removal", () => {
  const link = (symbol) => normalizeLink({ url: "https://example.com", label: "Docs", symbol });
  for (const symbol of ["finished", "busy", "waiting", null]) assert.equal(link(symbol).symbol, symbol);
  assert.ok(!Object.hasOwn(link(undefined), "symbol"));
  for (const symbol of ["", "✓", "busy-braille", "sleeping", "toString", "__proto__", 1, {}, false]) {
    assert.throws(() => link(symbol), /symbol/);
  }
});

test("symbols persist, update in place, preserve on omission, and remove with null", async () => {
  const storage = memory();
  const links = createLinks(storage);
  const input = { url: "https://example.com", label: "Docs", description: "Reference" };
  await links.post("one", { ...input, symbol: "busy" });
  assert.equal((await createLinks(storage).list("one"))[0].symbol, "busy");
  await links.post("one", { url: "https://other.example", label: "Other", symbol: "waiting" });
  await links.post("one", { ...input, symbol: "finished" });
  await links.post("one", { url: input.url, label: "Updated" });
  assert.deepEqual(await createLinks(storage).list("one"), [
    { url: "https://other.example/", label: "Other", symbol: "waiting" },
    { url: "https://example.com/", label: "Updated", description: "Reference", symbol: "finished" },
  ]);
  assert.deepEqual(await links.list("two"), []);
  await links.post("one", { url: input.url, label: "Updated", symbol: null });
  const saved = await createLinks(storage).list("one");
  assert.ok(!Object.hasOwn(saved[1], "symbol"));
  assert.equal(saved[1].description, "Reference");
  await links.post("two", { ...input, symbol: null });
  assert.ok(!Object.hasOwn((await links.list("two"))[0], "symbol"));
});

test("reposting updates hover descriptions, preserving them when omitted", async () => {
  const storage = memory();
  const links = createLinks(storage);
  await links.post("one", { url: "https://example.com", label: "Docs", description: "Detailed API reference" });
  await links.post("one", { url: "https://example.com", label: "API docs" });
  assert.deepEqual(await createLinks(storage).list("one"), [{
    url: "https://example.com/", label: "API docs", description: "Detailed API reference",
  }]);
  await links.post("one", { url: "https://example.com", label: "API docs", description: "Updated reference" });
  assert.equal((await links.list("one"))[0].description, "Updated reference");
});

test("links are session-specific, durable across reloads, and deduplicated by normalized URL", async () => {
  const storage = memory();
  const links = createLinks(storage);
  assert.deepEqual(await links.list("one"), []);
  await links.post("one", { url: "https://example.com", label: "Docs" });
  await links.post("two", { url: "https://other.example", label: "Other" });
  await links.post("one", { url: "https://EXAMPLE.COM/", label: "Updated docs" });
  assert.deepEqual(await createLinks(storage).list("one"), [{ url: "https://example.com/", label: "Updated docs" }]);
  assert.deepEqual(await links.list("two"), [{ url: "https://other.example/", label: "Other" }]);
  assert.throws(() => links.post("", { url: "https://example.com", label: "Docs" }));
});

test("links list newest first across reloads without moving reposted URLs", async () => {
  const storage = memory();
  const links = createLinks(storage);
  await links.post("one", { url: "https://example.com/1", label: "First" });
  await links.post("one", { url: "https://example.com/2", label: "Second" });
  await links.post("one", { url: "https://example.com/3", label: "Third" });
  await links.post("one", { url: "https://example.com/1", label: "Updated first" });
  const expected = ["Third", "Second", "Updated first"];
  assert.deepEqual((await links.list("one")).map((link) => link.label), expected);
  assert.deepEqual((await createLinks(storage).list("one")).map((link) => link.label), expected);
});

test("previously stored links list newest first without mutating storage", async () => {
  const saved = [
    { url: "https://example.com/1", label: "First" },
    { url: "https://example.com/2", label: "Second" },
  ];
  const links = createLinks({ get: async () => saved });
  assert.deepEqual((await links.list("one")).map((link) => link.label), ["Second", "First"]);
  assert.deepEqual((await links.list("one")).map((link) => link.label), ["Second", "First"]);
  assert.deepEqual(saved.map((link) => link.label), ["First", "Second"]);
});

test("saved experimental Braille symbols normalize to busy on reads and reposts", async () => {
  const storage = memory();
  const saved = [{ url: "https://example.com/", label: "Demo", symbol: "busy-braille", description: "Details" }];
  await storage.set("sessions/one/links", saved);
  const links = createLinks(storage);
  assert.deepEqual(await links.list("one"), [{ ...saved[0], symbol: "busy" }]);
  assert.deepEqual(await storage.get("sessions/one/links"), saved, "Reads do not mutate durable state");
  await links.post("one", { url: "https://example.com/", label: "Updated demo" });
  assert.deepEqual(await storage.get("sessions/one/links"), [{ ...saved[0], label: "Updated demo", symbol: "busy" }]);
  await links.post("one", { url: "https://example.com/", label: "Updated demo", symbol: null });
  assert.ok(!Object.hasOwn((await links.list("one"))[0], "symbol"));
});

test("parallel posts preserve every link in newest-first insertion order", async () => {
  const links = createLinks(memory());
  await Promise.all(Array.from({ length: 20 }, (_, i) => links.post("one", {
    url: `https://example.com/${i}`, label: `Link ${i}`,
  })));
  assert.deepEqual((await links.list("one")).map((link) => link.label),
    Array.from({ length: 20 }, (_, i) => `Link ${19 - i}`));
});

test("a failed write does not block later posts", async () => {
  const storage = memory();
  const set = storage.set;
  let fail = true;
  storage.set = async (...args) => { if (fail) throw new Error("Unavailable"); await set(...args); };
  const links = createLinks(storage);
  await assert.rejects(links.post("one", { url: "https://example.com/1", label: "First" }));
  fail = false;
  await links.post("one", { url: "https://example.com/2", label: "Second" });
  assert.equal((await links.list("one"))[0].label, "Second");
});

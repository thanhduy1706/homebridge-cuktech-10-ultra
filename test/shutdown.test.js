"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Client } = require("../lib/client");
const { Model } = require("../lib/model");
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const tick = () => new Promise(r => setImmediate(r));
function setup() { const model = new Model(); return { model, c: new Client({ url: "http://127.0.0.1", readbackSeconds: 1 }, model) }; }

test("shutdown rejects new writes without dispatch, including inactive scenes", async () => {
  const { c, model } = setup(); let calls = 0;
  c.request = async () => { calls++; return []; };
  c.stop(); c.stop();
  await assert.rejects(c.write(model.id("switch", "c1_output"), true), /stopped/);
  await assert.rejects(c.scene("unused", false), /stopped/);
  assert.equal(calls, 0);
});

test("shutdown settles queued writes before blocked POST returns and never dispatches them", async () => {
  const { c, model } = setup(); const entered = deferred(), gate = deferred(); const calls = [];
  c.request = async path => { calls.push(path); entered.resolve(); await gate.promise; return []; };
  const id = model.id("switch", "c1_output"), queuedId = model.id("switch", "c2_output");
  const first = c.write(id, true), second = c.write(queuedId, false);
  const settled = Promise.allSettled([first, second]);
  await entered.promise; c.stop();
  const results = await Promise.race([settled, new Promise((_, reject) => setTimeout(() => reject(Error("shutdown did not settle")), 100))]);
  assert.ok(results.every(x => x.status === "rejected" && /stopped/.test(x.reason.message)));
  assert.equal(model.unconfirmed.has(id), true);
  assert.equal(model.unconfirmed.has(queuedId), false);
  gate.resolve(); await tick(); await tick();
  assert.equal(calls.length, 1);
});

test("shutdown during readback cannot confirm an in-flight write", async () => {
  const { c, model } = setup(); const entered = deferred(), gate = deferred(); let reads = 0, posts = 0;
  const id = model.id("switch", "usb_a_low_current");
  c.request = async path => {
    if (path.startsWith("services/")) { posts++; return []; }
    reads++; entered.resolve(); await gate.promise;
    return [{ entity_id: id, state: "on", attributes: { connected: true, last_update: new Date(Date.now() + 10).toISOString() } }];
  };
  const pending = c.write(id, true); const result = Promise.allSettled([pending]);
  await entered.promise; c.stop(); gate.resolve(); await result; await tick();
  assert.equal(model.unconfirmed.has(id), true);
  assert.equal(reads, 1); assert.equal(posts, 1);
});

test("shutdown aborts actual transport signal; ambiguous POST is never replayed", async () => {
  const { c, model } = setup(); const original = global.fetch; const entered = deferred(); let posts = 0, signal;
  process.env.CUKTECH_TEST_SHUTDOWN = "synthetic-shutdown-token"; c.c.tokenEnv = "CUKTECH_TEST_SHUTDOWN";
  global.fetch = async (_url, options) => {
    if (options.method === "POST") { posts++; signal = options.signal; entered.resolve(); return new Promise((_, reject) => signal.addEventListener("abort", () => reject(Error("ambiguous synthetic failure")), { once: true })); }
    return { ok: true, json: async () => [] };
  };
  try {
    const id = model.id("switch", "c1_output"); const pending = c.write(id, true); const result = Promise.allSettled([pending]);
    await entered.promise; c.stop(); await result; await tick();
    assert.equal(signal.aborted, true);
    assert.equal(posts, 1); assert.equal(model.unconfirmed.has(id), true);
    await assert.rejects(c.write(id, false), /stopped/); assert.equal(posts, 1);
  } finally { global.fetch = original; delete process.env.CUKTECH_TEST_SHUTDOWN; }
});

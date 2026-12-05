"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const { Model } = require("../lib/model");
const { Client } = require("../lib/client");
const id = "switch.cuktech_10_ultra_example_c1_output";

test("slow service response must not consume output optimism exclusion window", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const m = new Model();
  const c = new Client({ url: "http://127.0.0.1", readbackSeconds: 0 }, m);
  c.request = async (path) => {
    if (path.startsWith("services/")) {
      t.mock.timers.tick(17000);
      return [];
    }
    return [{ entity_id: id, state: "on", attributes: {
      last_update: new Date(Date.now() + 1).toISOString(), connected: true,
    } }];
  };
  await a.rejects(c.write(id, true), /not confirmed/);
  a.throws(() => m.bool(id), /unconfirmed/);
});

test("output readback stays guarded for at least 16 real seconds after service response", { timeout: 25000 }, async () => {
  const m = new Model();
  const c = new Client({ url: "http://127.0.0.1", readbackSeconds: 20 }, m);
  let posted;
  let reads = 0;
  c.request = async (path) => {
    if (path.startsWith("services/")) { posted = Date.now(); return []; }
    reads++;
    if (Date.now() - posted < 16000) a.throws(() => m.bool(id));
    return [{ entity_id: id, state: "on", attributes: {
      last_update: new Date(Date.now() + 1).toISOString(), connected: true,
    } }];
  };
  await c.write(id, true);
  a.ok(Date.now() - posted >= 16000);
  a.ok(reads > 1);
  a.equal(m.bool(id), true);
});

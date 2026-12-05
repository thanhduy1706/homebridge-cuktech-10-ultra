"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const { Model, SCENES } = require("../lib/model");
const { Client } = require("../lib/client");
const p = "cuktech_10_ultra_example_";
const s = (suffix, value, attrs = {}) => ({
  entity_id: "sensor." + p + suffix,
  state: value,
  attributes: {
    connected: true,
    last_update: new Date().toISOString(),
    unit_of_measurement: "W",
    ...attrs,
  },
});
for (const [name, value, attrs] of [
  ["unknown", "unknown", {}],
  ["unavailable", "unavailable", {}],
  ["stale", "1", { last_update: new Date(0).toISOString() }],
  ["disconnected", "1", { connected: false }],
  ["empty", "", {}],
  ["nan", "NaN", {}],
  ["negative", "-1", {}],
  ["wrong unit", "1", { unit_of_measurement: "A" }],
  ["future", "1", { last_update: "2099-01-01" }],
])
  test("reject " + name, () => {
    const m = new Model();
    m.ingest([s("c1_power", value, attrs)]);
    a.throws(() => m.inUse("c1"));
  });
test("blank or non-string telemetry is never converted to fabricated zero", () => {
  for (const value of [" ", "\t", null, false, []]) {
    const m = new Model();
    m.ingest([s("c1_power", value)]);
    a.throws(() => m.inUse("c1"), /Invalid telemetry/);
  }
});
test("scene switches mutually exclusive, invalid state fails closed and active off rejected", async () => {
  const m = new Model();
  const x = {
    entity_id: "select." + p + "charging_scene",
    state: SCENES[0],
    attributes: {},
  };
  m.ingest([s("total_power", "0"), x]);
  a.equal(SCENES.filter((o) => m.scene() === o).length, 1);
  const c = new Client({ url: "http://127.0.0.1" }, m);
  await a.rejects(c.scene(SCENES[0], false), /cannot be disabled/);
  await c.scene(SCENES[1], false);
  x.state = "unknown";
  a.throws(() => m.scene());
});
test("refresh failure marks offline and later real refresh restores availability", async () => {
  const m = new Model();
  const c = new Client({ url: "http://127.0.0.1" }, m);
  let fail = false;
  c.request = async () => {
    if (fail) throw Error("offline");
    return [s("c1_power", "3")];
  };
  await c.refresh();
  a.equal(m.inUse("c1"), true);
  fail = true;
  await a.rejects(c.refresh());
  a.throws(() => m.inUse("c1"));
  fail = false;
  await c.refresh();
  a.equal(m.inUse("c1"), true);
});
test("scene selection failure is not optimistic", async () => {
  const m = new Model();
  const x = {
    entity_id: "select." + p + "charging_scene",
    state: SCENES[0],
    attributes: {},
  };
  m.ingest([s("total_power", "0"), x]);
  const c = new Client({ url: "http://127.0.0.1" }, m);
  c.request = async () => {
    throw Error("service failure");
  };
  await a.rejects(c.scene(SCENES[1], true));
  a.throws(() => m.scene(), /unconfirmed/);
  a.equal(x.state, SCENES[0]);
});
test("polling retries with bounded backoff and shutdown cancels timers", async () => {
  const m = new Model();
  const c = new Client({ url: "http://127.0.0.1", pollSeconds: 0.01 }, m);
  c.refresh = async () => {
    throw Error();
  };
  await new Promise((resolve) => {
    c.start(() => resolve());
  });
  await new Promise((r) => setImmediate(r));
  a.equal(c.failures, 1);
  a.ok(c.polling._idleTimeout >= 2000 && c.polling._idleTimeout <= 60000);
  c.stop();
  a.equal(c.stopped, true);
});
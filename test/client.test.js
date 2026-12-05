"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const { Client } = require("../lib/client");
const { Model } = require("../lib/model");
test("serialized writes require changed device timestamp, never optimistic, recover after failure", async () => {
  const m = new Model();
  let active = 0,
    max = 0;
  const c = new Client(
    {
      url: "http://127.0.0.1",
      tokenEnv: "CUKTECH_TEST_UNUSED",
      readbackSeconds: 0.02,
    },
    m,
  );
  c.request = async (path) => {
    active++;
    max = Math.max(max, active);
    await new Promise((r) => setTimeout(r, 3));
    active--;
    if (path === "states") return [];
    return [];
  };
  await a.rejects(c.write("switch.test", true), /not confirmed/);
  await a.rejects(c.write("switch.test", false), /not confirmed/);
  a.equal(max, 1);
  a.equal(m.states.has("switch.test"), false);
});
test("failed POST is not replayed by later refreshes and stays unconfirmed", async () => {
  const m = new Model();
  const id = m.id("switch", "usb_a_low_current");
  const c = new Client({ url: "http://127.0.0.1" }, m);
  let posts = 0;
  c.request = async (path) => {
    if (path.startsWith("services/")) {
      posts++;
      throw Error("ambiguous transport failure after dispatch");
    }
    return [{ entity_id: id, state: "on", attributes: {
      last_update: new Date().toISOString(), connected: true,
    } }];
  };
  await a.rejects(c.write(id, true));
  await c.refresh();
  await c.refresh();
  a.equal(posts, 1);
  a.throws(() => m.bool(id), /unconfirmed/);
});
test("transport errors do not leak token or upstream body", async () => {
  process.env.CUKTECH_TEST_SECRET = "private-test-token";
  const c = new Client(
    { url: "http://127.0.0.1:1", tokenEnv: "CUKTECH_TEST_SECRET" },
    new Model(),
  );
  await a.rejects(
    c.request("states"),
    (e) => !e.message.includes("private-test-token"),
  );
  delete process.env.CUKTECH_TEST_SECRET;
});
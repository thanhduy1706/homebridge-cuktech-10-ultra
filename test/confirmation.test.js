"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const { Model } = require("../lib/model");
const { Client } = require("../lib/client");
const p = "cuktech_10_ultra_example_";
const id = "switch." + p + "usb_a_low_current";
test("pending write never exposes HA optimistic state and successful readback clears guard", async () => {
  const m = new Model();
  let release;
  let entered;
  const gate = new Promise((r) => (release = r));
  const ready = new Promise((r) => (entered = r));
  const c = new Client({ url: "http://127.0.0.1", readbackSeconds: 0.05 }, m);
  c.request = async (path) => {
    if (path.startsWith("services/")) {
      m.ingest([
        {
          entity_id: id,
          state: "on",
          attributes: { last_update: new Date().toISOString() },
        },
      ]);
      entered();
      await gate;
      return [];
    }
    return [
      {
        entity_id: id,
        state: "on",
        attributes: { last_update: new Date(Date.now() + 1).toISOString() },
      },
    ];
  };
  const pending = c.write(id, true);
  await ready;
  a.throws(() => m.bool(id));
  release();
  await pending;
  a.equal(m.bool(id), true);
});
test("timed out write remains no-response rather than exposing unconfirmed value", async () => {
  const m = new Model();
  const c = new Client({ url: "http://127.0.0.1", readbackSeconds: 0 }, m);
  c.request = async (path) =>
    path === "states"
      ? [
          {
            entity_id: id,
            state: "on",
            attributes: { last_update: new Date(0).toISOString() },
          },
        ]
      : [];
  await a.rejects(c.write(id, true));
  m.ingest([
    {
      entity_id: id,
      state: "on",
      attributes: { last_update: new Date().toISOString() },
    },
  ]);
  a.throws(() => m.bool(id));
});
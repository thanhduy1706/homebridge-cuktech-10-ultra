"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Model } = require("../lib/model");
const p = "cuktech_10_ultra_example_";
function state(id, value, attrs = {}) {
  return {
    entity_id: id,
    state: value,
    attributes: {
      connected: true,
      last_update: new Date().toISOString(),
      ...attrs,
    },
  };
}
test("fresh measured zero is zero and outlet is not in use", () => {
  const m = new Model({ prefix: p });
  m.ingest([
    state("sensor." + p + "c1_power", "0", { unit_of_measurement: "W" }),
  ]);
  assert.equal(m.number("sensor." + p + "c1_power", "W"), 0);
  assert.equal(m.inUse("c1"), false);
});
module.exports = { state, p };
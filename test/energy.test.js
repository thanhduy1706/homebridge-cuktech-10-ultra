"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const { Model } = require("../lib/model");
const p = "cuktech_10_ultra_example_";
test("existing HA kWh is exposed without local accumulation and USB A name is discovered", () => {
  const m = new Model();
  m.ingest([
    {
      entity_id: "sensor." + p + "usb_a_power",
      state: "0",
      attributes: {
        connected: true,
        last_update: new Date().toISOString(),
        unit_of_measurement: "W",
      },
    },
    {
      entity_id: "sensor." + p + "usb_a_energy",
      state: "0.123",
      attributes: { unit_of_measurement: "kWh" },
    },
  ]);
  a.equal(m.energy("usb_a"), 0.123);
  const energy = m.states.get("sensor." + p + "usb_a_energy");
  for (const value of [" ", "\t", null, false, []]) {
    energy.state = value;
    a.throws(() => m.energy("usb_a"), /Energy unavailable/);
  }
  energy.state = "0.123";
  a.equal(m.energyEntity("usb_a"), "sensor." + p + "usb_a_energy");
  a.throws(() => m.energy("c1"));
  m.states.get("sensor." + p + "usb_a_power").attributes.last_update = new Date(
    0,
  ).toISOString();
  a.throws(() => m.energy("usb_a"));
});
test("stale zero is not fabricated as not in use", () => {
  const m = new Model();
  m.ingest([
    {
      entity_id: "sensor." + p + "c1_power",
      state: "0",
      attributes: {
        last_update: new Date(0).toISOString(),
        unit_of_measurement: "W",
      },
    },
  ]);
  a.throws(() => m.inUse("c1"));
});
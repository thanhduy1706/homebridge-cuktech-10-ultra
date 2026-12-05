"use strict";
const { Model } = require("../lib/model");
const { Client } = require("../lib/client");
(async () => {
  const config = {
    url: process.env.CUKTECH_HA_URL || "http://127.0.0.1:8123",
    prefix: process.env.CUKTECH_HA_PREFIX || "cuktech_10_ultra_example_",
    tokenFile: process.env.CUKTECH_HA_TOKEN_FILE,
  };
  const model = new Model(config);
  const client = new Client(config, model);
  await client.refresh();
  const ports = {};
  for (const p of ["c1", "c2", "c3", "usb_a"]) {
    ports[p] = {
      output: model.bool(model.id("switch", p + "_output")),
      inUse: model.inUse(p),
      powerW: model.number(model.id("sensor", p + "_power"), "W"),
      voltageV: model.number(model.id("sensor", p + "_voltage"), "V"),
      currentA: model.number(model.id("sensor", p + "_current"), "A"),
      energyEntity: model.energyEntity(p),
    };
    if (model.energyEntity(p)) ports[p].energyKWh = model.energy(p);
  }
  const summary = {
    mode: "read-only",
    physicalServiceCalls: 0,
    ports,
    lowCurrent: model.bool(model.id("switch", "usb_a_low_current")),
    scene: model.scene(),
    totalPowerW: model.number(model.id("sensor", "total_power"), "W"),
    totalEnergyKWh: model.energyEntity("total") ? model.energy("total") : null,
  };
  console.log(JSON.stringify(summary, null, 2));
})().catch(() => {
  console.error(
    "Read-only HA smoke failed: stale/unavailable/invalid entity or request; secrets redacted",
  );
  process.exitCode = 1;
});
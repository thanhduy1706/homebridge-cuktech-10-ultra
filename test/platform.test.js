"use strict";
const { test } = require("node:test");
const a = require("node:assert/strict");
const path = require("node:path");
const { HomebridgeAPI: API } = require(
  path.join(path.dirname(require.resolve("homebridge")), "api.js"),
);
test("real Homebridge 2.5.1 HAP creates four outlets and authoritative scene switches without advertising", async () => {
  const api = new API();
  let Platform;
  api.registerPlatform = (plugin, name, p) => {
    a.equal(name, "CuktechHA");
    Platform = p;
  };
  require(process.env.CUKTECH_PACKAGE_ENTRY || "../index")(api);
  api.on = () => {};
  const added = [];
  api.registerPlatformAccessories = (p, n, x) => added.push(...x);
  const log = { warn() {}, info() {}, error() {}, debug() {} };
  const p = new Platform(
    log,
    { url: "http://127.0.0.1", prefix: "cuktech_10_ultra_example_" },
    api,
  );
  await p.discover(false);
  a.equal(added.length, 5);
  for (const x of added) {
    const outlet = x.getService(api.hap.Service.Outlet);
    if (outlet)
      await a.rejects(
        outlet
          .getCharacteristic(api.hap.Characteristic.OutletInUse)
          .handleGetRequest(),
      );
  }
  for (const x of added)
    a.equal(
      x
        .getService(api.hap.Service.AccessoryInformation)
        .getCharacteristic(api.hap.Characteristic.SerialNumber).value,
      "HA-cuktech_10_ultra_example_",
    );
  a.equal(added.filter((x) => x.getService(api.hap.Service.Outlet)).length, 4);
  const ctrl = added[4];
  a.equal(
    ctrl.services.filter((x) => x.UUID === api.hap.Service.Switch.UUID).length,
    5,
  );
  const { IdentifierCache } = require(
    path.join(
      path.dirname(require.resolve("@homebridge/hap-nodejs")),
      "lib/model/IdentifierCache.js",
    ),
  );
  const cache = new IdentifierCache("02:00:00:00:00:01");
  for (const x of added) {
    x._associatedHAPAccessory._assignIDs(cache);
    a.ok(x._associatedHAPAccessory.internalHAPRepresentation(false));
  }
  for (const [port, outlet] of p.energyServices) {
    p.model.ingest([
      {
        entity_id: p.model.id("sensor", port + "_power"),
        state: "0",
        attributes: {
          last_update: new Date().toISOString(),
          unit_of_measurement: "W",
        },
      },
      {
        entity_id: p.model.id("sensor", port + "_energy"),
        state: "0.125",
        attributes: { unit_of_measurement: "kWh" },
      },
    ]);
    p.update();
    a.equal(
      await outlet.getCharacteristic(p.meters.energy).handleGetRequest(),
      0.125,
    );
  }
  p.client.stop();
});
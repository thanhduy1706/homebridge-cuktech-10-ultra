"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { HomebridgeAPI } = require(path.join(path.dirname(require.resolve("homebridge")), "api.js"));
const { IdentifierCache } = require(path.join(path.dirname(require.resolve("@homebridge/hap-nodejs")), "lib/model/IdentifierCache.js"));
const names = [
  ["low-current", "USB-A Low Current"],
  ["scene-0", "AI Smart"],
  ["scene-1", "Digital Ecosystem"],
  ["scene-2", "Ultra-fast Single Charging"],
  ["scene-3", "Balanced Output"],
];
function platform(restored = []) {
  const api = new HomebridgeAPI();
  let Platform;
  api.registerPlatform = (_p, _n, P) => { Platform = P; };
  require(process.env.CUKTECH_PACKAGE_ENTRY || "../index")(api);
  api.on = () => {};
  const added = [];
  api.registerPlatformAccessories = (p, n, xs) => {
    for (const x of xs) { x._associatedPlugin = p; x._associatedPlatform = n; }
    added.push(...xs);
  };
  api.unregisterPlatformAccessories = () => { throw Error("must preserve accessories"); };
  const p = new Platform({ error() {} }, { url: "http://127.0.0.1", prefix: "names_test_" }, api);
  for (const x of restored) p.configureAccessory(x);
  return { api, p, added };
}
for (const [subtype, name] of names) {
  test(`restored legacy ${subtype} migrates both labels without replacing identities`, async () => {
    const old = platform();
    await old.p.discover(false);
    const { Service: S, Characteristic: C } = old.api.hap;
    const ctrl = old.added[4];
    for (const [id] of names) {
      const s = ctrl.getServiceById(S.Switch, id);
      if (s.testCharacteristic(C.ConfiguredName)) s.removeCharacteristic(s.getCharacteristic(C.ConfiguredName));
      s.setCharacteristic(C.Name, "Switch");
      s.displayName = "Switch";
    }
    const cache = new IdentifierCache("02:00:00:00:00:01");
    ctrl._associatedHAPAccessory._assignIDs(cache);
    const identity = x => ({ uuid: x.UUID, services: x.services.map(s => ({ uuid: s.UUID, subtype: s.subtype, iid: s.iid,
      characteristics: s.characteristics.filter(c => c.UUID !== C.ConfiguredName.UUID).map(c => ({ uuid: c.UUID, iid: c.iid })) })) });
    const before = identity(ctrl);
    const A = old.api.platformAccessory;
    const restored = old.added.map(x => A.deserialize(A.serialize(x)));
    const fresh = platform(restored);
    await fresh.p.discover(false);
    const migrated = restored[4];
    migrated._associatedHAPAccessory._assignIDs(cache);
    const s = migrated.getServiceById(S.Switch, subtype);
    assert.equal(await s.getCharacteristic(C.Name).handleGetRequest(), name);
    assert.equal(await s.getCharacteristic(C.ConfiguredName).handleGetRequest(), name);
    assert.equal(s.displayName, name);
    assert.deepEqual(identity(migrated), before);
    assert.equal(fresh.added.length, 0);
    const again = A.deserialize(A.serialize(migrated));
    assert.equal(again.getServiceById(S.Switch, subtype).getCharacteristic(C.ConfiguredName).value, name);
  });
}
for (const [subtype, name] of names) {
  test(`real HAP Switch ${subtype} advertises readable Name and ConfiguredName: ${name}`, async () => {
    const { api, p, added } = platform();
    await p.discover(false);
    const { Service: S, Characteristic: C } = api.hap;
    const s = added[4].getServiceById(S.Switch, subtype);
    assert.equal(await s.getCharacteristic(C.Name).handleGetRequest(), name);
    assert.ok(s.testCharacteristic(C.ConfiguredName), "Apple Home service label is missing ConfiguredName");
    assert.equal(await s.getCharacteristic(C.ConfiguredName).handleGetRequest(), name);
    const cache = new IdentifierCache("02:00:00:00:00:01");
    added[4]._associatedHAPAccessory._assignIDs(cache);
    const wire = (await added[4]._associatedHAPAccessory.toHAP(undefined, false))[0].services.find(x => x.iid === s.iid);
    assert.ok(wire.characteristics.some(x => x.type === "E3" && x.value === name));
  });
}

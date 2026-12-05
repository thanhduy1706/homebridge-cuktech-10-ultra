"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { HomebridgeAPI } = require(path.join(path.dirname(require.resolve("homebridge")), "api.js"));
function platform(config, restored = []) {
  const api = new HomebridgeAPI();
  let Platform;
  api.registerPlatform = (_p, _n, P) => { Platform = P; };
  require('../index')(api);
  api.on = () => {};
  const registered = [...restored];
  api.registerPlatformAccessories = (plugin, name, xs) => {
    for (const x of xs) { x._associatedPlugin = plugin; x._associatedPlatform = name; }
    registered.push(...xs);
  };
  api.unregisterPlatformAccessories = (_p, _n, xs) => {
    for (const x of xs) registered.splice(registered.indexOf(x), 1);
  };
  const p = new Platform({ error() {} }, { url: 'http://127.0.0.1', ...config }, api);
  for (const x of restored) p.configureAccessory(x);
  return { api, p, registered };
}

test('changing HA prefix must remove cached accessories from the previous charger', async () => {
  const old = platform({ prefix: 'old_charger_' });
  await old.p.discover(false);
  const C = old.api.hap.Characteristic;
  const S = old.api.hap.Service;
  old.registered[0].getService(S.Outlet).getCharacteristic(C.On).updateValue(true);
  // Actual Homebridge cache serialization: handlers are not persisted.
  const A = old.api.platformAccessory;
  const restored = old.registered.map(x => A.deserialize(A.serialize(x)));
  const fresh = platform({ prefix: 'new_charger_' }, restored);
  await fresh.p.discover(false);
  const orphanOn = await restored[0].getService(S.Outlet).getCharacteristic(C.On).handleGetRequest();
  assert.equal(orphanOn, true, 'proof precondition: orphan still serves its persisted On value');
  assert.equal(fresh.p.cached.size, 5);
  assert.ok(restored.every(x => !fresh.registered.includes(x)));
  assert.equal(fresh.registered.length, 5,
    `old cached accessories were retained: ${fresh.registered.length} accessories`);
});

test('same-prefix real HAP cache restores handlers without duplicate registration', async () => {
  const old = platform({ prefix: 'same_charger_' }); await old.p.discover(false);
  const A = old.api.platformAccessory, { Service: S, Characteristic: C } = old.api.hap;
  old.registered[0].getService(S.Outlet).getCharacteristic(C.On).updateValue(true);
  const restored = old.registered.map(x => A.deserialize(A.serialize(x)));
  const fresh = platform({ prefix: 'same_charger_' }, restored); await fresh.p.discover(false);
  assert.equal(fresh.registered.length, 5); assert.equal(fresh.p.cached.size, 5);
  assert.deepEqual(fresh.registered.map(x => x.UUID), restored.map(x => x.UUID));
  await assert.rejects(restored[0].getService(S.Outlet).getCharacteristic(C.On).handleGetRequest());
});

test('prefix reconciliation never unregisters accessories owned by another plugin or platform', async () => {
  const old = platform({ prefix: 'old_charger_' }); await old.p.discover(false);
  const A = old.api.platformAccessory;
  const restored = old.registered.map(x => A.deserialize(A.serialize(x)));
  const foreign = new A('Unrelated', old.api.hap.uuid.generate('foreign-test'));
  foreign._associatedPlugin = 'another-plugin'; foreign._associatedPlatform = 'OtherPlatform';
  const otherPlatform = new A('Other platform', old.api.hap.uuid.generate('other-platform-test'));
  otherPlatform._associatedPlugin = 'homebridge-cuktech-ha'; otherPlatform._associatedPlatform = 'OtherPlatform';
  const fresh = platform({ prefix: 'new_charger_' }, [...restored, foreign, otherPlatform]);
  await fresh.p.discover(false);
  assert.equal(fresh.registered.length, 7);
  assert.ok(fresh.registered.includes(foreign)); assert.ok(fresh.registered.includes(otherPlatform));
  assert.equal(fresh.p.cached.size, 5);
  for (const x of restored) assert.ok(!fresh.registered.includes(x));
});

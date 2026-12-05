"use strict";
const { Model, SCENES } = require("./lib/model");
const { Client } = require("./lib/client");
const PLUGIN = "homebridge-cuktech-ha",
  PLATFORM = "CuktechHA";
function characteristics(hap) {
  const { Characteristic: C } = hap;
  const result = {};
  for (const [key, name, uuid, unit, max] of [
    [
      "energy",
      "HA Estimated Energy",
      "E863F10C-079E-48FF-8F27-9C2605A29F52",
      "kWh",
      1000000,
    ],
    [
      "power",
      "Output Power",
      "E863F10D-079E-48FF-8F27-9C2605A29F52",
      "W",
      1000,
    ],
    [
      "current",
      "Output Current",
      "E863F126-079E-48FF-8F27-9C2605A29F52",
      "A",
      100,
    ],
    [
      "voltage",
      "Output Voltage",
      "E863F10A-079E-48FF-8F27-9C2605A29F52",
      "V",
      1000,
    ],
  ]) {
    class Meter extends C {
      constructor() {
        super(name, uuid);
        this.setProps({
          format: hap.Formats.FLOAT,
          unit,
          minValue: 0,
          maxValue: max,
          minStep: key === "energy" ? 0.000001 : 0.001,
          perms: [hap.Perms.PAIRED_READ, hap.Perms.NOTIFY],
        });
        this.value = this.getDefaultValue();
      }
    }
    Meter.UUID = uuid;
    result[key] = Meter;
  }
  return result;
}
module.exports = (api) => {
  class CuktechPlatform {
    constructor(log, config, api) {
      this.log = log;
      this.config = config;
      this.api = api;
      this.model = new Model(config);
      this.client = new Client(config, this.model);
      this.cached = new Map();
      this.bindings = [];
      this.energyServices = new Map();
      this.energyBound = new Set();
      this.meters = characteristics(api.hap);
      api.on("didFinishLaunching", () => {
        this.discover().catch(() =>
          log.error("CUKTECH initialization failed (details redacted)"),
        );
      });
      api.on("shutdown", () => this.client.stop());
    }
    configureAccessory(a) {
      // Homebridge routes restored cache to this singular platform. Never adopt
      // accessories explicitly associated with a different plugin/platform.
      if (a._associatedPlugin !== PLUGIN || a._associatedPlatform !== PLATFORM) return;
      this.cached.set(a.UUID, a);
    }
    bind(service, type, get, set) {
      if (
        !service.testCharacteristic(type) &&
        !service.optionalCharacteristics.some((c) => c.UUID === type.UUID)
      )
        service.addOptionalCharacteristic(type);
      const ch = service.getCharacteristic(type);
      const wrapped = () => {
        try {
          return get();
        } catch {
          throw new this.api.hap.HapStatusError(
            this.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE,
          );
        }
      };
      ch.onGet(wrapped);
      if (set)
        ch.onSet(async (v) => {
          try {
            await set(v);
            this.update();
          } catch {
            this.update();
            throw new this.api.hap.HapStatusError(
              this.api.hap.HAPStatus.SERVICE_COMMUNICATION_FAILURE,
            );
          }
        });
      this.bindings.push({ ch, get: wrapped });
    }
    update() {
      if (this.config.exposeEnergy !== false)
        for (const [port, service] of this.energyServices) {
          if (
            !this.energyBound.has(port) &&
            (this.model.energyEntity(port) ||
              service.testCharacteristic(this.meters.energy))
          ) {
            this.bind(service, this.meters.energy, () =>
              this.model.energy(port),
            );
            this.energyBound.add(port);
          }
        }
      for (const b of this.bindings) {
        try {
          b.ch.updateValue(b.get());
        } catch (e) {
          b.ch.updateValue(e);
        }
      }
    }
    accessory(key, name) {
      const uuid = this.api.hap.uuid.generate(
        PLUGIN + ":" + this.model.prefix + key,
      );
      this.expected.add(uuid);
      const a =
        this.cached.get(uuid) || new this.api.platformAccessory(name, uuid);
      if (!this.cached.has(uuid)) {
        this.cached.set(uuid, a);
        this.api.registerPlatformAccessories(PLUGIN, PLATFORM, [a]);
      }
      const { Service: S, Characteristic: C } = this.api.hap;
      a.getService(S.AccessoryInformation)
        .setCharacteristic(C.Manufacturer, "CUKTECH")
        .setCharacteristic(C.Model, "10 Ultra")
        .setCharacteristic(C.SerialNumber, "HA-" + this.model.prefix);
      return a;
    }
    async discover(poll = true) {
      this.expected = new Set();
      const { Service: S, Characteristic: C } = this.api.hap;
      for (const port of ["c1", "c2", "c3", "usb_a"]) {
        const a = this.accessory(
          port,
          port === "usb_a" ? "CUKTECH USB-A" : "CUKTECH " + port.toUpperCase(),
        );
        const outlet =
          a.getService(S.Outlet) || a.addService(S.Outlet, a.displayName);
        this.energyServices.set(port, outlet);
        this.bind(
          outlet,
          C.On,
          () => this.model.bool(this.model.id("switch", port + "_output")),
          (v) =>
            this.client.write(this.model.id("switch", port + "_output"), v),
        );
        this.bind(outlet, C.OutletInUse, () => this.model.inUse(port));
        for (const [kind, unit] of [
          ["power", "W"],
          ["current", "A"],
          ["voltage", "V"],
        ])
          this.bind(outlet, this.meters[kind], () =>
            this.model.number(this.model.id("sensor", port + "_" + kind), unit),
          );
      }
      const a = this.accessory("controls", "CUKTECH Controls");
      const service = (name, id) => {
        const s = a.getServiceById(S.Switch, id) || a.addService(S.Switch, name, id);
        // Switch does not declare ConfiguredName in HAP; Apple Home uses it
        // for individual controls inside a multi-service accessory.
        if (!s.testCharacteristic(C.ConfiguredName))
          s.addOptionalCharacteristic(C.ConfiguredName);
        s.displayName = name;
        s.setCharacteristic(C.Name, name);
        s.setCharacteristic(C.ConfiguredName, name);
        return s;
      };
      const low = service("USB-A Low Current", "low-current");
      this.bind(
        low,
        C.On,
        () => this.model.bool(this.model.id("switch", "usb_a_low_current")),
        (v) =>
          this.client.write(this.model.id("switch", "usb_a_low_current"), v),
      );
      this.energyServices.set("total", low);
      this.bind(low, this.meters.power, () =>
        this.model.number(this.model.id("sensor", "total_power"), "W"),
      );
      for (const [i, option] of SCENES.entries()) {
        const s = service(option, "scene-" + i);
        this.bind(
          s,
          C.On,
          () => this.model.scene() === option,
          (v) => this.client.scene(option, v),
        );
      }
      const obsolete = [...this.cached.values()].filter(a => !this.expected.has(a.UUID));
      if (obsolete.length) {
        this.api.unregisterPlatformAccessories(PLUGIN, PLATFORM, obsolete);
        for (const a of obsolete) this.cached.delete(a.UUID);
      }
      if (poll) this.client.start(() => this.update());
    }
  }
  api.registerPlatform(PLUGIN, PLATFORM, CuktechPlatform);
};
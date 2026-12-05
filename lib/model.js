"use strict";
const SCENES = [
  "AI Smart",
  "Digital Ecosystem",
  "Ultra-fast Single Charging",
  "Balanced Output",
];
class Model {
  constructor(c = {}) {
    this.prefix = c.prefix || "cuktech_10_ultra_example_";
    this.staleMs = (c.staleSeconds || 90) * 1000;
    this.threshold = c.inUseWatts ?? 0.1;
    this.states = new Map();
    this.unconfirmed = new Set();
    this.energyEntities = c.energyEntities;
    this.online = false;
  }
  ingest(xs) {
    this.states = new Map(xs.map((x) => [x.entity_id, x]));
    this.online = true;
    this.received = Date.now();
  }
  id(domain, suffix) {
    return `${domain}.${this.prefix}${suffix}`;
  }
  fresh(x) {
    if (
      !this.online ||
      !x ||
      Date.now() - this.received > this.staleMs ||
      ["unknown", "unavailable"].includes(x.state) ||
      x.attributes?.connected === false
    )
      return false;
    const ts = Date.parse(x.attributes?.last_update);
    return (
      Number.isFinite(ts) &&
      Date.now() - ts <= this.staleMs &&
      ts <= Date.now() + 5000
    );
  }
  require(id) {
    if (this.unconfirmed.has(id)) throw Error("Control unconfirmed");
    const x = this.states.get(id);
    if (!this.fresh(x)) throw Error("HA state unavailable or stale");
    return x;
  }
  number(id, unit) {
    const x = this.require(id);
    const n = Number(x.state);
    if (
      typeof x.state !== "string" ||
      x.state.trim() === "" ||
      !Number.isFinite(n) ||
      n < 0 ||
      x.attributes.unit_of_measurement !== unit
    )
      throw Error("Invalid telemetry");
    return n;
  }
  energyEntity(port) {
    const explicit = this.energyEntities?.[port];
    const candidates = explicit
      ? [explicit]
      : [
          this.id("sensor", port + "_energy"),
          ...(port === "usb_a" ? [this.id("sensor", "a_energy")] : []),
        ];
    return candidates.find(
      (id) => this.states.get(id)?.attributes?.unit_of_measurement === "kWh",
    );
  }
  energy(port) {
    this.require(
      this.id("sensor", port === "total" ? "total_power" : port + "_power"),
    );
    const x = this.states.get(this.energyEntity(port));
    const n = Number(x?.state);
    if (
      !x || typeof x.state !== "string" || x.state.trim() === "" ||
      !Number.isFinite(n) || n < 0
    )
      throw Error("Energy unavailable");
    return n;
  }
  inUse(port) {
    return (
      this.number(this.id("sensor", port + "_power"), "W") > this.threshold
    );
  }
  bool(id) {
    const x = this.require(id);
    if (!["on", "off"].includes(x.state)) throw Error("Invalid switch state");
    return x.state === "on";
  }
  scene() {
    if (this.unconfirmed.has(this.id("select", "charging_scene")))
      throw Error("Control unconfirmed");
    this.require(this.id("sensor", "total_power"));
    const x = this.states.get(this.id("select", "charging_scene"));
    if (!x || !SCENES.includes(x.state)) throw Error("Unknown charging scene");
    return x.state;
  }
}
module.exports = { Model, SCENES };
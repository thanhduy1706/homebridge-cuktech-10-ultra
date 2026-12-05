"use strict";
const fs = require("node:fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Client {
  constructor(c, model) {
    this.c = c;
    this.model = model;
    this.queue = Promise.resolve();
    this.polling = null;
    this.stopped = true;
    // Construction permits offline/pre-start writes; shutdown is irreversible.
    this.shutdown = new AbortController();
    this.stopWaiters = new Set();
    this.failures = 0;
    const u = new URL(c.url);
    if (
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !["http:", "https:"].includes(u.protocol)
    )
      throw Error("Invalid HA URL");
    if (
      u.protocol === "http:" &&
      !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) &&
      !c.allowInsecureHttp
    )
      throw Error("Use HTTPS for remote HA");
    this.base = u.href.replace(/\/$/, "");
  }
  token() {
    try {
      let s;
      if (this.c.tokenFile) {
        const st = fs.statSync(this.c.tokenFile);
        if (!st.isFile() || st.mode & 0o077) throw Error();
        s = fs.readFileSync(this.c.tokenFile, "utf8").trim();
      } else s = process.env[this.c.tokenEnv || "CUKTECH_HA_TOKEN"];
      if (!s || /[\r\n]/.test(s)) throw Error();
      return s;
    } catch {
      throw Error(
        "HA credential unavailable (restricted file or environment required)",
      );
    }
  }
  assertOpen() {
    if (this.shutdown.signal.aborted) throw Error("HA client stopped");
  }
  untilStopped(pending) {
    let cancel;
    const stopped = new Promise((_, reject) => {
      cancel = () => reject(Error("HA client stopped"));
      this.stopWaiters.add(cancel);
      if (this.shutdown.signal.aborted) cancel();
    });
    // Remove settled waiters, rather than retaining a reaction per request until shutdown.
    return Promise.race([pending, stopped]).finally(() => this.stopWaiters.delete(cancel));
  }
  async request(path, data) {
    this.assertOpen();
    try {
      const r = await fetch(this.base + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + this.token(),
          "Content-Type": "application/json",
        },
        body: data ? JSON.stringify(data) : undefined,
        signal: AbortSignal.any([this.shutdown.signal, AbortSignal.timeout(
          Math.min(30000, Math.max(1000, (this.c.timeoutSeconds || 10) * 1000)),
        )]),
        redirect: "error",
      });
      if (!r.ok) throw Error();
      return await r.json();
    } catch {
      throw Error("HA request failed (credentials/network/status redacted)");
    }
  }
  async refresh() {
    try {
      const xs = await this.request("states");
      if (!Array.isArray(xs)) throw Error();
      this.assertOpen();
      this.model.ingest(xs);
      this.failures = 0;
    } catch {
      this.model.online = false;
      throw Error("HA unavailable");
    }
  }
  start(onUpdate = () => {}) {
    this.assertOpen();
    this.stopped = false;
    const run = async () => {
      if (this.stopped) return;
      try {
        await this.refresh();
      } catch {
        this.failures = Math.min(this.failures + 1, 6);
      }
      if (this.stopped) return;
      onUpdate();
      const delay = Math.min(
        60000,
        Math.max(2000, (this.c.pollSeconds || 5) * 1000) * 2 ** this.failures,
      );
      this.polling = setTimeout(run, delay);
      this.polling.unref?.();
    };
    void run();
  }
  stop() {
    this.stopped = true;
    clearTimeout(this.polling);
    this.shutdown.abort();
    for (const cancel of this.stopWaiters) cancel();
    this.stopWaiters.clear();
  }
  write(id, value) {
    if (this.shutdown.signal.aborted) return Promise.reject(Error("HA client stopped"));
    const run = async () => {
      this.assertOpen();
      const before = this.model.states.get(id)?.attributes?.last_update;
      const start = Date.now();
      this.model.unconfirmed.add(id);
      const scene = id === this.model.id("select", "charging_scene");
      if (scene) {
        const { SCENES } = require("./model");
        if (!SCENES.includes(value)) throw Error("Invalid scene");
      } else if (!id.startsWith("switch.") || typeof value !== "boolean")
        throw Error("Invalid control");
      await this.request(
        scene
          ? "services/select/select_option"
          : `services/switch/turn_${value ? "on" : "off"}`,
        scene ? { entity_id: id, option: value } : { entity_id: id },
      );
      // HA may merge optimistic output state while the service call is pending.
      // Never count request latency toward the post-response exclusion window.
      this.assertOpen();
      const serviceReturned = Date.now();
      const deadline = serviceReturned + (this.c.readbackSeconds ?? 40) * 1000;
      do {
        this.assertOpen();
        await this.untilStopped(this.refresh());
        this.assertOpen();
        const x = this.model.states.get(id);
        const anchor = this.model.states.get(
          this.model.id("sensor", "total_power"),
        );
        const ts = scene
          ? anchor?.attributes?.last_update
          : x?.attributes?.last_update;
        const actual = scene
          ? this.model.fresh(anchor)
            ? x?.state
            : undefined
          : x && this.model.fresh(x)
            ? x.state
            : undefined;
        const safeAge = !id.endsWith("_output") || Date.now() - serviceReturned >= 16000;
        if (
          safeAge &&
          ts &&
          ts !== before &&
          Date.parse(ts) > start &&
          actual === (scene ? value : value ? "on" : "off")
        ) {
          this.model.unconfirmed.delete(id);
          return;
        }
        await this.untilStopped(sleep(Math.min(500, Math.max(1, deadline - Date.now()))));
      } while (Date.now() < deadline);
      throw Error("HA write not confirmed by fresh readback");
    };
    const pending = this.untilStopped(this.queue.then(run));
    this.queue = pending.catch(() => {});
    return pending;
  }
  scene(option, on) {
    if (on)
      return this.write(this.model.id("select", "charging_scene"), option);
    if (this.shutdown.signal.aborted) return Promise.reject(Error("HA client stopped"));
    return this.untilStopped(this.queue.then(() => {
      this.assertOpen();
      if (this.model.scene() === option)
        throw Error("Select another scene; active scene cannot be disabled");
    }));
  }
}
module.exports = { Client };
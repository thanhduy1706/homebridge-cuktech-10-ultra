# Behavior and safety reference

Implementation details for the HA-backed Homebridge adapter. The timing discussion records the upstream behavior inspected during adapter development; a newer HA integration may use stricter acknowledgement handling. Homebridge still requires fresh matching HA readback, not electrical proof.

## Features

* Four actual `Outlet` services: C1, C2, C3, USB-A. `On` reads the HA output control, **not** charging activity.
* `OutletInUse` is true only when fresh HA per-port measured/estimated power exceeds `inUseWatts` (default 0.1 W). Fresh zero stays zero; missing/stale/invalid values produce No Response rather than fabricated zero or false. It does not identify an attached device.
* USB-A low-current switch; four mutually exclusive charging-scene switches: `AI Smart`, `Digital Ecosystem`, `Ultra-fast Single Charging`, `Balanced Output`. Turning an inactive scene off is a no-op; turning the active one off is rejected. Turn the desired scene on instead. External HA changes are authoritative.
* Read-only Eve-compatible custom power (W), current (A), voltage (V) characteristics on each outlet. Total output power is attached to the low-current controller service. Existing HA cumulative energy (kWh) is added dynamically, including total. USB-A energy discovers `usb_a_energy` then `a_energy`; optional explicit `energyEntities` maps existing entities. Energy is NEVER accumulated locally. `exposeEnergy:false` disables newly added energy characteristics; already cached characteristics require a cache migration to remove.
* Availability from HA reachability, `connected`, device `last_update`, and bounded REST receipt age. HTTP timeout, 2–60 second polling, bounded exponential retry, serialized writes, shutdown timer cancellation. No automatic replay of failed POSTs.
* No protocol bit guesses. Properties 7/17/18/21 remain **unexposed** until independently verified semantics and authoritative entities exist. No invented PD/PPS switches, cable identity, temperature, negotiated protocol, or battery information.

## Measurement and Apple Home limitations

The integration decodes charger `*_est_w`, `*_est_v`, `*_est_a` estimates. These are genuine reported estimates, **not calibrated billing measurements**. Existing HA RestoreSensor energy is an integration of those estimates and may have persistence/gap limitations; this plugin only proxies it. Total/port values depend on the HA BLE decoder and merged sample freshness. Device-level timestamps do not establish individual-property freshness.

Apple's native Home app normally displays outlet/control switches, not these custom W/A/V/kWh values. Eve/Controller or another compatible HomeKit client may display custom characteristics; client display is not guaranteed. There is no Eve history, reset-energy control, tariff, or invented historical data. No handset pairing/display test has been performed.

## Write safety and acknowledgement limits

All writes run in one queue, call an explicit HA service, and wait for a newer device timestamp and matching readback. Pending and failed/unconfirmed controls return No Response, never optimistic success; a later successful explicit write can clear the guard. No blind retry. Unconfirmed guards last for the process lifetime (restart only resets the plugin guard, not the hardware). Do not repeatedly toggle a charger to clear an error.

The inspected HA integration optimistically changes `port_ctl` for up to a 15-second expected-mask window. Output confirmation therefore waits at least **16 seconds after the HA service response** (request latency does not count) and requires fresh matching HA readback. This can exceed HomeKit client write timeouts; a client may report a write error before a later authoritative update arrives. Scene/low-current writes do not need that delay. Confirmation is **HA readback, not independent electrical proof**: HA merges properties and can retain an optimistic port mask beyond that window if no new property notification arrives. A generic timestamp cannot prove a property-specific BLE acknowledgement. Do not describe this as verified physical actuation. No actual output/scene writes were performed for this package's validation. There is no factory reset, unpair, firmware operation, or automatic hardware write at startup.

Shutdown permanently closes the client: unsent queued/new writes fail without dispatch, confirmation stops, and in-flight HTTP requests are aborted. An already-dispatched POST remains ambiguous; abort is not reversal or electrical cancellation, and no replay occurs. Potentially dispatched controls retain their unconfirmed guard.

This is a singular platform (one configured charger per child bridge). On restart, same-prefix cached accessories regain current fail-closed handlers. Changing `prefix` removes only obsolete accessories restored to this plugin/platform and registers the five current accessories; it changes HomeKit identity and may lose tile customizations/automations. Other plugins/platforms are not reconciled.

## Credentials and configuration

Use a normal HA long-lived access token created by the owner. Keep it in a file **readable only by the Homebridge process** (regular file, chmod 600 or 400), or inject an environment variable. Never paste it into logs, a URL, source, Git, npm, or `config.json`. `tokenFile` takes precedence; otherwise `tokenEnv` defaults to `CUKTECH_HA_TOKEN`. Files are read for each request, allowing rotation. The plugin logs only generic errors; redirects are refused. HTTPS is required for non-loopback unless explicitly overridden.

Example platform fragment (no bearer value and no pairing material):

```json
{
  "platform": "CuktechHA",
  "name": "CUKTECH HA",
  "url": "http://127.0.0.1:8123",
  "prefix": "cuktech_10_ultra_example_",
  "tokenFile": "/homebridge/secrets/cuktech-ha-token",
  "pollSeconds": 5,
  "staleSeconds": 90,
  "inUseWatts": 0.1,
  "readbackSeconds": 40,
  "exposeEnergy": true
}
```

Use the UI's dedicated **child bridge** option for this platform and let it allocate a new private identity/unused port. Do not copy another bridge's `_bridge` block. Check local listeners and do not reuse another bridge’s port. Accessory UUIDs derive from HA prefix + service key. HAP's required SerialNumber is labeled `HA-<prefix>`: it is a transport entity identifier, **not a claimed physical serial**. Model/manufacturer are actual CUKTECH 10 Ultra; no firmware version is invented.


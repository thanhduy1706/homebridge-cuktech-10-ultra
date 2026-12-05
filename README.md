# homebridge-cuktech-ha — experimental v0.1.1

Dynamic Homebridge platform for **CUKTECH 10 Ultra**, using the already running Home Assistant `cuktech_10u` integration. It opens **no Bluetooth connection**. Tested with Node 24.22.3, Homebridge **2.5.1**, and its real `@homebridge/hap-nodejs` **2.3.1** classes.

## Unofficial project and disclaimer

This is an independently developed, unofficial community project. It is not affiliated with, endorsed, sponsored, or supported by Xiaomi or CUKTECH. Product names and trademarks belong to their respective owners and are used only to describe compatibility; no rights to vendor logos or trademarks are granted.

Provided **AS IS**, without warranty of any kind. Use at your own risk. To the maximum extent permitted by applicable law, the authors and contributors disclaim liability for damage, loss of data, device malfunction, charging interruptions, or other losses arising from use. This notice does not exclude liability that cannot legally be excluded. Do not rely on this software as a safety mechanism or bypass the charger’s hardware protections.

This disclaimer does not grant rights to third-party source code or replace applicable upstream licenses and permissions.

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

## Install and validate (not deployed by this staging work)

This is an **experimental prerelease**, not a stable or production-validated release. Obtain the reviewed archive from the [v0.1.1 GitHub prerelease](https://github.com/thanhduy1706/homebridge-cuktech-ha/releases/tag/v0.1.1). This release is not published to npm; do not install an unreviewed package by name from a registry.

Use a dedicated child bridge with a fresh identity managed by Homebridge. Keep existing platforms, pairing caches, and credentials intact. Initial plugin discovery can require a main Homebridge restart: schedule maintenance rather than promising camera-safe restart-free installation. Verify read-only telemetry first; pair the new bridge and perform physical control tests only with owner permission and safe loads. Rollback removes only the new platform/package, never shared caches.

## Development and validation

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm pack --ignore-scripts
```

Tests use simulated HA requests and real Homebridge 2.5.1/HAP classes, without advertising mDNS, binding HAP ports, pairing, BLE access, or hardware output changes. The engines range is a compatibility declaration, not evidence of testing every version. The offline suite contains 34 tests, including failed-write non-replay and blank/non-string telemetry rejection, a real elapsed-time output guard test and real HAP serialization. The GitHub Actions workflow runs this suite on Node 24; inspect the [Actions results](https://github.com/thanhduy1706/homebridge-cuktech-ha/actions) for the exact revision you use.

Optional `npm run smoke` is authenticated GET-only. Set `CUKTECH_HA_URL`, `CUKTECH_HA_PREFIX`, and a restricted `CUKTECH_HA_TOKEN_FILE` or securely injected `CUKTECH_HA_TOKEN`. It may print entity identifiers, so keep its output private. Never paste live credentials into examples or issue reports.

## Attribution and license

Plugin code uses the existing MIT license in LICENSE. This is an independent HA REST/Homebridge adapter; it neither bundles the upstream BLE integration nor claims ownership of it. The required HA entity contract comes from the experimental [archiveduser/cuktech-10u-hass](https://github.com/archiveduser/cuktech-10u-hass) integration (baseline dc1e07219bef03bd8c128dfc0b6de903b190c5d9). That upstream currently supplies no LICENSE; its redistribution clearance must be resolved separately. No affiliation with CUKTECH, Xiaomi, Apple, or Homebridge is implied.

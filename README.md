<div align="center">

<img src="docs/branding/cuktech-icon.png" alt="CUKTECH" width="100" height="100">

# CUKTECH 10 Ultra for Homebridge

**Four ports. Familiar HomeKit controls. Your existing Home Assistant connection.**

Bring the CUKTECH 10 Ultra into Homebridge through Home Assistant's local BLE integration.

[![Tests](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/actions/workflows/test.yml/badge.svg)](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/actions/workflows/test.yml)
[![GitHub release](https://img.shields.io/github/v/release/thanhduy1706/homebridge-cuktech-10-ultra)](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/releases)
[![Homebridge](https://img.shields.io/badge/Homebridge-HA%20adapter-8582D2?logo=homebridge&logoColor=white)](https://homebridge.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

[![Install in Homebridge](https://img.shields.io/badge/Install_in_Homebridge-Manual_setup-8582D2?style=for-the-badge&logo=homebridge&logoColor=white)](#installation)
[![Home Assistant companion](https://img.shields.io/badge/Home_Assistant-Companion_integration-18BCF2?style=for-the-badge&logo=homeassistant&logoColor=white)](https://github.com/thanhduy1706/cuktech-10u-hass#installation)

[Features](#features) · [Requirements](#requirements) · [Installation](#installation) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

</div>

> **Connection model:** charger → Home Assistant BLE integration → authenticated REST → Homebridge → HomeKit client. Home Assistant is required. This plugin does not sign in to Xiaomi, fetch device tokens, or open its own Bluetooth connection.

## Features

| Capability | What you get |
| --- | --- |
| **Individual port control** | C1, C2, C3 and USB-A exposed as four HomeKit outlets. On/off reflects output control, not whether a device is charging. |
| **Charging modes** | AI Smart, Digital Ecosystem, Ultra-fast Single Charging and Balanced Output as mutually exclusive switches. Turn the desired mode on to select it. |
| **USB-A low-current mode** | A separate switch on the controls accessory. |
| **Live telemetry** | Read-only, Eve-compatible custom power, voltage and current characteristics per port; total output power on the low-current controller service. |
| **Estimated energy** | Existing HA kWh entities exposed when available; no local accumulation or invented history. |
| **Availability-aware behavior** | Missing/stale readings become No Response, not made-up zeroes. Writes are serialized and checked against fresh HA readback, without automatic replay. |

Apple Home normally shows outlet and switch controls, **not custom W/A/V/kWh readings**. Eve, Controller or another compatible HomeKit client may display these characteristics; handset display and pairing have not been independently verified for this package. No Eve history or Apple Home Energy-tab support is claimed.

## Companion dashboard preview

![Actual CUKTECH Studio Home Assistant dashboard: four ports and the charging-mode menu in dark theme](docs/images/ha-companion-dashboard.png)

*Actual browser capture of the maintainer's optional **Home Assistant CUKTECH Studio dashboard**, December 5, 2026. This is **not a Homebridge or Apple Home screen**. The pictured frontend is separate and is not shipped in this plugin. The capture shows observed idle telemetry (0 W), not simulated charging. Private navigation/account details were cropped away; readings were not edited.*

## Requirements

- **CUKTECH 10 Ultra / AD1204** and a working HA `cuktech_10u` integration with the matching entity contract. Start with the [companion integration](https://github.com/thanhduy1706/cuktech-10u-hass). Other charger models are not claimed compatible.
- Home Assistant owns the BLE connection and device authentication. Homebridge only needs network access to HA.
- **Node.js ≥22.12.0** and **Homebridge ≥1.8.0, <3**, as declared in the package. Offline validation uses Node 24, Homebridge **2.5.1**, and real HAP **2.3.1** classes; the full declared range has not been tested.
- A Home Assistant long-lived access token, stored in a restricted file or securely injected environment variable.
- A dedicated Homebridge **child bridge** is recommended, with a new identity and unused port allocated by Homebridge UI.

## Installation

### 1. Download the release package

Download **`homebridge-cuktech-ha-1.0.0.tgz`** from the [v1.0.0 release](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/releases/tag/v1.0.0).

The repository is named `homebridge-cuktech-10-ultra`; the existing **package identifier remains `homebridge-cuktech-ha`** and the platform remains **`CuktechHA`**. Keeping these identifiers preserves accessory/cache compatibility. Do not rename configuration blocks to match the repository.

### 2. Install in the correct Homebridge environment

Use the terminal belonging to your Homebridge installation (for containers, the Homebridge container terminal), not an unrelated host Node installation:

```sh
npm install --global --ignore-scripts /path/to/homebridge-cuktech-ha-1.0.0.tgz
```

Use the permissions/package location appropriate to your installation; see the [official Homebridge documentation](https://github.com/homebridge/homebridge/wiki). The release archive is a normal npm package; its installability is checked in an isolated prefix without starting Homebridge.

**Registry status:** this package is not currently published to npm. The button above opens these manual instructions, not a nonexistent registry listing or one-click install. GitHub downloads work without npm account authentication.

### 3. Configure and pair deliberately

Add the platform below through Homebridge UI, enable its dedicated child bridge and schedule any required Homebridge restart. Initial plugin discovery may need a main-process restart; it is not guaranteed to be restart-free. Verify read-only telemetry first, then pair the new child bridge using Homebridge's own UI. Do not copy another bridge's pairing identity, `_bridge` block or port.

Existing users: back up first, install the release package and keep the same package/platform name, entity prefix and child-bridge identity. See the [changelog](CHANGELOG.md). To roll back, reinstall the prior package and restore the matching backup if needed; never delete shared accessory caches as a shortcut.

## Configuration

Example **platform fragment** with placeholder paths and entity prefix, not a complete `config.json`:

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

Replace the prefix with the exact existing HA entity prefix, including its trailing underscore. Loopback refers to the **Homebridge process/container**, not necessarily your HA host. Use HTTPS for a remote HA endpoint.

| Option | Default | Purpose |
| --- | --- | --- |
| `url` | `http://127.0.0.1:8123` | Reachable HA base URL. Plain HTTP outside loopback is refused unless explicitly overridden. |
| `prefix` | `cuktech_10_ultra_example_` | HA entity prefix. Changing it changes HomeKit identities and may lose tile customizations/automations. |
| `tokenFile` | — | Regular bearer-token file, readable only by the Homebridge user (`chmod 600` or `400`). Takes precedence over `tokenEnv`. |
| `tokenEnv` | `CUKTECH_HA_TOKEN` | Environment-variable name, **not the token itself**. |
| `pollSeconds` | `5` | REST polling interval, 2–60 seconds. |
| `staleSeconds` | `90` | Freshness threshold, 10–300 seconds. |
| `timeoutSeconds` | `10` | HTTP timeout, 1–30 seconds. |
| `inUseWatts` | `0.1` | Above this fresh per-port wattage, OutletInUse becomes true. This does not identify an attached device. |
| `readbackSeconds` | `40` | Write-confirmation timeout, 17–60 seconds. |
| `exposeEnergy` | `true` | Add discovered existing HA kWh values. Removing cached energy characteristics requires a deliberate cache migration. |
| `energyEntities` | auto-discovery | Optional existing kWh entity mapping for `total`, `c1`, `c2`, `c3`, `usb_a`. |
| `allowInsecureHttp` | `false` | Explicit plaintext exception outside loopback; not recommended. |

The [configuration schema](config.schema.json) and [example fragment](examples/platform.json) are included in the repository. Keep bearer values out of `config.json`, Git, logs, URLs and issue reports. Files are read on each request to allow token rotation; redirects are refused.

## Readings and safe control

- Charger power/current/voltage are **reported estimates**, not calibrated billing measurements. HA energy is an integration of those estimates, with persistence and sampling-gap limitations. The plugin only proxies it.
- Controls wait for newer matching HA readback. The output guard waits at least **16 seconds after the service response**, which may exceed a HomeKit client's timeout. This is not independent electrical proof or a property-specific BLE acknowledgement.
- Pending or failed/unconfirmed controls return No Response. Do not repeatedly toggle the charger to clear an error. A restart resets plugin guards, not hardware state.
- Startup does not issue automatic hardware writes. Shutdown rejects unsent/new writes and aborts transport; an already-sent command remains ambiguous and is never automatically replayed.
- No PD/PPS selectors, cable identity, temperature, negotiated protocol, battery information, firmware operations or factory reset are invented.

See [behavior and safety details](docs/BEHAVIOR.md) for acknowledgement limits, entity semantics, cache reconciliation and measurement caveats.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Plugin missing after install | Confirm the archive was installed in Homebridge's own Node environment; schedule a discovery restart. |
| All accessories show No Response | Check HA reachability from that environment, token-file ownership/mode, entity prefix, BLE connectivity and fresh device timestamps. |
| HTTP endpoint rejected | Use HTTPS outside loopback. Do not put credentials in the URL or bypass TLS verification. |
| Controls time out | Wait for fresh matching HA readback. Output confirmation can exceed client timeouts; do not repeatedly resend commands. |
| Energy is missing | Confirm existing HA entities report kWh and use `energyEntities` if necessary. No local history is generated. |
| Watts are absent in Apple Home | Expected for custom characteristics. Try a compatible client; rendering is not guaranteed. |
| Old accessories after a prefix change | Prefix changes intentionally replace only this singular platform's owned accessories. Restore your original prefix/backup if the change was unintended. |

[Open an issue](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/issues/new) with plugin, Node, Homebridge and HA versions, steps, and redacted logs. Never attach credentials, pairing codes, device identifiers or full configuration exports.

## Development and verification

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm pack --ignore-scripts
```

The **34-test offline suite** uses simulated HA requests and real Homebridge/HAP classes, including serialization, shutdown, failed-write non-replay and freshness validation. It does not advertise mDNS, bind HAP ports, pair a handset, access BLE or change hardware outputs. Source and extracted release-package tests are checked separately. Consult [Actions](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/actions) for the exact revision.

Optional `npm run smoke` is authenticated GET-only. Set `CUKTECH_HA_URL`, `CUKTECH_HA_PREFIX` and a restricted `CUKTECH_HA_TOKEN_FILE` or securely injected `CUKTECH_HA_TOKEN`. Its output may include entity identifiers: keep it private.

## License and notice

Independent, unofficial community software; not affiliated with, endorsed, sponsored or supported by CUKTECH, Xiaomi, Apple or Homebridge. Stable release status does **not** mean vendor approval, Homebridge verification or physical-control certification.

Plugin code is [MIT licensed](LICENSE). This REST adapter does **not bundle** the separate BLE integration. Its original entity contract was inspected against [archiveduser/cuktech-10u-hass](https://github.com/archiveduser/cuktech-10u-hass), revision `dc1e07219bef03bd8c128dfc0b6de903b190c5d9`; upstream licensing remains unspecified and is not replaced by this plugin's MIT license. Product names and pictured marks describe compatibility and remain their owners' property.

Provided **AS IS**, without warranty. Use at your own risk; to the extent permitted by law, contributors disclaim liability for damage, data loss, device malfunction or charging interruptions. Do not rely on this software as a safety mechanism or bypass hardware protections. Rights and liabilities that cannot legally be excluded are unaffected.

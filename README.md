<p align="center">
  <img src="docs/branding/cuktech-icon.png" alt="CUKTECH" width="80" height="80">
</p>
<h1 align="center">CUKTECH 10 Ultra<br>for Homebridge</h1>
<p align="center">HomeKit outlets and charging controls, backed by Home Assistant.</p>
<p align="center">
  <a href="#installation"><img src="https://img.shields.io/badge/Install_for_Homebridge-491F59?style=for-the-badge&amp;logo=homebridge&amp;logoColor=white" alt="Install for Homebridge — installation instructions" height="32"></a>
</p>
<p align="center"><small>Opens the installation instructions, not a one-click installer. In Homebridge UI → Plugins, search for <code>homebridge-cuktech-ha</code> and install it.</small></p>
<p align="center"><a href="#installation">Install</a> · <a href="#configuration">Configure</a> · <a href="#what-appears-in-homekit">HomeKit controls</a> · <a href="#troubleshooting">Troubleshooting</a></p>

---

| Before you install | Requirement / capability |
| --- | --- |
| Charger | CUKTECH 10 Ultra (AD1204); other models are not confirmed compatible |
| Home Assistant | Working, fresh entities from the [CUKTECH BLE integration](https://github.com/thanhduy1706/cuktech-10u-hass) |
| Homebridge | Version 1.8.0 or later, below 3; Node.js 22.12.0 or later |
| Connection | Homebridge must reach the Home Assistant REST API |
| HomeKit | Four outlets, USB-A Low Current and four charging-scene switches |
| Package / platform | `homebridge-cuktech-ha` / `CuktechHA` |

> **Home Assistant is required.** It handles Bluetooth and device authentication. This plugin uses its REST API; standalone charger access and Xiaomi sign-in are not implemented.

## Installation

### 1. Install the plugin

In Homebridge UI, search Plugins for `homebridge-cuktech-ha` and install it. Alternatively, run this in your Homebridge environment (inside the Homebridge container if you use one):

```sh
npm install --global homebridge-cuktech-ha@latest
```

### 2. Store the Home Assistant token

In your Home Assistant profile, create a long-lived access token. Save the token alone in a regular file readable only by the Homebridge user, with permissions `600` or `400`. For containers, mount the file into the container and use that path in `tokenFile`.

### 3. Configure and pair

Add the platform configuration below. Use a dedicated child bridge and let Homebridge UI allocate its identity and port.

Restart Homebridge to load the plugin and configuration, then pair the child bridge using Homebridge UI.

The install command uses the published npm release. Source version 1.0.1 contains control-name updates; npm currently provides 1.0.0, so display names may differ until that update is published.

The npm package is `homebridge-cuktech-ha`; the configuration platform is `CuktechHA`. These identifiers differ from the repository name and should not be renamed.

## Configuration

Add this object to the `platforms` array in Homebridge's `config.json`, or enter the same settings through Homebridge UI. The URL, entity prefix and token-file path are placeholders:

```json
{
  "platform": "CuktechHA",
  "name": "CUKTECH HA",
  "url": "https://homeassistant.example.com",
  "prefix": "cuktech_10_ultra_example_",
  "tokenFile": "/path/to/secrets/cuktech-ha-token"
}
```

Copy the exact prefix from your HA entity IDs, including the trailing underscore. For example, `switch.cuktech_10_ultra_example_c1_output` has prefix `cuktech_10_ultra_example_`. Changing it changes HomeKit accessory identities and can affect automations.

Use HTTPS for a network endpoint. Plain HTTP is accepted by default only on loopback, which refers to the Homebridge process or container, not another host.

<details>
<summary>Advanced settings, defaults and token handling</summary>

| Setting | Default | Notes |
| --- | --- | --- |
| `url` | Required | Home Assistant base URL, without credentials or query parameters |
| `prefix` | `cuktech_10_ultra_example_` | Existing HA entity prefix, including the trailing underscore |
| `tokenFile` | Unset | Restricted file containing the HA bearer token; takes precedence over `tokenEnv` |
| `tokenEnv` | `CUKTECH_HA_TOKEN` | Environment variable name, not the token value; alternative to `tokenFile` |
| `pollSeconds` | `5` | REST polling interval, 2–60 seconds |
| `staleSeconds` | `90` | Freshness threshold, 10–300 seconds |
| `timeoutSeconds` | `10` | HTTP timeout, 1–30 seconds |
| `inUseWatts` | `0.1` | Fresh port power must exceed this threshold for OutletInUse |
| `readbackSeconds` | `40` | Control confirmation timeout, 17–60 seconds |
| `exposeEnergy` | `true` | Expose existing HA kWh entities when discovered; does not accumulate energy locally |
| `energyEntities` | Auto-discovered | Optional kWh entity mapping for `total`, `c1`, `c2`, `c3` and `usb_a` |
| `allowInsecureHttp` | `false` | Explicit plaintext exception outside loopback; not recommended |

See [config.schema.json](config.schema.json) for the UI schema and [examples/platform.json](examples/platform.json) for a longer example. Keep bearer tokens out of configuration JSON, URLs, Git and logs. The plugin reads the token file on each request, so you can rotate it without changing the configuration.

</details>

## What appears in HomeKit

| HomeKit accessory | Behavior |
| --- | --- |
| C1, C2, C3 and USB-A outlets | On/off controls output enable state, not charging activity. OutletInUse depends on fresh port power. |
| USB-A Low Current | Switch for USB-A low-current mode; the controls accessory also carries total power. |
| Charging scenes | AI Smart, Digital Ecosystem, Ultra-fast Single Charging and Balanced Output. Turn the desired scene on; only one can be active. |
| Custom measurements | Read-only per-port W / V / A and existing HA estimated kWh; the plugin does not accumulate energy locally. |

Apple Home normally displays the outlets and switches, not the custom W/A/V/kWh readings. Compatible clients such as Eve or Controller may display them; client rendering and handset pairing have not been independently verified. There is no Eve history or Apple Home Energy-tab integration.

## Troubleshooting

<details>
<summary>Installation, No Response and measurement checks</summary>

| Problem | Check |
| --- | --- |
| Plugin does not appear | Confirm it was installed in Homebridge's Node environment, not an unrelated host installation, then restart Homebridge. |
| All accessories show No Response | Check HA reachability from Homebridge, token-file readability and permissions, the entity prefix and fresh BLE telemetry in HA. |
| HA URL is rejected | Use HTTPS outside loopback. Do not put credentials in the URL or disable TLS verification. |
| A control times out | Output confirmation waits at least 16 seconds after the HA response and can exceed a client timeout. Wait for fresh HA readback rather than repeatedly toggling the output. |
| Energy is missing | Confirm HA has the corresponding kWh entities; set `energyEntities` if auto-discovery does not find them. |
| Power readings are absent in Apple Home | Custom measurements require a compatible client; they are not standard Apple Home tiles. |
| Accessories changed after an update | Keep the original prefix and child-bridge identity. Restore them from your backup if changed unintentionally; do not delete shared accessory caches. |

[Open an issue](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/issues/new) with plugin, Node, Homebridge and HA versions, reproduction steps and redacted logs. Do not attach tokens, pairing codes, device identifiers or full configuration exports.

</details>

## Limits and safe use

Power and energy are estimates, not calibrated billing measurements. Missing or stale live readings return No Response rather than zero. Controls require fresh matching HA readback; failed or unconfirmed writes are not automatically replayed. Readback is not independent electrical proof. Do not repeatedly send commands to clear an error.

The plugin does not expose PD/PPS selectors, cable identity, battery information, firmware updates or factory reset. See [behavior and safety details](docs/BEHAVIOR.md) for control timing, measurement semantics and cached-accessory handling.

## Updates and development

<details>
<summary>Update, roll back or run the test suite</summary>

Back up your Homebridge configuration and read the [changelog](CHANGELOG.md) before updating. Keep the package name, platform, entity prefix and child-bridge identity unchanged. To roll back, reinstall the previous npm version and restore its matching backup if needed.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm pack --ignore-scripts
```

Tests use simulated HA requests and real Homebridge/HAP classes. They do not pair a phone, access Bluetooth or verify electrical control. See [Actions](https://github.com/thanhduy1706/homebridge-cuktech-10-ultra/actions) for results at a specific revision.

</details>

## License and attribution

Plugin code is [MIT licensed](LICENSE). This REST adapter does not bundle the BLE integration. Its entity contract was originally inspected against [archiveduser/cuktech-10u-hass](https://github.com/archiveduser/cuktech-10u-hass) at revision `dc1e07219bef03bd8c128dfc0b6de903b190c5d9`. Upstream licensing remains unspecified; this plugin's MIT license does not grant rights to that separate code.

This is unofficial community software, not affiliated with, endorsed or supported by CUKTECH, Xiaomi, Apple or Homebridge. It is not a Homebridge-verified plugin. Product names and the compatibility mark belong to their respective owners.

Provided AS IS, without warranty. Use at your own risk. To the extent permitted by law, contributors disclaim liability for damage, data loss, device malfunction or charging interruptions. Do not rely on this software as a safety mechanism or bypass hardware protections. Rights and liabilities that cannot legally be excluded are unaffected.

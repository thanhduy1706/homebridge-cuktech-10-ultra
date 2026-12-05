# CUKTECH branding

- `cuktech-wordmark.png` is the existing CUKTECH wordmark supplied for the maintainer's companion dashboard, copied byte-for-byte (283 × 54, white artwork with transparency).
- `cuktech-icon.png` places that same wordmark on a dark 100 × 100 PNG canvas for visibility in both light and dark interfaces. Only scaling and background/padding were applied; the vendor lettering is not recreated.
- CUKTECH names and marks belong to their respective owners. These assets identify the supported device; they do not imply vendor endorsement. The plugin's MIT license does not grant rights to the vendor trademark.

## Homebridge plugin-card integration

Adding an image to this repository or an npm package does **not** automatically change the Homebridge UI plugin-card icon.

Inspected Homebridge Config UI X **5.30.2** resolves icons exclusively through the Homebridge-maintained plugin index:

1. `dist/modules/plugins/plugins.service.js` loads `https://raw.githubusercontent.com/homebridge/plugins/latest/assets/plugins-v2.min.json`.
2. An entry's `i` field maps to `icons/<i>.png` in the same repository.
3. Installed plugin metadata receives that remote URL as `icon`; when absent, the frontend uses `assets/hb-icon.png`.

The supported request process is [Homebridge Plugin Icon Request](https://github.com/homebridge/plugins/issues/new?template=2_icon-request.yml). Its template requires an already **verified** plugin and a square PNG around 100 × 100 pixels. This plugin has not been verified; no verification or icon acceptance is claimed here. `cuktech-icon.png` is prepared for that process, not registered by this commit.

The inspected UI reloads the plugin index at startup and every 12 hours. The `POST /api/plugins/clear-cache` endpoint clears the installed-plugin cache, **not** the remote icon index. Once an icon is accepted and appears in the `latest` index, allow the normal index refresh, then reload the Plugins page. No npm release or Homebridge/device restart is necessary for the icon-index route. Do not patch UI bundles, replace the shared fallback icon, or clear pairing/configuration data to force a logo.

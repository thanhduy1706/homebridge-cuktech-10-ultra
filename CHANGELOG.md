# Changelog

## 1.0.1

- Set explicit HomeKit Name and ConfiguredName for all five Controls switches: USB-A Low Current, AI Smart, Digital Ecosystem, Ultra-fast Single Charging, and Balanced Output.
- Migrate cached services in place, preserving accessory UUIDs, service subtypes, existing identifiers and pairing.
- Add real-HAP regression tests for fresh services and serialized legacy-cache migration.
- Include repository branding assets; Homebridge UI plugin-card icon registration remains separate.

## 1.0.0

- First stable GitHub release of the Home Assistant REST adapter; existing package `homebridge-cuktech-ha` and platform `CuktechHA` remain unchanged for cache/configuration compatibility.
- Refresh English documentation, installation guidance, genuine companion-dashboard screenshot, safety reference, and repository metadata after the repository rename.
- Runtime behavior is unchanged from 0.1.1. Stable denotes the release channel, not vendor endorsement, physical-control certification, or direct Xiaomi/BLE support.
- npm publication requires maintainer authentication; GitHub release assets provide manual installation independently.

## 0.1.1 — experimental

- IR-1: close the write queue at shutdown; immediately reject unsent/new writes, stop confirmation, and abort HTTP transport. Already-sent POSTs remain ambiguous and unconfirmed, never automatically replayed.
- IR-2: reconcile obsolete prefix-derived cached accessories within this singular plugin/platform only. Same-prefix cache restores current fail-closed handlers; other plugin/platform accessories are untouched.
- Add seven offline regressions (34 tests total), including real Homebridge/HAP cache serialization and transport AbortSignal coverage.
- No electrical, BLE actuation, physical pairing/display or production-install verification. HA timestamps remain readback, not property-specific electrical acknowledgement.
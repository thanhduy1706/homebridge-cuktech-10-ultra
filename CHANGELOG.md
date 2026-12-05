# Changelog

## 0.1.1 — experimental

- IR-1: close the write queue at shutdown; immediately reject unsent/new writes, stop confirmation, and abort HTTP transport. Already-sent POSTs remain ambiguous and unconfirmed, never automatically replayed.
- IR-2: reconcile obsolete prefix-derived cached accessories within this singular plugin/platform only. Same-prefix cache restores current fail-closed handlers; other plugin/platform accessories are untouched.
- Add seven offline regressions (34 tests total), including real Homebridge/HAP cache serialization and transport AbortSignal coverage.
- No electrical, BLE actuation, physical pairing/display or production-install verification. HA timestamps remain readback, not property-specific electrical acknowledgement.

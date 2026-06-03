# PR: Uptime Kuma 24h History Tooltip

## Goal
Enhance `/dns-records` response tooltip with historical metrics when Uptime Kuma exposes or provides access to heartbeat history.

## Current implementation
The app currently uses Uptime Kuma `/metrics`, which only provides current snapshot data:

- `monitor_status`
- `monitor_response_time`
- `monitor_cert_days_remaining`
- `monitor_cert_is_valid`

So `/dns-records` tooltip currently displays:

- Current ping / response time
- Current status
- Placeholder rows for Avg ping 24h and Uptime 24h

## Missing data
The current `/metrics` endpoint does not provide heartbeat history, so these cannot be calculated accurately yet:

- Avg ping 24h
- Uptime 24h

## Proposed implementation once history is available
Add a server endpoint, for example:

```txt
GET /dns-records/history?monitorId=...
```

Expected response:

```json
{
  "connected": true,
  "monitorId": "123",
  "avgPing24h": 32.4,
  "uptime24h": 99.98,
  "points": [
    { "clock": "2026-05-29T10:00:00.000Z", "ping": 31, "status": "up" }
  ]
}
```

Possible sources:

1. Uptime Kuma database heartbeat table.
2. Uptime Kuma status page / heartbeat API if available after update.
3. App-owned sampling cache from `/metrics` going forward.

## UI plan
Replace placeholder tooltip rows with real values:

```txt
Current ping: 21ms
Status: up
Avg ping 24h: 35ms
Uptime 24h: 99.98%
```

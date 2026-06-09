# IT Operation Hub

Internal SvelteKit dashboard for IT operations: overview, monitoring, DNS/Uptime Kuma, Zabbix, GoTicket, and closingan workflows.

## What this app does

- **Overview** dashboard with alerts, updates, meetings/UAT, DNS, incidents, and Zabbix summary
- **Monitoring** hub for WS / API / VPN panels
- **DNS Records** page with Uptime Kuma monitors, search, filters, sort, and ping history tooltip
- **VPN Connection** page for Mikrotik L2TP/PPTP interfaces per center
- **Zabbix** host detail, metrics, network stats, and tooltips
- **Closingan** snapshot-based operational report with refresh/export
- **Alerts** page that centralizes operational alerts

## UI / architecture

- Shared shell: `src/lib/components/AppShell.svelte`
- Shared UI blocks: `src/lib/components/ops/*`
- Shared layout data: `src/routes/+layout.server.ts`
- Heavy external data is lazy-loaded where possible
- Server-side cache is used for expensive API calls

## Data sources

- **SQLite** local DB for users, DNS records, updates, meetings, and closingan snapshots
- **Zabbix** for host, metric, and alert data
- **Uptime Kuma** for DNS / ping / TCP / HTTP monitors and history
- **GoTicket** for incident summaries

## Important routes

- `/` – Overview
- `/monitoring` – Monitoring hub
- `/vpn-connection` – VPN detail tables
- `/dns-records` – Uptime Kuma monitors
- `/zabbix` – Zabbix hosts and metrics
- `/closingan` – Closingan report
- `/alerts` – Alert center

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill the required values.

Required integrations:
- `ZABBIX_API_URL`, `ZABBIX_USER`, `ZABBIX_PASSWORD`
- `UPTIME_KUMA_BASE_URL`, `UPTIME_KUMA_API_KEY`, `UPTIME_KUMA_USER`, `UPTIME_KUMA_PASSWORD`
- `GOTICKET_API_BASE_URL`, `GOTICKET_EMAIL`, `GOTICKET_PASSWORD`

### 3. Run the app

```bash
npm run dev
```

### 4. Build / check

```bash
npm run check
npm run build
```

## Notes

- Keep the initial page load light; move heavy API calls to dedicated endpoints.
- Prefer shared shell/components instead of duplicating sidebar/topbar per page.
- Use caching for Zabbix/Uptime Kuma history and summary requests.
- DNS overview panel should show alert logs with relative timestamps.

## Related docs

- `docs/it-operations-hub-handoff.md`
- `docs/uptime-kuma-history-pr.md`
- `docs/goticket.md`
- `docs/patching-2026-05-31.md`

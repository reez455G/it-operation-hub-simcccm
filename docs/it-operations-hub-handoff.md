# IT Operation Hub Handoff

Dokumentasi singkat untuk handoff ke Hermes agar memahami struktur, data flow, dan prioritas dashboard **IT Operation Hub**.

## 1) Tujuan
Dashboard ini dipakai untuk operasional harian:
- Overview ringkas status internal
- Monitoring koneksi WS / API / VPN
- DNS / Uptime Kuma monitor
- Zabbix host & alert
- Closingan bulanan berbasis snapshot DB
- Alerts terpusat

Prinsip utama:
- **initial page load harus ringan**
- data berat **lazy-load**
- semua shell/topbar/sidebar harus **shared**

---

## 2) Arsitektur UI

### Shared shell
File utama:
- `src/lib/components/AppShell.svelte`

Fungsi:
- sidebar
- topbar
- search visual
- bell alert dropdown
- profile block
- collapse sidebar
- theme toggle

Semua halaman ops utama memakai shell ini.

### Shared components
- `src/lib/components/ops/OpsHero.svelte`
- `src/lib/components/ops/SummaryCard.svelte`
- `src/lib/components/ops/OpsPanel.svelte`

Dipakai untuk menjaga konsistensi tampilan Overview dan Monitoring.

---

## 3) Layout data

File:
- `src/routes/+layout.server.ts`

Isi layout data:
- `opsShell.user`
- `opsShell.alertCount`
- `opsShell.alertProblems`
- `opsShell.alertConnected`
- `opsShell.dnsAlerts`

Source data layout:
- user session dari `auth` cookie
- Zabbix summary
- Uptime Kuma alert aggregation

Catatan:
- layout ini sengaja jadi sumber data topbar/bell supaya semua halaman konsisten
- cache penting karena beberapa API berat

---

## 4) Route utama

### Overview
- `/` -> `src/routes/+page.svelte`

Isi:
- summary cards
- updates
- meetings / UAT
- DNS records panel
- Zabbix monitoring
- GoTicket incidents

Catatan panel DNS di Overview:
- sekarang berisi **alert log Uptime Kuma** jika ada alert
- menampilkan **relative timestamp** seperti:
  - `beberapa detik yang lalu`
  - `5 menit yang lalu`
  - `2 jam yang lalu`

### Monitoring
- `/monitoring` -> `src/routes/monitoring/+page.svelte`

Isi:
- WS Connection
- API Connection
- VPN Connection summary

Data VPN di page ini lazy-load dari:
- `/monitoring/vpn-centers`

### VPN detail
- `/vpn-connection` -> `src/routes/vpn-connection/+page.svelte`

Isi:
- 4 tabel per center:
  - Kranggan
  - Semarang 1
  - Semarang 2
  - Mikrotik Yogya
- interface L2TP/PPTP
- status / in / out / SNMP status

### DNS records
- `/dns-records` -> `src/routes/dns-records/+page.svelte`

Isi:
- search
- filter status
- filter type
- sort status / response
- tooltip response history
- monitor type sekarang mencakup DNS / ping / TCP port / HTTP / dll

### Zabbix
- `/zabbix`

Isi:
- host list
- metric CPU/RAM/HDD/network
- lazy-load network metrics
- tooltip history

### Closingan
- `/closingan`

Isi:
- snapshot closingan berbasis DB
- refresh manual + scheduler

### Alerts
- `/alerts`

Isi:
- alert terpusat
- sumber gabungan Zabbix + Uptime Kuma

---

## 5) Data sources

### Zabbix
File:
- `src/lib/server/zabbix.ts`

Dipakai untuk:
- summary host/alert
- host metrics
- history CPU/RAM
- network metrics
- closingan averages
- VPN centers / VPN interfaces

Catatan performa:
- summary punya cache pendek
- network / closingan / VPN gunakan cache
- query berat harus dihindari saat initial load

### Uptime Kuma
File:
- `src/lib/server/uptime-kuma.ts`

Dipakai untuk:
- DNS/ping/port/http monitor list
- 24h history via Socket.IO
- alert detection:
  - response/ping >= threshold
  - RTO/down

Standar alert:
- threshold default: `UPTIME_KUMA_ALERT_PING_THRESHOLD_MS=100`
- alert history pakai relative clock dari 24h data
- cache alert list: 60 detik
- cache monitor list: 30 detik

### GoTicket
File:
- `src/lib/server/goticket.ts`

Dipakai untuk incident summary di Overview dan Alerts.

### Local DB / SQLite
Dipakai untuk:
- users
- dns records
- closingan snapshot
- update log
- meeting/UAT

---

## 6) Standar performa yang sudah diterapkan

1. **Jangan block initial page load**
   - data berat dipisah ke endpoint lain

2. **Lazy-load**
   - network metrics
   - VPN centers
   - DNS/Uptime Kuma monitor detail

3. **Cache server-side**
   - summary: pendek
   - history: menengah
   - snapshot: lebih panjang

4. **Fallback wajib**
   - loading
   - error
   - empty

5. **Shared shell**
   - jangan bikin sidebar/topbar duplicate di tiap halaman

---

## 7) Endpoint penting

- `/monitoring/vpn-centers`
- `/dns-records/monitors`
- `/dns-records/history`
- `/zabbix/network`
- `/zabbix/history`
- `/closingan/refresh`
- `/closingan/averages`
- `/goticket/incidents`

---

## 8) Konfigurasi env

Contoh penting:
- `ZABBIX_API_URL`
- `ZABBIX_USER`
- `ZABBIX_PASSWORD`
- `ZABBIX_TIMEOUT_MS`
- `UPTIME_KUMA_BASE_URL`
- `UPTIME_KUMA_API_KEY`
- `UPTIME_KUMA_USER`
- `UPTIME_KUMA_PASSWORD`
- `UPTIME_KUMA_TIMEOUT_MS`
- `UPTIME_KUMA_ALERT_PING_THRESHOLD_MS`
- `GOTICKET_API_BASE_URL`
- `GOTICKET_EMAIL`
- `GOTICKET_PASSWORD`
- `GOTICKET_TIMEOUT_MS`

---

## 9) Catatan UI penting

- Overview dan Monitoring harus terlihat satu keluarga visual
- Bell alert dropdown harus konsisten di semua halaman ops
- DNS panel Overview harus menampilkan alert log + relative timestamp
- DNS Records page harus tetap ringan walau monitor banyak

---

## 10) Known caveats

- API eksternal bisa lambat, jadi cache penting
- VPN mapping bergantung pada naming host Mikrotik
- Uptime Kuma metrics parsing tergantung format label `/metrics`
- Jika `dnsAlerts` kosong di Overview, biasanya karena:
  - tidak ada alert aktif
  - history timeout/fail
  - cache belum ter-refresh

---

## 11) File rujukan cepat

- Shell: `src/lib/components/AppShell.svelte`
- Layout data: `src/routes/+layout.server.ts`
- Overview: `src/routes/+page.svelte`
- Monitoring: `src/routes/monitoring/+page.svelte`
- VPN detail: `src/routes/vpn-connection/+page.svelte`
- DNS: `src/routes/dns-records/+page.svelte`
- Zabbix: `src/lib/server/zabbix.ts`
- Uptime Kuma: `src/lib/server/uptime-kuma.ts`

---

Kalau Hermes lanjut implementasi, prioritas aman:
1. jangan ubah shell shared tanpa alasan
2. kalau ada data berat, pindahkan ke endpoint lazy-load
3. pertahankan cache + fallback state
4. jaga konsistensi antara Overview dan Monitoring

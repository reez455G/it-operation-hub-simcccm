# Monit Side Menu

Tanggal: 2026-05-31

## Ringkasan

Ditambahkan menu baru **Monit** pada sidebar IT Operations Hub.

## Perubahan

- Sidebar dashboard utama (`src/routes/+page.svelte`) sekarang memiliki item:
  - Overview
  - Monit
  - Closingan
- Route baru dibuat di:
  - `src/routes/monit/+page.server.ts`
  - `src/routes/monit/+page.svelte`

## Fungsi halaman Monit

Halaman `/monit` menjadi pusat monitoring ringkas untuk:

- Zabbix host availability dan latest problems.
- Uptime Kuma DNS monitor status.
- GoTicket open incidents.

Halaman ini juga menyediakan shortcut ke:

- `/alerts`
- `/zabbix`
- `/dns-records`

## Catatan integrasi

Data monitoring mengikuti konfigurasi environment yang sudah ada:

- `ZABBIX_API_URL`, `ZABBIX_USER`, `ZABBIX_PASSWORD`
- `UPTIME_KUMA_BASE_URL`, `UPTIME_KUMA_API_KEY`, `UPTIME_KUMA_USER`, `UPTIME_KUMA_PASSWORD`
- `GOTICKET_API_BASE_URL`, `GOTICKET_EMAIL`, `GOTICKET_PASSWORD`

Jika salah satu integrasi belum dikonfigurasi, halaman tetap tampil dengan status disconnected/fallback.

## Validasi

Validasi dilakukan dengan:

```bash
npm run check
```

Hasil: 0 error. Warning yang tersisa adalah warning lama di halaman lain.

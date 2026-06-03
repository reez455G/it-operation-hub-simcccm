# Dokumentasi API Integrasi IT Operation Hub

Dokumen ini menjelaskan endpoint Ticko yang dapat dipakai IT Operation Hub untuk membaca tiket insiden yang masih open.

## Base URL API

Gunakan base URL sesuai environment deployment.

```text
Production/on-premise: <set via GOTICKET_API_BASE_URL>
Local example:        http://localhost:7000/api
```

Contoh jika aplikasi diakses dari host `ticko.cccm.local`:

```text
http://ticko.cccm.local:7000/api
```

## Auth Method / Token

API menggunakan JWT Bearer Token.

1. Login ke endpoint auth.
2. Ambil nilai `access_token` dari response.
3. Kirim token pada header `Authorization`.

### Login

```http
POST /auth/login
Content-Type: application/json
```

Body:

```json
{
  "email": "<service-account-email>",
  "password": "<service-account-password>"
}
```

Contoh response:

```json
{
  "access_token": "<jwt_access_token>",
  "user": {
    "id": "b1a0d2f8-18d9-4f40-a6e7-5fd3b38c0f11",
    "username": "admin",
    "full_name": "Administrator",
    "email": "admin@cccm.local",
    "role": "admin",
    "organization_id": null,
    "organization": null,
    "is_active": true
  }
}
```

Header untuk request berikutnya:

```http
Authorization: Bearer <jwt_access_token>
```

Catatan akses:

- Gunakan service account dengan role `admin`, `it_app`, atau `it_infra`.
- Jangan gunakan role `agent` untuk integrasi, karena role agent hanya melihat tiket miliknya sendiri.

## Endpoint Open Incidents

Endpoint ini mengambil tiket dengan:

- `status=open`
- `type=incident`

```http
GET /tickets?status=open&type=incident
Authorization: Bearer <jwt_access_token>
```

Contoh cURL:

```bash
curl -X GET "http://localhost:7000/api/tickets?status=open&type=incident" \
  -H "Authorization: Bearer <jwt_access_token>" \
  -H "Accept: application/json"
```

Filter opsional yang tersedia:

```text
priority=critical|high|medium|low
organization_id=<uuid>
created_from=YYYY-MM-DD
created_to=YYYY-MM-DD
created_by_ids=<uuid1>,<uuid2>
limit=<number>
```

Contoh mengambil open critical incidents:

```http
GET /tickets?status=open&type=incident&priority=critical
```

## Contoh Response JSON

Response berupa array tiket.

```json
[
  {
    "id": "4f9a9a6d-4631-4a41-ae86-9ec3e3f96550",
    "ticket_number": "TKT-2026-977551",
    "ticket_type": "incident",
    "title": "Request timeout aplikasi CRM",
    "description": "Agent tidak bisa submit form karena timeout.",
    "status": "open",
    "priority": "critical",
    "created_by": "c7de3a42-3a56-4e75-8a9d-8021d7c8bb15",
    "assigned_to": null,
    "organization_id": "adab1163-1bd9-41f8-bf93-8c7bdb0c3f7d",
    "center_id": "fa3d64d4-f390-4f67-8c40-89904efcdf76",
    "app_name": "CRM",
    "device_name": null,
    "impact_scope": "some_agents",
    "impact_agent_count": 5,
    "impacted_agent_name": "PEG12345678, PEG87654321",
    "impact_score": 2,
    "urgency_score": 3,
    "priority_score": 6,
    "is_major_incident": false,
    "sla_response_deadline": "2026-04-14T03:45:00.000Z",
    "sla_resolution_deadline": null,
    "sla_response_met": false,
    "sla_resolution_met": false,
    "first_response_at": null,
    "assigned_at": null,
    "resolved_at": null,
    "closed_at": null,
    "created_at": "2026-04-14T03:30:19.000Z",
    "updated_at": "2026-04-14T03:30:19.000Z",
    "creator": {
      "id": "c7de3a42-3a56-4e75-8a9d-8021d7c8bb15",
      "full_name": "Hendrik",
      "email": "hendrik@example.local",
      "role": "agent",
      "organization": {
        "id": "adab1163-1bd9-41f8-bf93-8c7bdb0c3f7d",
        "name": "MTF CLIENT",
        "center": {
          "id": "fa3d64d4-f390-4f67-8c40-89904efcdf76",
          "name": "Jogja 1"
        }
      }
    },
    "organization": {
      "id": "adab1163-1bd9-41f8-bf93-8c7bdb0c3f7d",
      "name": "MTF CLIENT",
      "center": {
        "id": "fa3d64d4-f390-4f67-8c40-89904efcdf76",
        "name": "Jogja 1"
      }
    },
    "center": {
      "id": "fa3d64d4-f390-4f67-8c40-89904efcdf76",
      "name": "Jogja 1"
    },
    "assignee": null,
    "auto_category": {
      "id": "6fbfdd1d-3e74-43bd-b04d-3c13e58f3305",
      "name": "Aplikasi bermasalah",
      "kpi_group": "it_app"
    },
    "final_category": null
  }
]
```

## Field Penting Untuk IT Operation Hub

| Field | Keterangan |
| --- | --- |
| `id` | UUID internal tiket. |
| `ticket_number` | Nomor tiket yang ditampilkan ke user, contoh `TKT-2026-977551`. |
| `ticket_type` | Tipe tiket, untuk endpoint ini bernilai `incident`. |
| `status` | Status tiket, untuk endpoint ini bernilai `open`. |
| `priority` | Prioritas tiket: `critical`, `high`, `medium`, `low`. |
| `title` | Judul masalah. |
| `description` | Detail masalah. |
| `organization.name` | Organisasi pembuat tiket. |
| `center.name` | Center induk organisasi. |
| `creator.full_name` | Nama pembuat tiket. |
| `created_at` | Timestamp tiket dibuat dalam UTC ISO-8601. |
| `sla_response_deadline` | Deadline response SLA. |

## Catatan Integrasi

- Timestamp API dikirim dalam format ISO-8601 UTC. Jika ditampilkan untuk operasional lokal, konversi ke timezone `Asia/Jakarta`.
- Endpoint ini membaca data realtime dari database. Untuk polling, gunakan interval wajar seperti 30-60 detik.
- Jika membutuhkan payload yang lebih ringkas atau endpoint khusus tanpa field internal, perlu dibuat endpoint integrasi khusus, misalnya `GET /api/integrations/it-operation-hub/open-incidents`.

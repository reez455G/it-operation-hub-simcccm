import { getDatabase } from './db';

export interface DnsRecord {
  id: number;
  domain: string;
  record_type: string;
  value: string;
  ttl: number;
  status: 'active' | 'inactive' | 'pending' | 'failed';
  priority: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

export function getAllDnsRecords(): DnsRecord[] {
  const db = getDatabase();
  return db.prepare('SELECT * FROM ops_dns_records ORDER BY domain ASC, record_type ASC').all() as DnsRecord[];
}

export function getTopActiveDnsRecords(limit = 5): DnsRecord[] {
  const db = getDatabase();
  return db.prepare(`
    SELECT * FROM ops_dns_records 
    WHERE status IN ('active', 'pending') 
    ORDER BY status = 'pending' DESC, domain ASC 
    LIMIT ?
  `).all(limit) as DnsRecord[];
}

export function createDnsRecord(
  domain: string,
  record_type: string,
  value: string,
  ttl: number = 3600,
  status: 'active' | 'inactive' | 'pending' | 'failed' = 'active',
  priority?: number,
  notes?: string
): DnsRecord {
  const db = getDatabase();
  const result = db.prepare(`
    INSERT INTO ops_dns_records (domain, record_type, value, ttl, status, priority, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(domain, record_type, value, ttl, status, priority || null, notes || '');

  return getDnsRecord(result.lastInsertRowid as number)!;
}

export function getDnsRecord(id: number): DnsRecord | null {
  const db = getDatabase();
  return (db.prepare('SELECT * FROM ops_dns_records WHERE id = ?').get(id) as DnsRecord) || null;
}

export function updateDnsRecord(
  id: number,
  updates: Partial<Omit<DnsRecord, 'id' | 'created_at'>>
): DnsRecord | null {
  const db = getDatabase();
  const record = getDnsRecord(id);
  if (!record) return null;

  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.domain !== undefined) {
    fields.push('domain = ?');
    values.push(updates.domain);
  }
  if (updates.record_type !== undefined) {
    fields.push('record_type = ?');
    values.push(updates.record_type);
  }
  if (updates.value !== undefined) {
    fields.push('value = ?');
    values.push(updates.value);
  }
  if (updates.ttl !== undefined) {
    fields.push('ttl = ?');
    values.push(updates.ttl);
  }
  if (updates.status !== undefined) {
    fields.push('status = ?');
    values.push(updates.status);
  }
  if (updates.priority !== undefined) {
    fields.push('priority = ?');
    values.push(updates.priority);
  }
  if (updates.notes !== undefined) {
    fields.push('notes = ?');
    values.push(updates.notes);
  }

  if (fields.length === 0) return record;

  fields.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  db.prepare(`UPDATE ops_dns_records SET ${fields.join(', ')} WHERE id = ?`).run(...values);

  return getDnsRecord(id);
}

export function deleteDnsRecord(id: number): boolean {
  const db = getDatabase();
  const result = db.prepare('DELETE FROM ops_dns_records WHERE id = ?').run(id);
  return (result.changes ?? 0) > 0;
}

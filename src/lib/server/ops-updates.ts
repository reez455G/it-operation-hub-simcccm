import { getDatabase } from './db';

export interface OpsUpdate {
  id: number;
  title: string;
  category: string;
  author: string;
  priority: 'Low' | 'Normal' | 'High';
  details: string;
  createdAt: string;
}

interface OpsUpdateRow {
  id: number;
  title: string;
  category: string;
  author: string;
  priority: 'Low' | 'Normal' | 'High';
  details: string;
  created_at: string;
}

function mapUpdate(row: OpsUpdateRow): OpsUpdate {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    author: row.author,
    priority: row.priority,
    details: row.details,
    createdAt: row.created_at
  };
}

export async function getTodayUpdates(): Promise<OpsUpdate[]> {
  const rows = getDatabase()
    .prepare(`
      SELECT id, title, category, author, priority, details, created_at
      FROM ops_updates
      WHERE date(created_at) = date('now')
      ORDER BY created_at DESC, id DESC
    `)
    .all() as unknown as OpsUpdateRow[];

  return rows.map(mapUpdate);
}

export async function getAllUpdates(): Promise<OpsUpdate[]> {
  const rows = getDatabase()
    .prepare(`
      SELECT id, title, category, author, priority, details, created_at
      FROM ops_updates
      ORDER BY created_at DESC, id DESC
    `)
    .all() as unknown as OpsUpdateRow[];

  return rows.map(mapUpdate);
}

export async function getUpdateById(id: number): Promise<OpsUpdate | undefined> {
  const row = getDatabase()
    .prepare('SELECT id, title, category, author, priority, details, created_at FROM ops_updates WHERE id = ?')
    .get(id) as OpsUpdateRow | undefined;

  return row ? mapUpdate(row) : undefined;
}

export async function createUpdate(input: {
  title: string;
  category: string;
  author: string;
  priority: 'Low' | 'Normal' | 'High';
  details: string;
}): Promise<number> {
  const result = getDatabase()
    .prepare(`
      INSERT INTO ops_updates (title, category, author, priority, details)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(input.title, input.category, input.author, input.priority, input.details);

  return Number(result.lastInsertRowid);
}

export async function updateUpdate(
  id: number,
  input: {
    title: string;
    category: string;
    author: string;
    priority: 'Low' | 'Normal' | 'High';
    details: string;
  }
): Promise<void> {
  getDatabase()
    .prepare(`
      UPDATE ops_updates
      SET title = ?, category = ?, author = ?, priority = ?, details = ?
      WHERE id = ?
    `)
    .run(input.title, input.category, input.author, input.priority, input.details, id);
}

export async function deleteUpdate(id: number): Promise<void> {
  getDatabase().prepare('DELETE FROM ops_updates WHERE id = ?').run(id);
}

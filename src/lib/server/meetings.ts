import { getDatabase } from './db';

export interface Meeting {
  id: number;
  title: string;
  pic: string;
  scheduled_at: string;
  status: 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed';
  attendees?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export async function getAllMeetings(): Promise<Meeting[]> {
  return getDatabase()
    .prepare('SELECT * FROM ops_meetings ORDER BY scheduled_at DESC')
    .all() as Meeting[];
}

export async function getUpcomingMeetings(limit = 10): Promise<Meeting[]> {
  return getDatabase()
    .prepare(`
      SELECT * FROM ops_meetings
      WHERE status IN ('scheduled', 'in progress', 'postponed')
      ORDER BY scheduled_at ASC
      LIMIT ?
    `)
    .all(limit) as Meeting[];
}

export async function getTopUpcomingMeetings(limit = 3): Promise<Meeting[]> {
  return getDatabase()
    .prepare(`
      SELECT * FROM ops_meetings
      WHERE status IN ('scheduled', 'in progress', 'postponed')
      ORDER BY scheduled_at ASC
      LIMIT ?
    `)
    .all(limit) as Meeting[];
}

export async function getAwaitingSignoffMeetings(): Promise<Meeting[]> {
  return getDatabase()
    .prepare(`
      SELECT * FROM ops_meetings
      WHERE status IN ('scheduled', 'in progress', 'postponed')
      ORDER BY scheduled_at ASC
    `)
    .all() as Meeting[];
}

export async function createMeeting(input: {
  title: string;
  pic: string;
  scheduled_at: string;
  status: 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed';
  attendees?: string;
  notes?: string;
}): Promise<number> {
  const result = getDatabase()
    .prepare(`
      INSERT INTO ops_meetings (title, pic, scheduled_at, status, attendees, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      input.title,
      input.pic,
      input.scheduled_at,
      input.status,
      input.attendees ?? null,
      input.notes ?? null
    );

  return result.lastInsertRowid as number;
}

export async function updateMeeting(
  id: number,
  input: {
    title?: string;
    pic?: string;
    scheduled_at?: string;
    status?: 'scheduled' | 'in progress' | 'passed' | 'failed' | 'postponed';
    attendees?: string;
    notes?: string;
  }
): Promise<void> {
  const updates: string[] = [];
  const values: unknown[] = [];

  if (input.title !== undefined) {
    updates.push('title = ?');
    values.push(input.title);
  }
  if (input.pic !== undefined) {
    updates.push('pic = ?');
    values.push(input.pic);
  }
  if (input.scheduled_at !== undefined) {
    updates.push('scheduled_at = ?');
    values.push(input.scheduled_at);
  }
  if (input.status !== undefined) {
    updates.push('status = ?');
    values.push(input.status);
  }
  if (input.attendees !== undefined) {
    updates.push('attendees = ?');
    values.push(input.attendees || null);
  }
  if (input.notes !== undefined) {
    updates.push('notes = ?');
    values.push(input.notes || null);
  }

  if (updates.length === 0) return;

  updates.push('updated_at = CURRENT_TIMESTAMP');
  values.push(id);

  const query = `UPDATE ops_meetings SET ${updates.join(', ')} WHERE id = ?`;
  getDatabase().prepare(query).run(...values);
}

export async function deleteMeeting(id: number): Promise<void> {
  getDatabase().prepare('DELETE FROM ops_meetings WHERE id = ?').run(id);
}

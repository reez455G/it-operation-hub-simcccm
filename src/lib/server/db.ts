import { mkdirSync, readFileSync, existsSync } from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import type { User } from '$lib/types';

const dataDir = path.resolve('data');
const dbPath = path.join(dataDir, 'app.db');
const legacyUsersPath = path.resolve('src/lib/users.json');

let db: Database.Database | undefined;

function getDatabase(): Database.Database {
  if (db) return db;

  mkdirSync(dataDir, { recursive: true });
  db = new Database(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA journal_mode = WAL');
  migrate(db);

  return db;
}

function migrate(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      email TEXT PRIMARY KEY,
      hashed_password TEXT NOT NULL,
      session_token TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  database.exec('DROP TRIGGER IF EXISTS users_updated_at');
  addColumnIfMissing(database, 'users', 'display_name', 'TEXT');
  addColumnIfMissing(database, 'users', 'avatar_url', 'TEXT');
  addColumnIfMissing(database, 'users', 'about', 'TEXT');

  database.exec(`
    CREATE TABLE IF NOT EXISTS ops_updates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Infrastructure',
      author TEXT NOT NULL DEFAULT 'Ops Team',
      priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High')),
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS ops_meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      pic TEXT NOT NULL DEFAULT 'Ops Team',
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'in progress', 'passed', 'failed', 'postponed')),
      attendees TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS ops_dns_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain TEXT NOT NULL,
      record_type TEXT NOT NULL CHECK (record_type IN ('A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV')),
      value TEXT NOT NULL,
      ttl INTEGER NOT NULL DEFAULT 3600,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'pending', 'failed')),
      priority INTEGER,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS closingan_metrics (
      period_type TEXT NOT NULL CHECK (period_type IN ('last7', 'previousMonth')),
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      host_id TEXT NOT NULL,
      server_name TEXT NOT NULL,
      center TEXT NOT NULL DEFAULT '-',
      location TEXT NOT NULL CHECK (location IN ('on-premise', 'cloud', 'unknown')),
      total_core INTEGER,
      ram_bytes REAL,
      cpu_average REAL,
      ram_average REAL,
      cpu_status TEXT NOT NULL DEFAULT '-',
      ram_status TEXT NOT NULL DEFAULT '-',
      collected_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (period_type, host_id)
    );
  `);

  seedOpsMeetings(database);
  seedOpsUpdates(database);
  seedDnsRecords(database);
  migrateLegacyUsers(database);
}

function addColumnIfMissing(database: Database.Database, table: string, column: string, definition: string): void {
  const columns = database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (columns.some((item) => item.name === column)) return;

  database.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

function seedOpsMeetings(database: Database.Database): void {
  const existingMeetings = database.prepare('SELECT COUNT(*) AS count FROM ops_meetings').get() as { count: number };
  if (existingMeetings.count > 0) return;

  const insertMeeting = database.prepare(`
    INSERT INTO ops_meetings (title, pic, scheduled_at, status, attendees, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const seedMeetings = [
    ['Weekly Infrastructure Sync', 'Adit', tomorrow.toISOString(), 'scheduled', 'Adit, Bima, Rina', 'Sync on server maintenance and DNS updates'],
    ['Q1 UAT Sign-off', 'Bima', nextWeek.toISOString(), 'in progress', 'Bima, QA Team, PM', 'Awaiting sign-off on staging deployment'],
  ] as const;

  for (const meeting of seedMeetings) {
    insertMeeting.run(...meeting);
  }
}

function seedOpsUpdates(database: Database.Database): void {
  const existingUpdates = database.prepare('SELECT COUNT(*) AS count FROM ops_updates').get() as { count: number };
  if (existingUpdates.count > 0) return;

  const insertUpdate = database.prepare(`
    INSERT INTO ops_updates (title, category, author, priority, details)
    VALUES (?, ?, ?, ?, ?)
  `);

  const seedUpdates = [
    ['DNS API staging changed', 'DNS', 'Adit', 'Normal', 'Updated staging DNS API target to the new gateway IP and verified propagation internally.'],
    ['New internal API gateway', 'Services', 'Bima', 'High', 'Provisioned internal API gateway for service-to-service traffic and initial routing tests.'],
    ['New staging server added', 'Servers', 'Rina', 'Low', 'Added stg-uat-03 to staging inventory for upcoming UAT validation.']
  ] as const;

  for (const update of seedUpdates) {
    insertUpdate.run(...update);
  }
}

function seedDnsRecords(database: Database.Database): void {
  const existingRecords = database.prepare('SELECT COUNT(*) AS count FROM ops_dns_records').get() as { count: number };
  if (existingRecords.count > 0) return;

  const insertRecord = database.prepare(`
    INSERT INTO ops_dns_records (domain, record_type, value, ttl, status, priority, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const seedRecords = [
    ['api.example.com', 'A', '192.168.1.100', 3600, 'active', null, 'Main API endpoint'],
    ['mail.example.com', 'A', '192.168.1.101', 3600, 'active', null, 'Mail server'],
    ['example.com', 'MX', 'mail.example.com', 3600, 'active', 10, 'Primary mail exchange'],
    ['cdn.example.com', 'CNAME', 'cdn-provider.net', 3600, 'active', null, 'CDN alias'],
    ['api-staging.example.com', 'A', '192.168.1.200', 3600, 'pending', null, 'Staging API - awaiting propagation'],
    ['example.com', 'TXT', 'v=spf1 include:_spf.google.com ~all', 3600, 'active', null, 'SPF record'],
  ] as const;

  for (const record of seedRecords) {
    insertRecord.run(...record);
  }
}

function migrateLegacyUsers(database: Database.Database): void {
  if (!existsSync(legacyUsersPath)) return;

  const existingUsers = database.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (existingUsers.count > 0) return;

  const legacyUsers = JSON.parse(readFileSync(legacyUsersPath, 'utf-8')) as User[];
  const insertUser = database.prepare(`
    INSERT OR IGNORE INTO users (email, hashed_password, session_token)
    VALUES (?, ?, ?)
  `);

  for (const user of legacyUsers) {
    if (!user.email || !user.hashedPassword) continue;
    insertUser.run(user.email.toLowerCase(), user.hashedPassword, user.sessionToken ?? null);
  }
}

export { getDatabase };

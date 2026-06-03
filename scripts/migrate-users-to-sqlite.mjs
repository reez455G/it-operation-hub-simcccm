import { existsSync, mkdirSync, readFileSync } from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

const dataDir = path.resolve('data');
const dbPath = path.join(dataDir, 'app.db');
const legacyUsersPath = path.resolve('src/lib/users.json');

mkdirSync(dataDir, { recursive: true });

const db = new Database(dbPath);
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    hashed_password TEXT NOT NULL,
    session_token TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
db.exec('DROP TRIGGER IF EXISTS users_updated_at');

function addColumnIfMissing(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (columns.some((item) => item.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

addColumnIfMissing('users', 'display_name', 'TEXT');
addColumnIfMissing('users', 'avatar_url', 'TEXT');
addColumnIfMissing('users', 'about', 'TEXT');

db.exec(`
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

const existingUpdates = db.prepare('SELECT COUNT(*) AS count FROM ops_updates').get();
if (existingUpdates.count === 0) {
  const insertUpdate = db.prepare(`
    INSERT INTO ops_updates (title, category, author, priority, details)
    VALUES (?, ?, ?, ?, ?)
  `);

  const seedUpdates = [
    ['DNS API staging changed', 'DNS', 'Adit', 'Normal', 'Updated staging DNS API target to the new gateway IP and verified propagation internally.'],
    ['New internal API gateway', 'Services', 'Bima', 'High', 'Provisioned internal API gateway for service-to-service traffic and initial routing tests.'],
    ['New staging server added', 'Servers', 'Rina', 'Low', 'Added stg-uat-03 to staging inventory for upcoming UAT validation.']
  ];

  for (const update of seedUpdates) {
    insertUpdate.run(...update);
  }
}

if (!existsSync(legacyUsersPath)) {
  console.log('No legacy users.json found. Schema is ready.');
  process.exit(0);
}

const legacyUsers = JSON.parse(readFileSync(legacyUsersPath, 'utf-8'));
const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (email, hashed_password, session_token)
  VALUES (?, ?, ?)
`);

let migrated = 0;
for (const user of legacyUsers) {
  if (!user.email || !user.hashedPassword) continue;
  const result = insertUser.run(user.email.toLowerCase(), user.hashedPassword, user.sessionToken ?? null);
  migrated += Number(result.changes ?? 0);
}

console.log(`SQLite database ready at ${dbPath}`);
console.log(`Migrated ${migrated} user(s) from ${legacyUsersPath}`);

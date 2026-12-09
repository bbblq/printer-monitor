import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { printerDisplayNameSql } from './printerName';

const dbPath = process.env.DB_PATH || path.join(process.cwd(), 'printers.db');

const globalForDb = globalThis as typeof globalThis & {
  __printerMonitorDb?: Database.Database;
  __printerMonitorDbSchemaReady?: boolean;
};

function getDb(): Database.Database {
  if (!globalForDb.__printerMonitorDb) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const instance = new Database(dbPath);
    instance.pragma('journal_mode = WAL');
    instance.pragma('busy_timeout = 5000');
    globalForDb.__printerMonitorDb = instance;
  }
  return globalForDb.__printerMonitorDb;
}

function safeAddColumn(database: Database.Database, sql: string) {
  try {
    database.exec(sql);
  } catch {
    // 列已存在时忽略错误
  }
}

export function ensureDbSchema() {
  if (globalForDb.__printerMonitorDbSchemaReady) return;
  if (process.env.NEXT_PHASE === 'phase-production-build') return;

  const database = getDb();

  database.exec(`
    CREATE TABLE IF NOT EXISTS printers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      brand TEXT,
      model TEXT,
      ip TEXT UNIQUE,
      location TEXT,
      display_order INTEGER DEFAULT 0,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      consumable_model TEXT,
      driver_url TEXT
    );

    CREATE TABLE IF NOT EXISTS supplies_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      printer_id INTEGER,
      color TEXT,
      level INTEGER,
      max_capacity INTEGER,
      is_binary INTEGER DEFAULT 0,
      source TEXT DEFAULT 'auto',
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      replaced_at DATETIME,
      remark TEXT,
      FOREIGN KEY(printer_id) REFERENCES printers(id)
    );

    CREATE TABLE IF NOT EXISTS printer_status (
      printer_id INTEGER PRIMARY KEY,
      status TEXT,
      is_online INTEGER,
      sys_descr TEXT,
      last_updated DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(printer_id) REFERENCES printers(id)
    );

    CREATE TABLE IF NOT EXISTS supplies_current (
      printer_id INTEGER,
      color TEXT,
      level INTEGER,
      max_capacity INTEGER,
      is_binary INTEGER DEFAULT 0,
      supply_type TEXT DEFAULT 'toner',
      FOREIGN KEY(printer_id) REFERENCES printers(id),
      UNIQUE(printer_id, color)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS model_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      brand TEXT,
      model_pattern TEXT NOT NULL,
      priority INTEGER DEFAULT 10,
      quirks TEXT NOT NULL,
      enabled INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // 兼容旧版数据库表的增量字段迁移
  safeAddColumn(database, `ALTER TABLE printers ADD COLUMN consumable_model TEXT`);
  safeAddColumn(database, `ALTER TABLE printers ADD COLUMN driver_url TEXT`);
  safeAddColumn(database, `ALTER TABLE supplies_current ADD COLUMN is_binary INTEGER DEFAULT 0`);
  safeAddColumn(database, `ALTER TABLE supplies_current ADD COLUMN supply_type TEXT DEFAULT 'toner'`);
  safeAddColumn(database, `ALTER TABLE supplies_history ADD COLUMN is_binary INTEGER DEFAULT 0`);
  safeAddColumn(database, `ALTER TABLE printer_status ADD COLUMN sys_descr TEXT`);

  safeAddColumn(database, `ALTER TABLE supplies_history ADD COLUMN replaced_at DATETIME`);
  try {
    database.exec(`UPDATE supplies_history SET replaced_at = recorded_at WHERE replaced_at IS NULL`);
  } catch {
    // 忽略异常
  }

  // 补齐旧数据里为空的打印机名称
  database.exec(`
    UPDATE printers
    SET name = ${printerDisplayNameSql('')}
    WHERE name IS NULL OR TRIM(name) = ''
  `);

  // 修正历史上可能被错误写入为负数的二元耗材余量
  database.exec(`
    UPDATE supplies_current
    SET level = 100, max_capacity = 100, is_binary = 1
    WHERE level = -3
  `);

  globalForDb.__printerMonitorDbSchemaReady = true;
}

ensureDbSchema();

const db = {
  prepare: (sql: string) => {
    ensureDbSchema();
    return getDb().prepare(sql);
  },
  exec: (sql: string) => {
    ensureDbSchema();
    return getDb().exec(sql);
  },
  transaction: <Args extends unknown[], Return>(fn: (...args: Args) => Return) => {
    ensureDbSchema();
    return getDb().transaction(fn);
  },
  pragma: (sql: string) => {
    ensureDbSchema();
    return getDb().pragma(sql);
  },
};

export default db;

export function seedDefaultSettings() {
  const seedSetting = (key: string, value: string) => {
    db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').run(key, value);
  };

  seedSetting('system_title', 'Printer Monitor');
  seedSetting('system_logo', '');
  seedSetting('refresh_interval', '15');
  seedSetting('admin_password', 'admin');
  seedSetting('timezone', 'Asia/Shanghai');

  const existingSecret = db.prepare("SELECT value FROM settings WHERE key = 'auth_secret'").get() as
    | { value: string }
    | undefined;
  if (!existingSecret || !existingSecret.value) {
    const secret = crypto.randomBytes(32).toString('hex');
    db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run('auth_secret', secret);
  }
}

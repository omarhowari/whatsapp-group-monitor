import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONFIG_PATH = process.env.WGM_CONFIG || path.join(ROOT, 'config.json');
export const DATA_DIR = process.env.WGM_DATA_DIR || path.join(ROOT, 'data');
export const AUTH_DIR = process.env.WGM_AUTH_DIR || path.join(ROOT, 'auth');
export const REPORTS_DIR = process.env.WGM_REPORTS_DIR || path.join(ROOT, 'reports');
export const DB_PATH = path.join(DATA_DIR, 'monitor.db');

export function ensureDirs() {
  for (const dir of [DATA_DIR, AUTH_DIR, REPORTS_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

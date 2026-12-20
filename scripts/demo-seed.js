import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const demoDir = path.join(ROOT, '.demo');
fs.rmSync(demoDir, { recursive: true, force: true });

process.env.WGM_DATA_DIR = path.join(demoDir, 'data');
process.env.WGM_AUTH_DIR = path.join(demoDir, 'auth');
process.env.WGM_REPORTS_DIR = path.join(demoDir, 'reports');
process.env.WGM_CONFIG = path.join(demoDir, 'no-config.json');

const { applyTimezone } = await import('../src/time.js');
const { saveMessage, upsertGroup, closeDb } = await import('../src/db.js');
const { loadConfig } = await import('../src/config.js');
const { seedSampleData } = await import('./sample-data.js');
const { generateReport } = await import('../src/reporter.js');

const cfg = loadConfig();
applyTimezone(cfg.timezone);

const seeded = seedSampleData({ saveMessage, upsertGroup });
console.log(`(تجربة) تم إدخال ${seeded.inserted} رسالة وهمية في ${seeded.groups} مجموعتين\n`);

const result = await generateReport({ period: 'daily', scheduled: false, cfg });
console.log(result.markdown);
console.log(`\n(تجربة) تم حفظ التقرير في: ${result.filePath}`);
closeDb();

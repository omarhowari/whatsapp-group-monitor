import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const outRoot = path.join(ROOT, 'release-tmp');
fs.mkdirSync(outRoot, { recursive: true });

const appPaths = await packager({
  dir: ROOT,
  name: 'WhatsAppGroupMonitor',
  appVersion: pkg.version,
  platform: 'win32',
  arch: 'x64',
  out: outRoot,
  overwrite: true,
  asar: true,
  prune: true,
  icon: path.join(ROOT, 'desktop', 'assets', 'icon.ico'),
  extraResource: [path.join(ROOT, 'config.json')],
  ignore: [
    /^\/(data|auth|reports|release|release-tmp[^/]*|\.demo|\.smoke|\.git|android|scripts|node_modules\/\.cache)(\/|$)/,
    /^\/desktop\/scripts(\/|$)/,
    /^\/\.env$/,
    /^\/README\.md$/,
    /^\/start\.cmd$/,
    /^\/package-lock\.json$/
  ],
  win32metadata: {
    CompanyName: 'WhatsApp Group Monitor',
    FileDescription: 'مراقب مجموعات واتساب — تحليل المشاكل وتقارير دورية',
    ProductName: 'مراقب مجموعات واتساب',
    InternalName: 'WhatsAppGroupMonitor',
    OriginalFilename: 'WhatsAppGroupMonitor.exe'
  }
});

for (const dir of appPaths) {
  console.log('تم إنشاء تطبيق سطح المكتب:', dir);
  console.log('الملف التنفيذي:', path.join(dir, 'WhatsAppGroupMonitor.exe'));
}

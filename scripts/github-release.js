/* ينشر إصداراً على GitHub مع ملفات التحديث الثابتة:
   WhatsAppGroupMonitor-win.zip (Windows) و WGMonitor.apk (Android).
   الاستخدام: npm run release:github [-- --build] [--repo owner/name] [--notes "نص"] */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DEFAULT_REPO, DESKTOP_ASSET, ANDROID_ASSET } from '../src/updater.js';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(scriptDir, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(pkg.version || '').trim();
const tag = `v${version}`;
const releaseDir = path.join(root, 'release');
const desktopDir = path.join(root, 'release-tmp', 'WhatsAppGroupMonitor-win32-x64');
const zipPath = path.join(releaseDir, DESKTOP_ASSET);
const apkPath = path.join(releaseDir, `WGMonitor-${tag}.apk`);

function argValue(name) {
  const i = process.argv.indexOf(name);
  if (i >= 0 && i + 1 < process.argv.length) return process.argv[i + 1];
  const pref = name + '=';
  const hit = process.argv.find((a) => a.startsWith(pref));
  return hit ? hit.slice(pref.length) : null;
}

const repo = argValue('--repo') || process.env.WGM_REPO || DEFAULT_REPO;
const doBuild = process.argv.includes('--build');
let notes = argValue('--notes');
const notesFile = argValue('--notes-file');
if (!notes && notesFile) notes = fs.readFileSync(path.resolve(notesFile), 'utf8');

if (!/^\d+\.\d+\.\d+/.test(version)) {
  console.error('package.json لا يحتوي إصداراً صالحاً: ' + version);
  process.exit(1);
}

function gitCredentialToken() {
  try {
    const r = spawnSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      windowsHide: true
    });
    if (r.status !== 0) return '';
    const m = /^password=(.+)$/m.exec(r.stdout || '');
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}

function getToken() {
  return process.env.GITHUB_TOKEN || process.env.GH_TOKEN || gitCredentialToken();
}

function runNpm(script) {
  console.log(`> npm run ${script}`);
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['run', script], { cwd: root, stdio: 'inherit', windowsHide: true, shell: process.platform === 'win32' });
  if (r.error) throw new Error(r.error.message);
  if (r.status !== 0) throw new Error(`npm run ${script} exited with ${r.status}`);
}

function newestMtime(dir) {
  let max = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else {
        const t = fs.statSync(p).mtimeMs;
        if (t > max) max = t;
      }
    }
  }
  return max;
}

function ensureZip() {
  if (!fs.existsSync(desktopDir)) {
    throw new Error('مجلد نسخة سطح المكتب غير موجود: ' + desktopDir + '\nشغّل: npm run desktop:package');
  }
  const need = !fs.existsSync(zipPath) || fs.statSync(zipPath).mtimeMs < newestMtime(desktopDir);
  if (!need) {
    console.log('Desktop zip is up to date: ' + path.basename(zipPath));
    return;
  }
  console.log('Compressing desktop build...');
  try {
    fs.rmSync(zipPath, { force: true });
  } catch {
    /* تجاهل */
  }
  const ps = `Compress-Archive -Path '${desktopDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    encoding: 'utf8',
    windowsHide: true
  });
  if (r.status !== 0 || !fs.existsSync(zipPath)) {
    const detail = (r.stderr || r.stdout || r.error?.message || '').trim();
    throw new Error('تعذر ضغط نسخة سطح المكتب (تأكد من إغلاق التطبيق إن كان يعمل).\n' + detail);
  }
  const mb = (fs.statSync(zipPath).size / 1024 / 1024).toFixed(1);
  console.log(`Desktop zip ready: ${path.basename(zipPath)} (${mb} MB)`);
}

function defaultNotes() {
  return [
    `## مراقب مجموعات واتساب ${tag}`,
    '',
    '- تطبيق سطح مكتب (Windows) وتطبيق أندرويد لمراقبة مجموعات واتساب.',
    '- يحفظ رسائل المجموعات ويحلل المشاكل والصعوبات ويقترح حلولاً بالعربية.',
    '- تقارير دورية: كل ساعة / يومي / شهري مع إشعارات عند الجاهزية.',
    '- تحليل اختياري عبر أي واجهة متوافقة مع OpenAI.',
    '- يتحقق تلقائياً من وجود تحديث على GitHub ويعرض إشعاراً ورابط تحميل.',
    '',
    '### التحميل',
    `- **Windows**: \`${DESKTOP_ASSET}\` — فك الضغط ثم شغّل \`WhatsAppGroupMonitor.exe\`.`,
    `- **Android**: \`${ANDROID_ASSET}\` — اسمح بالتثبيت من مصادر غير معروفة ثم ثبّت التطبيق.`
  ].join('\n');
}

async function main() {
  const token = getToken();
  if (!token) {
    throw new Error('لا يوجد رمز GitHub. عيّن GITHUB_TOKEN أو سجّل الدخول عبر git credential.');
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('اسم المستودع غير صالح: ' + repo);

  if (doBuild) {
    runNpm('desktop:package');
    runNpm('android:build');
  }

  if (!fs.existsSync(apkPath)) {
    throw new Error('ملف APK غير موجود: ' + apkPath + '\nشغّل: npm run android:build');
  }
  ensureZip();

  const apiBase = `https://api.github.com/repos/${repo}`;
  const commonHeaders = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'wgm-release-script',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  const api = async (url, opts = {}) => {
    const res = await fetch(url.startsWith('http') ? url : apiBase + url, {
      method: opts.method || 'GET',
      headers: { ...commonHeaders, ...(opts.headers || {}) },
      body: opts.body,
      duplex: opts.duplex
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* ليست JSON */
    }
    if (!res.ok) {
      throw new Error(`${opts.method || 'GET'} ${url} -> ${res.status} ${json?.message || text.slice(0, 300)}`);
    }
    return json;
  };

  console.log(`Ensuring release ${tag} in ${repo}...`);
  let release = null;
  try {
    release = await api(`/releases/tags/${tag}`);
  } catch (err) {
    if (!String(err.message).includes('-> 404')) throw err;
  }
  if (!release) {
    release = await api('/releases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        target_commitish: 'main',
        name: `مراقب مجموعات واتساب ${tag}`,
        body: notes || defaultNotes(),
        draft: false,
        prerelease: false
      })
    });
    console.log('Created release: ' + release.html_url);
  } else {
    console.log('Release already exists: ' + release.html_url);
    if (notes) {
      release = await api(`/releases/${release.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: notes })
      });
    }
  }

  const existingAssets = await api(`/releases/${release.id}/assets?per_page=100`);
  const uploadAsset = async (assetName, filePath) => {
    const old = existingAssets.find((a) => a.name === assetName);
    if (old) {
      console.log(`Removing old asset ${assetName}...`);
      await api(`/releases/assets/${old.id}`, { method: 'DELETE' });
    }
    const sizeMb = (fs.statSync(filePath).size / 1024 / 1024).toFixed(1);
    console.log(`Uploading ${assetName} (${sizeMb} MB)...`);
    const url = `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
    await api(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(fs.statSync(filePath).size)
      },
      body: fs.createReadStream(filePath),
      duplex: 'half'
    });
    console.log(`Uploaded ${assetName}`);
  };

  await uploadAsset(DESKTOP_ASSET, zipPath);
  await uploadAsset(ANDROID_ASSET, apkPath);

  const finalRel = await api(`/releases/${release.id}`);
  console.log('\n=== Published ===');
  console.log('Release: ' + finalRel.html_url);
  for (const a of finalRel.assets || []) {
    console.log(`- ${a.name} (${(a.size / 1024 / 1024).toFixed(1)} MB)`);
  }
  console.log(`Latest links:\n  https://github.com/${repo}/releases/latest/download/${DESKTOP_ASSET}\n  https://github.com/${repo}/releases/latest/download/${ANDROID_ASSET}`);
}

try {
  await main();
} catch (err) {
  console.error('GITHUB RELEASE ERROR:', (err && err.message) || err);
  process.exit(1);
}

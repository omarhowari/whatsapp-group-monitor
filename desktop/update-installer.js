import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const EXE_NAME = 'WhatsAppGroupMonitor.exe';

export function resolveUpdateRoot(dir) {
  const direct = path.join(dir, EXE_NAME);
  if (fs.existsSync(direct) && fs.existsSync(path.join(dir, 'resources', 'app.asar'))) return dir;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    return null;
  }
  for (const e of entries) {
    const sub = path.join(dir, e.name);
    if (fs.existsSync(path.join(sub, EXE_NAME)) && fs.existsSync(path.join(sub, 'resources', 'app.asar'))) return sub;
  }
  return null;
}

export async function downloadFile(url, dest, { onProgress } = {}) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': 'WhatsAppGroupMonitor-Updater' },
    signal: AbortSignal.timeout(15 * 60 * 1000)
  });
  if (!res.ok || !res.body) throw new Error(`فشل تنزيل التحديث (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const tmp = dest + '.part';
  const out = fs.createWriteStream(tmp);
  const reader = res.body.getReader();
  let received = 0;
  let lastReport = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const buf = Buffer.from(value);
      received += buf.length;
      if (!out.write(buf)) await new Promise((r) => out.once('drain', r));
      const now = Date.now();
      if (onProgress && now - lastReport > 200) {
        lastReport = now;
        onProgress({ received, total, percent: total ? Math.min(99, Math.round((received / total) * 100)) : null });
      }
    }
  } catch (err) {
    out.destroy();
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* تجاهل */
    }
    throw err;
  }
  await new Promise((resolve, reject) => {
    out.end(() => resolve());
    out.on('error', reject);
  });
  if (!received) throw new Error('ملف التحديث فارغ');
  fs.rmSync(dest, { force: true });
  fs.renameSync(tmp, dest);
  if (onProgress) onProgress({ received, total, percent: 100 });
  return { file: dest, size: received };
}

export function extractZip(zipPath, destDir) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  const tarExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  if (fs.existsSync(tarExe)) {
    const r = spawnSync(tarExe, ['-xf', zipPath, '-C', destDir], { windowsHide: true, encoding: 'utf8' });
    if (r.status === 0) return;
  }
  const ps = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`
    ],
    { windowsHide: true, encoding: 'utf8' }
  );
  if (ps.status !== 0) {
    throw new Error('تعذر فك ضغط التحديث: ' + String(ps.stderr || ps.stdout || '').trim().slice(0, 200));
  }
}

export function writeUpdaterScript(scriptPath, { pid, sourceDir, targetDir, exePath }) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  const ps = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    `Wait-Process -Id ${Number(pid)} -Timeout 60`,
    'Start-Sleep -Milliseconds 600',
    `$source = ${q(sourceDir)}`,
    `$target = ${q(targetDir)}`,
    `$exe = ${q(exePath)}`,
    '$ok = $false',
    '$quote = [char]34',
    'for ($i = 0; $i -lt 30 -and -not $ok; $i++) {',
    "  $argLine = $quote + $source + $quote + ' ' + $quote + $target + $quote + ' /E /IS /IT /R:1 /W:1 /NFL /NDL /NJH /NJS /NP'",
    '  $p = Start-Process -FilePath (Join-Path $env:SystemRoot "System32\\robocopy.exe") -ArgumentList $argLine -Wait -PassThru -WindowStyle Hidden',
    '  if ($p -and $p.ExitCode -lt 8) { $ok = $true } else { Start-Sleep -Milliseconds 1000 }',
    '}',
    'if ($ok) {',
    '  Start-Process -FilePath $exe',
    '  Remove-Item -LiteralPath (Split-Path $source -Parent) -Recurse -Force',
    '  Remove-Item -LiteralPath $PSCommandPath -Force',
    '}'
  ].join('\r\n');
  fs.mkdirSync(path.dirname(scriptPath), { recursive: true });
  fs.writeFileSync(scriptPath, '\ufeff' + ps, 'utf8');
  return scriptPath;
}

export function spawnUpdater(scriptPath) {
  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
    { detached: true, stdio: 'ignore', windowsHide: true }
  );
  child.unref();
}

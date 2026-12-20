export const DEFAULT_REPO = 'omarhowari/whatsapp-group-monitor';
export const DESKTOP_ASSET = 'WhatsAppGroupMonitor-win.zip';
export const ANDROID_ASSET = 'WGMonitor.apk';

export function normalizeVersion(value) {
  const raw = String(value == null ? '' : value).trim().replace(/^v/i, '');
  const cut = raw.search(/[-+]/);
  return (cut >= 0 ? raw.slice(0, cut) : raw).trim();
}

export function compareVersions(a, b) {
  const pa = normalizeVersion(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b).split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function isNewerVersion(current, latest) {
  const l = normalizeVersion(latest);
  if (!l) return false;
  const c = normalizeVersion(current);
  if (!c) return true;
  return compareVersions(l, c) > 0;
}

export function releaseAssetUrl(release, assetName, fallback) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  const hit = assets.find((a) => a && a.name === assetName && a.browser_download_url);
  return hit ? hit.browser_download_url : fallback;
}

export function parseRelease(release, currentVersion, repo = DEFAULT_REPO) {
  const latest = normalizeVersion(release && (release.tag_name || release.name));
  const htmlUrl = (release && release.html_url) || `https://github.com/${repo}/releases`;
  return {
    current: normalizeVersion(currentVersion),
    latest,
    hasUpdate: isNewerVersion(currentVersion, latest),
    url: htmlUrl,
    downloadUrl: releaseAssetUrl(release, DESKTOP_ASSET, htmlUrl),
    androidDownloadUrl: releaseAssetUrl(release, ANDROID_ASSET, htmlUrl),
    notes: String((release && release.body) || '').trim().slice(0, 2000),
    name: String((release && (release.name || release.tag_name)) || '').trim(),
    publishedAt: (release && release.published_at) || '',
    repo,
    releaseUrl: htmlUrl
  };
}

export async function fetchLatestRelease(repo = DEFAULT_REPO, opts = {}) {
  const fetchImpl = opts.fetchImpl || fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs || 15000);
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `WhatsAppGroupMonitor/${opts.currentVersion || '0'}`
      },
      signal: controller.signal
    });
    if (res.status === 404) throw new Error('لا يوجد إصدار منشور بعد');
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function checkForUpdate(currentVersion, repo = DEFAULT_REPO, opts = {}) {
  const release = await fetchLatestRelease(repo, { ...opts, currentVersion });
  return parseRelease(release, currentVersion, repo);
}

function audioFileName(mimeType) {
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'audio.mp3';
  if (mime.includes('mp4') || mime.includes('m4a')) return 'audio.m4a';
  if (mime.includes('wav')) return 'audio.wav';
  if (mime.includes('webm')) return 'audio.webm';
  if (mime.includes('ogg') || mime.includes('opus')) return 'audio.ogg';
  return 'audio.ogg';
}

export function resolveTranscription(cfg) {
  const llm = cfg?.analysis?.llm || {};
  const tr = cfg?.analysis?.transcription || {};
  const enabled = tr.enabled !== false;
  const baseUrl = String(tr.baseUrl || llm.baseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  const apiKey = String(tr.apiKey || llm.apiKey || '').trim();
  const model = String(tr.model || 'whisper-1').trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(baseUrl);
  return { enabled, configured: enabled && !!baseUrl && !!model && (!!apiKey || isLocal), baseUrl, apiKey, model };
}

export async function transcribeAudioBuffer(buffer, { mimeType = 'audio/ogg', cfg, fetchImpl = fetch } = {}) {
  if (!buffer || !buffer.length) return null;
  const conf = resolveTranscription(cfg);
  if (!conf.configured) return null;
  const form = new FormData();
  form.append('model', conf.model);
  form.append('file', new Blob([buffer], { type: mimeType }), audioFileName(mimeType));
  form.append('response_format', 'json');
  const headers = {};
  if (conf.apiKey) headers.Authorization = `Bearer ${conf.apiKey}`;
  const res = await fetchImpl(`${conf.baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers,
    body: form,
    signal: AbortSignal.timeout(120_000)
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const text = String(data?.text || '').trim();
  return text || null;
}

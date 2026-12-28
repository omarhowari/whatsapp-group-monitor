import fs from 'node:fs';
import { CONFIG_PATH } from './paths.js';

export const DEFAULT_CONFIG = {
  timezone: 'Asia/Damascus',
  groups: { mode: 'all', include: [], exclude: [] },
  schedules: [
    { id: 'hourly', period: 'hourly', enabled: false },
    { id: 'daily-evening', period: 'daily', time: '21:00', enabled: true },
    { id: 'monthly-first', period: 'monthly', day: 1, time: '09:00', enabled: true }
  ],
  analysis: {
    maxMessagesPerReport: 400,
    maxLlmChars: 24000,
    llm: { enabled: true, baseUrl: '', apiKey: '', model: '' },
    transcription: { enabled: true, baseUrl: '', apiKey: '', model: 'whisper-1' }
  }
};

function mergeConfig(raw) {
  const schedules = Array.isArray(raw.schedules) && raw.schedules.length
    ? raw.schedules
    : DEFAULT_CONFIG.schedules;
  return {
    timezone: raw.timezone || DEFAULT_CONFIG.timezone,
    phone: raw.phone || '',
    groups: { ...DEFAULT_CONFIG.groups, ...(raw.groups || {}) },
    schedules,
    analysis: {
      ...DEFAULT_CONFIG.analysis,
      ...(raw.analysis || {}),
      llm: { ...DEFAULT_CONFIG.analysis.llm, ...(raw.analysis?.llm || {}) },
      transcription: { ...DEFAULT_CONFIG.analysis.transcription, ...(raw.analysis?.transcription || {}) }
    }
  };
}

export function loadConfig() {
  let raw = {};
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    } catch (err) {
      throw new Error(`تعذر قراءة ملف الإعدادات ${CONFIG_PATH}: ${err.message}`);
    }
  }
  const cfg = mergeConfig(raw);
  const llm = cfg.analysis.llm;
  if (process.env.LLM_BASE_URL) llm.baseUrl = process.env.LLM_BASE_URL;
  if (process.env.LLM_API_KEY) llm.apiKey = process.env.LLM_API_KEY;
  if (process.env.LLM_MODEL) llm.model = process.env.LLM_MODEL;
  if (!llm.baseUrl) llm.baseUrl = 'https://api.openai.com/v1';
  const tr = cfg.analysis.transcription;
  if (process.env.TRANSCRIBE_BASE_URL) tr.baseUrl = process.env.TRANSCRIBE_BASE_URL;
  if (process.env.TRANSCRIBE_API_KEY) tr.apiKey = process.env.TRANSCRIBE_API_KEY;
  if (process.env.TRANSCRIBE_MODEL) tr.model = process.env.TRANSCRIBE_MODEL;
  return cfg;
}

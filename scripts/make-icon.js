import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

/* ------------------------------ الرسم (فضاء 256×256) ------------------------------ */

function hex(h) {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function inRoundRect(px, py, cx, cy, hw, hh, r) {
  const dx = Math.abs(px - cx) - (hw - r);
  const dy = Math.abs(py - cy) - (hh - r);
  if (dx > r || dy > r) return false;
  if (dx <= 0 || dy <= 0) return dx <= r && dy <= r;
  return dx * dx + dy * dy <= r * r;
}

function inCircle(px, py, cx, cy, r) {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= r * r;
}

function inTriangle(px, py, a, b, c) {
  const d1 = (px - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (py - b[1]);
  const d2 = (px - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (py - c[1]);
  const d3 = (px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1]);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
}

const BG_TOP = hex('#0C3A31');
const BG_BOTTOM = hex('#071412');
const RIM_A = hex('#B9A779');
const RIM_B = hex('#8A7450');
const GOLD_TOP = hex('#D3C294');
const GOLD_BOTTOM = hex('#B9A779');
const SAND = hex('#F7F4F0');
const RED = hex('#CE1126');
const INK = hex('#0F231F');

const TAIL = [
  [62, 164],
  [58, 216],
  [112, 170]
];

const BARS = [
  { cx: 95, h: 26, hw: 9 },
  { cx: 128, h: 46, hw: 9 },
  { cx: 161, h: 66, hw: 9 }
];
const BAR_BOTTOM = 152;

function sample(px, py) {
  const inOuter = inRoundRect(px, py, 128, 128, 121, 121, 56);
  if (!inOuter) return null;
  const inInner = inRoundRect(px, py, 128, 128, 116, 116, 51);
  if (!inInner) {
    return mix(RIM_A, RIM_B, clamp01(py / 256));
  }
  let color = mix(BG_TOP, BG_BOTTOM, clamp01((py - 8) / 240));

  const inBubble = inRoundRect(px, py, 128, 112, 82, 56, 34) || inTriangle(px, py, TAIL[0], TAIL[1], TAIL[2]);
  if (inBubble) {
    color = mix(GOLD_TOP, GOLD_BOTTOM, clamp01((py - 56) / 160));
    for (const b of BARS) {
      if (inRoundRect(px, py, b.cx, BAR_BOTTOM - b.h / 2, b.hw, b.h / 2, Math.min(9, b.h / 2))) {
        color = py < BAR_BOTTOM - b.h + 4 ? SAND : mix(SAND, [225, 220, 210], 0.35);
      }
    }
  }

  if (inCircle(px, py, 205, 57, 27)) {
    color = SAND;
  }
  if (inCircle(px, py, 205, 57, 21)) {
    color = RED;
    if (inRoundRect(px, py, 205, 50, 2.6, 8, 2.6) || inCircle(px, py, 205, 66, 3.1)) {
      color = INK;
      if (inRoundRect(px, py, 205, 50, 2.6, 8, 2.6)) color = SAND;
      if (inCircle(px, py, 205, 66, 3.1)) color = SAND;
    }
  }
  return color;
}

function renderRgba(size) {
  const SS = 3;
  const W = size * SS;
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = ((x * SS + sx + 0.5) / W) * 256;
          const py = ((y * SS + sy + 0.5) / W) * 256;
          const c = sample(px, py);
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a += 1;
          }
        }
      }
      const n = SS * SS;
      const i = (y * size + x) * 4;
      if (a > 0) {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
        out[i + 3] = Math.round((a / n) * 255);
      }
    }
  }
  return out;
}

function buildIco(pngBuffers) {
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);
  const entries = [];
  let offset = 6 + count * 16;
  pngBuffers.forEach(({ size, png }) => {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e[2] = 0;
    e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += png.length;
  });
  return Buffer.concat([header, ...entries, ...pngBuffers.map((p) => p.png)]);
}

function writeIfChanged(file, buf) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) {
    try {
      if (fs.readFileSync(file).equals(buf)) return;
    } catch {
      /* نعيد الكتابة */
    }
  }
  fs.writeFileSync(file, buf);
}

const renderCache = new Map();
function pngFor(size) {
  if (!renderCache.has(size)) {
    renderCache.set(size, encodePng(size, size, renderRgba(size)));
  }
  return renderCache.get(size);
}

const desktopDir = path.join(ROOT, 'desktop', 'assets');
writeIfChanged(path.join(desktopDir, 'icon.png'), pngFor(256));
writeIfChanged(
  path.join(desktopDir, 'icon.ico'),
  buildIco([16, 32, 48, 64, 128, 256].map((size) => ({ size, png: pngFor(size) })))
);

const densities = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192]
];
for (const [density, size] of densities) {
  writeIfChanged(path.join(ROOT, 'android', 'res', `mipmap-${density}`, 'ic_launcher.png'), pngFor(size));
}

console.log('icons written');

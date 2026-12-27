/**
 * Tạo icon PNG chuẩn cho Chrome Extension (16x16, 48x48, 128x128) bằng Node.js thuần.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '../public/icons');
mkdirSync(iconsDir, { recursive: true });

// Bảng CRC32 để ghi chunk PNG hợp lệ
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp((pax * bax + pay * bay) / (bax * bax + bay * bay), 0, 1);
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const boxHalf = size * 0.44;
  const radius = size * 0.24;
  const stroke = Math.max(1.2, size * 0.085);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const px = x + 0.5 - half;
      const py = y + 0.5 - half;
      const idx = (y * size + x) * 4;

      const dBox = sdRoundedBox(px, py, boxHalf, boxHalf, radius);
      const bgAlpha = clamp(0.5 - dBox, 0, 1);
      if (bgAlpha <= 0) {
        rgba[idx + 3] = 0;
        continue;
      }

      // Gradient nền từ xanh lam đậm (#0F172A) sang xanh ngọc (#0D9488)
      const t = clamp((x + y) / (2 * size), 0, 1);
      let r = 15 + (13 - 15) * t;
      let g = 23 + (148 - 23) * t;
      let b = 42 + (136 - 42) * t;

      // Vẽ icon mũi tên tải xuống + khay hứng màu trắng sáng
      const s = size;
      const dStem = sdSegment(px, py, 0, -s * 0.22, 0, s * 0.09) - stroke * 0.55;
      const dLeft = sdSegment(px, py, -s * 0.14, -s * 0.03, 0, s * 0.11) - stroke * 0.55;
      const dRight = sdSegment(px, py, s * 0.14, -s * 0.03, 0, s * 0.11) - stroke * 0.55;
      const dTrayBottom = sdSegment(px, py, -s * 0.21, s * 0.22, s * 0.21, s * 0.22) - stroke * 0.52;
      const dTrayLeft = sdSegment(px, py, -s * 0.21, s * 0.14, -s * 0.21, s * 0.22) - stroke * 0.52;
      const dTrayRight = sdSegment(px, py, s * 0.21, s * 0.14, s * 0.21, s * 0.22) - stroke * 0.52;

      const dFg = Math.min(dStem, dLeft, dRight, dTrayBottom, dTrayLeft, dTrayRight);
      const fgAlpha = clamp(0.5 - dFg, 0, 1);

      r = r * (1 - fgAlpha) + 248 * fgAlpha;
      g = g * (1 - fgAlpha) + 250 * fgAlpha;
      b = b * (1 - fgAlpha) + 252 * fgAlpha;

      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 48, 128]) {
  const png = renderIcon(size);
  writeFileSync(resolve(iconsDir, `icon${size}.png`), png);
}

console.log('Đã tạo icon PNG thành công tại public/icons/');

// Zero-dependency PNG decoder + pixel diff used by `visual-diff` / `shot-diff`.
// Supports non-interlaced 8-bit PNGs (gray, RGB, palette, gray+alpha, RGBA) — the formats browsers
// and Playwright produce. Anything else is reported as unsupported instead of failing the round.

import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePng(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) throw new Error('Not a PNG file.');
  let off = 8;
  let ihdr = null, plte = null, trns = null;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    if (len > buf.length - off - 12) throw new Error('PNG: chunk length exceeds file size.');
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    off += 12 + len;
    if (type === 'IHDR') {
      if (len !== 13) throw new Error('PNG: IHDR length must be 13.');
      ihdr = {
        width: data.readUInt32BE(0), height: data.readUInt32BE(4),
        bitDepth: data[8], colorType: data[9], compression: data[10], filter: data[11], interlace: data[12],
      };
    } else if (type === 'PLTE') plte = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
  }
  if (!ihdr) throw new Error('PNG: missing IHDR.');
  if (ihdr.bitDepth !== 8) throw new Error(`PNG bit depth ${ihdr.bitDepth} غير مدعوم (8-bit بس).`);
  if (ihdr.interlace !== 0) throw new Error('PNG interlaced غير مدعوم.');
  if (![0, 2, 3, 4, 6].includes(ihdr.colorType)) throw new Error(`PNG color type ${ihdr.colorType} غير مدعوم.`);
  if (!idat.length) throw new Error('PNG: missing IDAT.');
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ihdr.colorType];
  const { width, height } = ihdr;
  // Bound allocations before decompression (untrusted evidence can carry a PNG bomb).
  const MAX_DIM = 16384, MAX_PIXELS = 40_000_000;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_DIM || height > MAX_DIM || width * height > MAX_PIXELS) {
    throw new Error('PNG: dimensions too large (limit 16384px per side / 40MP).');
  }
  const stride = width * channels;
  const expectedRaw = height * (stride + 1);
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expectedRaw + 65536 });
  } catch (e) {
    throw new Error(`PNG: IDAT decompression failed or exceeds expected size (${e && e.code ? e.code : 'inflate'}).`);
  }
  if (raw.length < expectedRaw) throw new Error('PNG: IDAT أقصر من المتوقع.');
  const pixels = Buffer.alloc(height * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const line = raw.subarray(rowStart + 1, rowStart + 1 + stride);
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (v + paeth(a, b, c)) & 255;
      else if (filter !== 0) throw new Error(`PNG filter ${filter} غير معروف.`);
      out[x] = v;
    }
    prev = out;
  }
  // Normalize to RGBA for diffing.
  const rgba = Buffer.alloc(width * height * 4);
  if (ihdr.colorType === 6) {
    pixels.copy(rgba);
  } else if (ihdr.colorType === 2) {
    for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
      rgba[j] = pixels[i]; rgba[j + 1] = pixels[i + 1]; rgba[j + 2] = pixels[i + 2]; rgba[j + 3] = 255;
    }
  } else if (ihdr.colorType === 0) {
    for (let i = 0, j = 0; i < pixels.length; i += 1, j += 4) {
      const v = pixels[i]; rgba[j] = v; rgba[j + 1] = v; rgba[j + 2] = v; rgba[j + 3] = 255;
    }
  } else if (ihdr.colorType === 4) {
    for (let i = 0, j = 0; i < pixels.length; i += 2, j += 4) {
      const v = pixels[i]; rgba[j] = v; rgba[j + 1] = v; rgba[j + 2] = v; rgba[j + 3] = pixels[i + 1];
    }
  } else if (ihdr.colorType === 3) {
    if (!plte) throw new Error('PNG palette مفقود.');
    for (let i = 0, j = 0; i < pixels.length; i += 1, j += 4) {
      const idx = pixels[i];
      rgba[j] = plte[idx * 3] ?? 0; rgba[j + 1] = plte[idx * 3 + 1] ?? 0; rgba[j + 2] = plte[idx * 3 + 2] ?? 0;
      rgba[j + 3] = trns && idx < trns.length ? trns[idx] : 255;
    }
  }
  return { width, height, colorType: ihdr.colorType, data: rgba };
}

const r4 = (n) => Math.round(n * 10000) / 10000;

/**
 * Compare two PNG buffers. Returns pixel-diff stats + a coarse grid (default 12x8) of change ratios
 * designed for a compact heatmap in the report. `threshold` is the ratio at/below which the pair is
 * treated as "same"; `pixelTolerance` is the per-channel delta (0-255) that counts as a changed pixel.
 */
export function diffPngBuffers(baseBuf, candBuf, { threshold = 0.02, pixelTolerance = 24, gridCols = 12, gridRows = 8 } = {}) {
  let base, cand;
  try { base = decodePng(baseBuf); } catch (e) { return { status: 'unsupported', reason: `base: ${e.message}` }; }
  try { cand = decodePng(candBuf); } catch (e) { return { status: 'unsupported', reason: `candidate: ${e.message}` }; }
  if (base.width !== cand.width || base.height !== cand.height) {
    return {
      status: 'resized', ratio: 1, width: cand.width, height: cand.height,
      baseWidth: base.width, baseHeight: base.height, changedPixels: null, totalPixels: cand.width * cand.height,
      boundingBox: null, grid: null,
    };
  }
  const { width, height } = cand;
  const total = width * height;
  const gridCount = Array.from({ length: gridRows }, () => new Array(gridCols).fill(0));
  const gridTotal = Array.from({ length: gridRows }, () => new Array(gridCols).fill(0));
  let changed = 0, minX = width, minY = height, maxX = -1, maxY = -1;
  const b = base.data, c = cand.data;
  for (let y = 0; y < height; y++) {
    const gy = Math.min(gridRows - 1, Math.floor((y * gridRows) / height));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gridCols - 1, Math.floor((x * gridCols) / width));
      gridTotal[gy][gx]++;
      const i = (y * width + x) * 4;
      const dr = Math.abs(b[i] - c[i]), dg = Math.abs(b[i + 1] - c[i + 1]), db = Math.abs(b[i + 2] - c[i + 2]), da = Math.abs(b[i + 3] - c[i + 3]);
      if (Math.max(dr, dg, db, da) > pixelTolerance) {
        changed++;
        gridCount[gy][gx]++;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  const ratio = total ? changed / total : 0;
  const grid = gridCount.map((row, ry) => row.map((n, cx) => (gridTotal[ry][cx] ? r4(n / gridTotal[ry][cx]) : 0)));
  return {
    status: ratio <= threshold ? 'same' : 'changed',
    ratio: r4(ratio), changedPixels: changed, totalPixels: total, width, height,
    boundingBox: changed ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 } : null,
    grid,
  };
}

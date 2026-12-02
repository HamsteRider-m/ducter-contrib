// #374, D-PENDING (c): what the home checks in one frame of a custom clay figure, with no image
// library. A PNG is decoded here (node:zlib's inflate plus PNG's five row filters, ~150 lines): its
// alpha is measured, so a frame with no transparency, an uncut background or a figure lost in its
// frame is refused, and the figure's real bounding box gives its fit beside the pebble. A WebP is
// read only to its header (lossless and lossy WebP decoders are each far larger than this file):
// size, alpha flag, animation; its pixels are not measured (design/todo.md).
import { inflateSync } from "node:zlib";

/** Alpha at or below this is "not the figure" when measuring (tools/art/figures.py's bounds()). */
export const ALPHA_ON = 12;

export interface AlphaBox {
  /** The figure's bounding box in pixels: x0, y0 inclusive; x1, y1 exclusive. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type PngAlpha =
  | { ok: true; width: number; height: number; box: AlphaBox; minAlpha: number; cornersSolid: boolean }
  | { ok: false; reason: string };

const ADAM7: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0, 8, 8],
  [4, 0, 8, 8],
  [0, 4, 4, 8],
  [2, 0, 4, 4],
  [0, 2, 2, 4],
  [1, 0, 2, 2],
  [0, 1, 1, 2],
];

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

/** True when a PNG carries an `acTL` chunk (an animated PNG). */
export function isApng(buf: Buffer): boolean {
  let off = 8;
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;
    const next = off + 12 + len;
    if (next <= off) return false;
    off = next;
  }
  return false;
}

/**
 * Decodes a PNG's alpha and measures it: the smallest alpha, whether all four corners are solid,
 * and the bounding box of what is drawn. Any colour type, bit depth and interlace PNG allows.
 */
export function measurePngAlpha(buf: Buffer): PngAlpha {
  if (buf.length < 33 || buf.toString("ascii", 12, 16) !== "IHDR") return { ok: false, reason: "truncated PNG header" };
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const depth = buf[24]!;
  const colorType = buf[25]!;
  const interlace = buf[28]!;
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (!channels || ![1, 2, 4, 8, 16].includes(depth)) return { ok: false, reason: "unsupported PNG colour type or bit depth" };
  const idat: Buffer[] = [];
  let palAlpha: Buffer | undefined;
  let trns: Buffer | undefined;
  let off = 8;
  while (off + 12 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IDAT") idat.push(data);
    else if (type === "tRNS") (colorType === 3 ? (palAlpha = data) : (trns = data));
    else if (type === "IEND") break;
    const next = off + 12 + len;
    if (next <= off) break;
    off = next;
  }
  if (!idat.length) return { ok: false, reason: "PNG has no image data" };
  const bitsPP = channels * depth;
  const bytesPP = Math.max(1, bitsPP >> 3);
  const passes = interlace === 1 ? ADAM7 : ([[0, 0, 1, 1]] as const);
  let expected = 0;
  for (const [px, py, dx, dy] of passes) {
    const pw = Math.ceil((width - px) / dx);
    const ph = Math.ceil((height - py) / dy);
    if (pw > 0 && ph > 0) expected += ph * (1 + Math.ceil((pw * bitsPP) / 8));
  }
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1024 });
  } catch {
    return { ok: false, reason: "PNG image data can't be decoded" };
  }
  if (raw.length < expected) return { ok: false, reason: "PNG image data is truncated" };

  const alpha = new Uint8Array(width * height);
  const sample = (row: Uint8Array, i: number): number => {
    if (depth === 8) return row[i]!;
    if (depth === 16) return (row[i * 2]! << 8) | row[i * 2 + 1]!;
    const bit = i * depth;
    return (row[bit >> 3]! >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  const key = trns && colorType === 0 && trns.length >= 2 ? [trns.readUInt16BE(0)] : trns && colorType === 2 && trns.length >= 6 ? [trns.readUInt16BE(0), trns.readUInt16BE(2), trns.readUInt16BE(4)] : undefined;
  let at = 0;
  for (const [px, py, dx, dy] of passes) {
    const pw = Math.ceil((width - px) / dx);
    const ph = Math.ceil((height - py) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const rowBytes = Math.ceil((pw * bitsPP) / 8);
    let prev = new Uint8Array(rowBytes);
    for (let y = 0; y < ph; y++) {
      const filter = raw[at]!;
      const row = new Uint8Array(raw.subarray(at + 1, at + 1 + rowBytes));
      at += 1 + rowBytes;
      for (let i = 0; i < rowBytes; i++) {
        const a = i >= bytesPP ? row[i - bytesPP]! : 0;
        const b = prev[i]!;
        const c = i >= bytesPP ? prev[i - bytesPP]! : 0;
        if (filter === 1) row[i] = (row[i]! + a) & 255;
        else if (filter === 2) row[i] = (row[i]! + b) & 255;
        else if (filter === 3) row[i] = (row[i]! + ((a + b) >> 1)) & 255;
        else if (filter === 4) row[i] = (row[i]! + paeth(a, b, c)) & 255;
        else if (filter !== 0) return { ok: false, reason: "PNG row filter is invalid" };
      }
      prev = row;
      const yy = py + y * dy;
      for (let x = 0; x < pw; x++) {
        let al: number;
        if (colorType === 6 || colorType === 4) {
          const v = sample(row, x * channels + channels - 1);
          al = depth === 16 ? v >> 8 : v;
        } else if (colorType === 3) {
          const idx = sample(row, x);
          al = palAlpha && idx < palAlpha.length ? palAlpha[idx]! : 255;
        } else if (key) {
          let same = true;
          for (let ch = 0; ch < channels; ch++) if (sample(row, x * channels + ch) !== key[ch]) same = false;
          al = same ? 0 : 255;
        } else al = 255;
        alpha[yy * width + px + x * dx] = al;
      }
    }
  }

  let minAlpha = 255;
  let x0 = width;
  let y0 = height;
  let x1 = 0;
  let y1 = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const al = alpha[y * width + x]!;
      if (al < minAlpha) minAlpha = al;
      if (al > ALPHA_ON) {
        if (x < x0) x0 = x;
        if (x >= x1) x1 = x + 1;
        if (y < y0) y0 = y;
        if (y >= y1) y1 = y + 1;
      }
    }
  }
  const solid = (x: number, y: number) => alpha[y * width + x]! > ALPHA_ON;
  const cornersSolid = solid(0, 0) && solid(width - 1, 0) && solid(0, height - 1) && solid(width - 1, height - 1);
  return { ok: true, width, height, box: x1 > x0 ? { x0, y0, x1, y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 }, minAlpha, cornersSolid };
}

/** A WebP's RIFF chunks after the header: true when it carries ANIM or ANMF (an animated WebP). */
export function webpHasAnimation(buf: Buffer): boolean {
  let off = 12;
  while (off + 8 <= buf.length) {
    const type = buf.toString("ascii", off, off + 4);
    if (type === "ANIM" || type === "ANMF") return true;
    const len = buf.readUInt32LE(off + 4);
    const next = off + 8 + len + (len & 1);
    if (next <= off) return false;
    off = next;
  }
  return false;
}

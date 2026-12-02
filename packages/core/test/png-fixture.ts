// #374: real PNG frames for the custom figure tests (the home decodes and measures them).
import { deflateSync } from "node:zlib";

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/**
 * A real PNG (D-PENDING (c): the home decodes and measures it). colorType 6 draws a solid figure (an
 * upright ellipse `fill` of the frame tall, standing `foot` above the bottom) on a clear ground; 2 is
 * the same picture with no alpha at all. `ground` paints the background solid; `apng` adds an acTL
 * chunk. Out-of-bounds sizes get only a header (nothing reads past it).
 */
export function makePng(width: number, height: number, colorType: 2 | 4 | 6 = 6, o: { fill?: number; foot?: number; ground?: boolean; apng?: boolean; empty?: boolean } = {}): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const iend = chunk("IEND", Buffer.alloc(0));
  if (width < 64 || height < 64 || width > 2048 || height > 2048) return Buffer.concat([sig, chunk("IHDR", ihdr), iend]);
  const ch = colorType === 6 ? 4 : colorType === 4 ? 2 : 3;
  const fill = o.fill ?? 0.8;
  const foot = o.foot ?? 0.03;
  const h = fill * height;
  const w = h * 0.8;
  const cx = width / 2;
  const cy = height * (1 - foot) - h / 2;
  const raw = Buffer.alloc(height * (1 + width * ch));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * ch);
    for (let x = 0; x < width; x++) {
      const inside = !o.empty && ((x + 0.5 - cx) / (w / 2)) ** 2 + ((y + 0.5 - cy) / (h / 2)) ** 2 <= 1;
      const at = row + 1 + x * ch;
      if (ch === 4) raw.set(inside ? [255, 122, 46, 255] : o.ground ? [255, 244, 230, 255] : [0, 0, 0, 0], at);
      else if (ch === 2) raw.set(inside ? [180, 255] : [0, o.ground ? 255 : 0], at);
      else raw.set(inside ? [255, 122, 46] : [255, 244, 230], at);
    }
  }
  const actl = o.apng ? [chunk("acTL", Buffer.from([0, 0, 0, 2, 0, 0, 0, 0]))] : [];
  return Buffer.concat([sig, chunk("IHDR", ihdr), ...actl, chunk("IDAT", deflateSync(raw)), iend]);
}

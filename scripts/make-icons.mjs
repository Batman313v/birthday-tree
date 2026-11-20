// One-off generator for PWA icons + favicon assets.
// Usage: node scripts/make-icons.mjs
// Draws the app icon (white pine on terracotta) into PNGs using node:zlib only.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "client", "public");

// ---------- PNG encoder (RGBA, 8-bit) ----------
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
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- Icon drawing ----------
const BG = [154, 52, 18]; // #9a3412 terracotta
const FG = [255, 255, 255];

function inTriangle(x, y, cx, y0, y1, halfW) {
  if (y < y0 || y > y1) return false;
  return Math.abs(x - cx) <= (halfW * (y - y0)) / (y1 - y0);
}

// Pine tree in unit coordinates (0..1).
function inTree(x, y) {
  if (inTriangle(x, y, 0.5, 0.1, 0.42, 0.155)) return true;
  if (inTriangle(x, y, 0.5, 0.3, 0.62, 0.235)) return true;
  if (inTriangle(x, y, 0.5, 0.5, 0.82, 0.315)) return true;
  return x >= 0.455 && x <= 0.545 && y >= 0.8 && y <= 0.9; // trunk
}

function inRoundedRect(x, y, size, radius) {
  if (x < 0 || y < 0 || x >= size || y >= size) return false;
  const r = radius;
  const cx = x < r ? r : x > size - r ? size - r : x;
  const cy = y < r ? r : y > size - r ? size - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r || (x >= r && x <= size - r) || (y >= r && y <= size - r);
}

function drawIcon(size, { rounded, scale }) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = size * 0.225;
  const treeSize = size * scale;
  const ox = (size - treeSize) / 2;
  const oy = (size - treeSize) / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const i = (py * size + px) * 4;
      const inside = rounded ? inRoundedRect(px + 0.5, py + 0.5, size, radius) : true;
      let color = BG;
      let alpha = 255;
      if (!inside) {
        alpha = 0;
      } else {
        // supersample 2x2 for smoother edges
        let hits = 0;
        for (const [sx, sy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
          const u = (px + sx - ox) / treeSize;
          const v = (py + sy - oy) / treeSize;
          if (inTree(u, v)) hits++;
        }
        if (hits > 0) {
          color = FG;
          alpha = hits < 4 ? hits * 128 : 255;
        }
      }
      buf[i] = color[0];
      buf[i + 1] = color[1];
      buf[i + 2] = color[2];
      buf[i + 3] = alpha;
    }
  }
  return encodePng(size, size, buf);
}

mkdirSync(join(OUT, "icons"), { recursive: true });
const files = [
  [join(OUT, "icons", "icon-192.png"), drawIcon(192, { rounded: true, scale: 0.86 })],
  [join(OUT, "icons", "icon-512.png"), drawIcon(512, { rounded: true, scale: 0.86 })],
  [join(OUT, "icons", "icon-512-maskable.png"), drawIcon(512, { rounded: false, scale: 0.62 })],
  [join(OUT, "icons", "apple-touch-icon.png"), drawIcon(180, { rounded: false, scale: 0.78 })],
];
for (const [file, png] of files) {
  writeFileSync(file, png);
  console.log("wrote", file, png.length, "bytes");
}

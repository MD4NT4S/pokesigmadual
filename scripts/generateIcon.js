'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Pure-Node PNG encoder using built-in zlib
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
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
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter: None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mix(c1, c2, t) {
  const k = clamp(t);
  return [
    lerp(c1[0], c2[0], k),
    lerp(c1[1], c2[1], k),
    lerp(c1[2], c2[2], k),
    lerp(c1[3], c2[3], k),
  ];
}

function over(dst, src) {
  const sa = clamp(src[3]);
  const da = clamp(dst[3]);
  const outA = sa + da * (1 - sa);
  if (outA <= 1e-6) return [0, 0, 0, 0];
  return [
    (src[0] * sa + dst[0] * da * (1 - sa)) / outA,
    (src[1] * sa + dst[1] * da * (1 - sa)) / outA,
    (src[2] * sa + dst[2] * da * (1 - sa)) / outA,
    outA,
  ];
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Signed distance to rounded box centered at (0,0)
function sdRoundedBox(px, py, halfW, halfH, r) {
  const qx = Math.abs(px) - halfW + r;
  const qy = Math.abs(py) - halfH + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

// Render neon cyan/blue Pokéball on dark rounded squircle (2x2 supersampled)
function renderIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ];

  const aa = 1.4 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (const [ox, oy] of samples) {
        const u = ((x + 0.5 + ox) / size) * 2 - 1; // [-1, 1]
        const v = ((y + 0.5 + oy) / size) * 2 - 1; // [-1, 1]

        let col = [0, 0, 0, 0];

        // Outer squircle background
        const bgDist = sdRoundedBox(u, v, 0.94, 0.94, 0.36);
        const bgAlpha = 1 - smoothstep(-aa, aa, bgDist);
        if (bgAlpha > 0) {
          const gradT = clamp((v + 1) * 0.5);
          let bg = mix([8, 17, 36, 1], [15, 29, 58, 1], gradT);

          // Soft radial cyan glow behind Pokéball
          const distCenter = Math.hypot(u, v);
          const aura = Math.exp(-distCenter * distCenter * 3.2) * 0.42;
          bg = over(bg, [14, 165, 233, aura]);

          // Diagonal subtle violet tint bottom-right (nod to Conta 2)
          const aura2 = Math.exp(-(Math.hypot(u - 0.55, v - 0.55) ** 2) * 4.5) * 0.22;
          bg = over(bg, [99, 102, 241, aura2]);

          // Crisp neon cyan/blue border on squircle
          const borderWidth = 0.055;
          const borderMask = 1 - smoothstep(borderWidth - aa, borderWidth + aa, Math.abs(bgDist + 0.032));
          if (borderMask > 0) {
            const borderCol = mix([34, 211, 238, 0.92], [59, 130, 246, 0.85], clamp((u + v + 2) * 0.25));
            bg = over(bg, [borderCol[0], borderCol[1], borderCol[2], borderCol[3] * borderMask]);
          }

          col = [bg[0], bg[1], bg[2], bgAlpha];
        }

        // Pokéball geometry
        const rBall = 0.65;
        const dBall = Math.hypot(u, v);
        const ballAlpha = 1 - smoothstep(rBall - aa, rBall + aa, dBall);

        // Subtle outer glow around the Pokéball rim
        const rimGlow = Math.exp(-Math.pow((dBall - rBall) * 8.5, 2)) * 0.42 * bgAlpha;
        if (rimGlow > 0.001) {
          col = over(col, [34, 211, 238, rimGlow]);
        }

        if (ballAlpha > 0) {
          const bandHalf = 0.068;
          let ballCol;

          if (v < 0) {
            // Top half: electric cyan -> deep cobalt blue gradient
            const topT = clamp((u * 0.35 + v * 0.75 + 0.75) * 0.75);
            ballCol = mix([56, 232, 255, 1], [14, 116, 224, 1], topT);

            // Top hemisphere radial light
            const specDist = Math.hypot(u + 0.22, v + 0.28);
            const spec = Math.exp(-specDist * specDist * 9.5) * 0.55;
            ballCol = over(ballCol, [224, 252, 255, spec]);

            // Subtle crescent rim highlight
            const hlDist = Math.hypot(u + 0.14, v + 0.16);
            if (dBall < rBall - 0.06 && hlDist > 0.38 && hlDist < 0.47 && v < -0.18 && u < 0.12) {
              ballCol = over(ballCol, [255, 255, 255, 0.28]);
            }
          } else {
            // Bottom half: cool icy silver-white with subtle slate shading
            const botT = clamp(dBall / rBall);
            ballCol = mix([241, 248, 255, 1], [176, 200, 228, 1], Math.pow(botT, 1.35));
            const botShade = smoothstep(0.15, 0.8, v);
            ballCol = over(ballCol, [15, 23, 42, botShade * 0.16]);
          }

          // Inner dark outline just inside Pokéball edge
          const rimMask = smoothstep(rBall - 0.055 - aa, rBall - 0.055 + aa, dBall);
          ballCol = over(ballCol, [7, 15, 32, rimMask * 0.92]);

          // Horizontal center band
          const bandMask = 1 - smoothstep(bandHalf - aa, bandHalf + aa, Math.abs(v));
          ballCol = over(ballCol, [7, 14, 30, bandMask]);

          // Subtle cyan hairline glow along the center band edges
          const lineEdge = 1 - smoothstep(0.012 - aa * 0.5, 0.012 + aa * 0.5, Math.abs(Math.abs(v) - bandHalf));
          if (lineEdge > 0 && dBall < rBall - 0.04) {
            ballCol = over(ballCol, [34, 211, 238, lineEdge * 0.48]);
          }

          // Center outer ring (dark)
          const rOuterBtn = 0.22;
          const outerBtnMask = 1 - smoothstep(rOuterBtn - aa, rOuterBtn + aa, dBall);
          ballCol = over(ballCol, [7, 14, 30, outerBtnMask]);

          // Center glowing ring (cyan)
          const rMidBtn = 0.155;
          const midBtnMask = 1 - smoothstep(rMidBtn - aa, rMidBtn + aa, dBall);
          ballCol = over(ballCol, [34, 211, 238, midBtnMask]);

          // Center core (bright white-cyan)
          const rCoreBtn = 0.095;
          const coreBtnMask = 1 - smoothstep(rCoreBtn - aa, rCoreBtn + aa, dBall);
          const coreCol = mix([255, 255, 255, 1], [165, 243, 252, 1], clamp(dBall / rCoreBtn));
          ballCol = over(ballCol, [coreCol[0], coreCol[1], coreCol[2], coreBtnMask]);

          col = over(col, [ballCol[0], ballCol[1], ballCol[2], ballAlpha]);
        }

        accR += col[0] * col[3];
        accG += col[1] * col[3];
        accB += col[2] * col[3];
        accA += col[3];
      }

      const avgA = accA / samples.length;
      const i = (y * size + x) * 4;
      if (avgA > 1e-6) {
        rgba[i] = Math.round(clamp(accR / accA, 0, 255));
        rgba[i + 1] = Math.round(clamp(accG / accA, 0, 255));
        rgba[i + 2] = Math.round(clamp(accB / accA, 0, 255));
        rgba[i + 3] = Math.round(clamp(avgA * 255, 0, 255));
      } else {
        rgba[i] = 0;
        rgba[i + 1] = 0;
        rgba[i + 2] = 0;
        rgba[i + 3] = 0;
      }
    }
  }

  return rgba;
}

function buildIco(sizes) {
  const images = sizes.map((size) => {
    const rgba = renderIconRgba(size);
    const png = encodePng(size, size, rgba);
    return { size, png };
  });

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);

  const dir = Buffer.alloc(16 * images.length);
  let offset = header.length + dir.length;

  images.forEach(({ size, png }, idx) => {
    const base = idx * 16;
    dir[base] = size === 256 ? 0 : size;
    dir[base + 1] = size === 256 ? 0 : size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4); // planes
    dir.writeUInt16LE(32, base + 6); // bpp
    dir.writeUInt32LE(png.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += png.length;
  });

  return Buffer.concat([header, dir, ...images.map((im) => im.png)]);
}

const outDir = path.join(process.cwd(), 'rust-app', 'assets');
fs.mkdirSync(outDir, { recursive: true });

const sizes = [16, 32, 48, 64, 128, 256];
const icoBuf = buildIco(sizes);
fs.writeFileSync(path.join(outDir, 'icon.ico'), icoBuf);

const rgba64 = renderIconRgba(64);
fs.writeFileSync(path.join(outDir, 'icon-64.rgba'), rgba64);

const docsDir = path.join(process.cwd(), 'docs');
fs.mkdirSync(docsDir, { recursive: true });
const png256 = encodePng(256, 256, renderIconRgba(256));
fs.writeFileSync(path.join(docsDir, 'logo.png'), png256);

fs.writeFileSync(path.join(outDir, 'app.rc'), '1 ICON "icon.ico"\n', 'ascii');

console.log(`Generated icon.ico (${icoBuf.length} bytes), icon-64.rgba (${rgba64.length} bytes), docs/logo.png (${png256.length} bytes), app.rc`);

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

// Standalone geometric PlanTerra emblem rendered at 1024x1024 with transparent corners
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#14532D"/>
      <stop offset="55%" stop-color="#0B3B24"/>
      <stop offset="100%" stop-color="#052116"/>
    </linearGradient>
    <radialGradient id="glow" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#34D399" stop-opacity="0.28"/>
      <stop offset="60%" stop-color="#10B981" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#052116" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="leafLight" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#ECFDF5"/>
      <stop offset="100%" stop-color="#6EE7B7"/>
    </linearGradient>
    <linearGradient id="leafMid" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#34D399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <clipPath id="rounded">
      <rect x="32" y="32" width="960" height="960" rx="216" ry="216"/>
    </clipPath>
  </defs>

  <g clip-path="url(#rounded)">
    <rect x="32" y="32" width="960" height="960" fill="url(#bg)"/>
    <rect x="32" y="32" width="960" height="960" fill="url(#glow)"/>

    <!-- Subtle architectural blueprint grid -->
    <g stroke="#A7F3D0" stroke-opacity="0.09" stroke-width="2">
      <line x1="224" y1="32" x2="224" y2="992"/>
      <line x1="416" y1="32" x2="416" y2="992"/>
      <line x1="608" y1="32" x2="608" y2="992"/>
      <line x1="800" y1="32" x2="800" y2="992"/>
      <line x1="32" y1="224" x2="992" y2="224"/>
      <line x1="32" y1="416" x2="992" y2="416"/>
      <line x1="32" y1="608" x2="992" y2="608"/>
      <line x1="32" y1="800" x2="992" y2="800"/>
    </g>

    <!-- Subtle concentric compass guide -->
    <circle cx="512" cy="512" r="320" fill="none" stroke="#6EE7B7" stroke-opacity="0.16" stroke-width="3"/>

    <!-- Faceted architectural leaf & terrace mark -->
    <!-- Left / upper bright blade -->
    <path d="M 512 196 C 344 268 256 416 292 584 C 316 692 404 756 512 768 L 512 196 Z" fill="url(#leafLight)"/>
    <!-- Right / shadowed blade -->
    <path d="M 512 196 C 680 268 768 416 732 584 C 708 692 620 756 512 768 L 512 196 Z" fill="url(#leafMid)"/>

    <!-- Geometric vein & stem cuts -->
    <path d="M 512 316 L 512 828" stroke="#062819" stroke-width="26" stroke-linecap="round"/>
    <path d="M 512 452 L 398 378" stroke="#062819" stroke-width="20" stroke-linecap="round"/>
    <path d="M 512 588 L 382 504" stroke="#062819" stroke-width="20" stroke-linecap="round"/>
    <path d="M 512 452 L 626 378" stroke="#062819" stroke-width="20" stroke-linecap="round"/>
    <path d="M 512 588 L 642 504" stroke="#062819" stroke-width="20" stroke-linecap="round"/>

    <!-- Base terrace plinth -->
    <rect x="372" y="810" width="280" height="28" rx="14" fill="#A7F3D0"/>
  </g>

  <!-- Crisp inner rim highlight -->
  <rect x="36" y="36" width="952" height="952" rx="212" ry="212" fill="none" stroke="#6EE7B7" stroke-opacity="0.24" stroke-width="8"/>
</svg>`;

async function renderRgbaPng(size: number): Promise<Buffer> {
  return sharp(Buffer.from(ICON_SVG), { density: 300 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toColourspace('srgb')
    .ensureAlpha()
    .png({ palette: false, compressionLevel: 9 })
    .toBuffer();
}

async function renderIcoDib(size: number): Promise<Buffer> {
  const { data } = await sharp(Buffer.from(ICON_SVG), { density: 300 })
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const header = Buffer.alloc(40);
  const xorSize = size * size * 4;
  const andRowStride = Math.ceil(size / 32) * 4;
  const andSize = andRowStride * size;

  header.writeUInt32LE(40, 0); // biSize
  header.writeInt32LE(size, 4); // biWidth
  header.writeInt32LE(size * 2, 8); // biHeight (XOR + AND masks)
  header.writeUInt16LE(1, 12); // biPlanes
  header.writeUInt16LE(32, 14); // biBitCount
  header.writeUInt32LE(0, 16); // biCompression (BI_RGB)
  header.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  const xorMask = Buffer.alloc(xorSize);
  const andMask = Buffer.alloc(andSize);

  for (let y = 0; y < size; y++) {
    const dstRow = size - 1 - y; // BMP rows are stored bottom-up
    for (let x = 0; x < size; x++) {
      const srcIdx = (y * size + x) * 4;
      const dstIdx = (dstRow * size + x) * 4;
      const r = data[srcIdx];
      const g = data[srcIdx + 1];
      const b = data[srcIdx + 2];
      const a = data[srcIdx + 3];

      xorMask[dstIdx] = b;
      xorMask[dstIdx + 1] = g;
      xorMask[dstIdx + 2] = r;
      xorMask[dstIdx + 3] = a;

      if (a === 0) {
        const byteIdx = dstRow * andRowStride + (x >> 3);
        andMask[byteIdx] |= 1 << (7 - (x & 7));
      }
    }
  }

  return Buffer.concat([header, xorMask, andMask]);
}

function buildIco(entries: Array<{ size: number; payload: Buffer }>): Buffer {
  const dir = Buffer.alloc(6);
  dir.writeUInt16LE(0, 0); // reserved
  dir.writeUInt16LE(1, 2); // image type: icon
  dir.writeUInt16LE(entries.length, 4);

  const table = Buffer.alloc(entries.length * 16);
  let offset = dir.length + table.length;

  entries.forEach(({ size, payload }, idx) => {
    const base = idx * 16;
    table.writeUInt8(size >= 256 ? 0 : size, base);
    table.writeUInt8(size >= 256 ? 0 : size, base + 1);
    table.writeUInt8(0, base + 2); // colorCount
    table.writeUInt8(0, base + 3); // reserved
    table.writeUInt16LE(1, base + 4); // planes
    table.writeUInt16LE(32, base + 6); // bitCount
    table.writeUInt32LE(payload.length, base + 8); // bytesInRes
    table.writeUInt32LE(offset, base + 12); // imageOffset
    offset += payload.length;
  });

  return Buffer.concat([dir, table, ...entries.map(e => e.payload)]);
}

function buildIcns(chunks: Array<{ type: string; png: Buffer }>): Buffer {
  const encoded = chunks.map(({ type, png }) => {
    if (type.length !== 4) {
      throw new Error(`Invalid ICNS OSType: ${type}`);
    }
    const header = Buffer.alloc(8);
    header.write(type, 0, 4, 'ascii');
    header.writeUInt32BE(8 + png.length, 4);
    return Buffer.concat([header, png]);
  });

  const body = Buffer.concat(encoded);
  const fileHeader = Buffer.alloc(8);
  fileHeader.write('icns', 0, 4, 'ascii');
  fileHeader.writeUInt32BE(8 + body.length, 4);
  return Buffer.concat([fileHeader, body]);
}

async function generate() {
  const iconsDir = path.resolve('src-tauri/icons');
  fs.mkdirSync(iconsDir, { recursive: true });

  const [png32, png128, png256, png512, png1024, dib16, dib32, dib48] = await Promise.all([
    renderRgbaPng(32),
    renderRgbaPng(128),
    renderRgbaPng(256),
    renderRgbaPng(512),
    renderRgbaPng(1024),
    renderIcoDib(16),
    renderIcoDib(32),
    renderIcoDib(48),
  ]);

  fs.writeFileSync(path.join(iconsDir, '32x32.png'), png32);
  fs.writeFileSync(path.join(iconsDir, '128x128.png'), png128);
  fs.writeFileSync(path.join(iconsDir, '128x128@2x.png'), png256);

  // Use 32-bit BGRA DIB for <=48px (universal rc.exe/llvm-rc support) and PNG for 256px
  const ico = buildIco([
    { size: 16, payload: dib16 },
    { size: 32, payload: dib32 },
    { size: 48, payload: dib48 },
    { size: 256, payload: png256 },
  ]);
  fs.writeFileSync(path.join(iconsDir, 'icon.ico'), ico);

  // macOS ICNS with PNG icon chunks (128, 256, 512, 1024)
  const icns = buildIcns([
    { type: 'ic07', png: png128 },
    { type: 'ic08', png: png256 },
    { type: 'ic09', png: png512 },
    { type: 'ic10', png: png1024 },
  ]);
  fs.writeFileSync(path.join(iconsDir, 'icon.icns'), icns);

  console.log('Successfully generated valid RGBA PNG, ICO, and ICNS icons in src-tauri/icons/');
}

generate().catch(err => {
  console.error(err);
  process.exit(1);
});

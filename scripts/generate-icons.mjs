// Regenerates the app icons from one drawing (#241). Run: node scripts/generate-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const PURPLE = "#7e22ce";

// Geometric "M" on a 512 grid, scaled about the middle of the letter.
const letter = (scale) =>
  `<g transform="translate(256 260) scale(${scale}) translate(-256 -260)"><path d="M128 384V136h56l72 118 72-118h56v248h-48V226l-64 104h-32l-64-104v158z" fill="#fff"/></g>`;
const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;

// Browser tab: rounded square.
const rounded = svg(`<rect width="512" height="512" rx="112" fill="${PURPLE}"/>${letter(1)}`);
// Apple and maskable icons are full squares; the system applies its own mask.
const apple = svg(`<rect width="512" height="512" fill="${PURPLE}"/>${letter(0.9)}`);
const maskable = svg(`<rect width="512" height="512" fill="${PURPLE}"/>${letter(0.8)}`);

const png = (source, size) => sharp(Buffer.from(source)).resize(size, size).png().toBuffer();

/** An .ico file that holds PNG images. */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + 16 * index;
    header[entry] = size;
    header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

mkdirSync(path.join(root, "public/icons"), { recursive: true });
writeFileSync(path.join(root, "src/app/icon.svg"), `${rounded}\n`);
writeFileSync(path.join(root, "src/app/apple-icon.png"), await png(apple, 180));
writeFileSync(path.join(root, "public/icons/icon-192.png"), await png(rounded, 192));
writeFileSync(path.join(root, "public/icons/icon-512.png"), await png(rounded, 512));
writeFileSync(path.join(root, "public/icons/icon-maskable-512.png"), await png(maskable, 512));
writeFileSync(
  path.join(root, "src/app/favicon.ico"),
  ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(rounded, size) })))),
);

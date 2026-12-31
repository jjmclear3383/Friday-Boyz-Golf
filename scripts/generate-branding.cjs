// Regenerate icons, favicon, and iOS launch images from src/lib/branding.json.
// Usage: npm run generate:branding
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const root = path.resolve(__dirname, "..");
const brand = require(path.join(root, "src/lib/branding.json"));

function escape(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  })[c]);
}

function artwork() {
  const mono = (brand.iconMonogram || "").trim();
  const white = "#ffffff";
  const accent = brand.accentColor;
  const navy = brand.themeColor;
  const fontSize = mono.length <= 1 ? 164 : mono.length === 2 ? 104 : Math.max(36, Math.floor(220 / mono.length));
  const letter = mono
    ? '<text x="303" y="' + (mono.length <= 1 ? 267 : 235) + '" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="' +
      fontSize + '" fill="' + navy + '" transform="rotate(-4 303 210)">' + escape(mono) + '</text>'
    : "";

  return '' +
    // Wavy pennant with a softly irregular trailing edge.
    '<path d="M190 100 C235 78 270 88 306 99 C343 111 371 89 408 91 C431 93 445 108 463 119 C450 140 454 156 463 174 C471 191 451 204 438 217 C440 237 449 252 435 267 C407 282 389 269 366 274 C337 281 317 303 286 298 C255 293 236 276 211 287 C190 296 171 311 149 306 Z" fill="' + white + '"/>' +
    // Shallow folds at the waving edges.
    '<path d="M408 91 C431 93 445 108 463 119 C450 140 454 156 463 174 C471 191 451 204 438 217 C440 237 449 252 435 267 C418 275 406 274 393 272 C416 250 414 233 409 215 C428 195 433 185 425 166 C417 145 429 119 408 91 Z" fill="#dce5f2"/>' +
    '<path d="M158 282 C187 290 207 273 230 272 C256 272 275 289 301 286 C326 284 345 268 369 267 C345 276 322 303 286 298 C255 293 236 276 211 287 C190 296 171 311 149 306 Z" fill="#dce5f2"/>' +
    letter +
    // Rope loop behind the lower pole.
    '<path d="M143 326 C193 313 218 348 190 374 C164 399 96 397 75 370 C57 347 85 321 117 334" fill="none" stroke="' + "#a9c4e8" + '" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M193 79 L116 442" fill="none" stroke="' + navy + '" stroke-width="36" stroke-linecap="round"/>' +
    '<path d="M193 79 L116 442" fill="none" stroke="' + white + '" stroke-width="21" stroke-linecap="round"/>' +
    '<circle cx="196" cy="65" r="25" fill="' + accent + '"/>' +
    // Rope crossing in front and curling away to the right.
    '<path d="M105 351 C126 337 151 345 158 365 C168 394 125 419 107 401 C88 382 137 354 174 363 C210 371 226 407 266 407 C302 407 310 368 338 365 C365 361 373 389 350 400 C332 409 318 391 330 378" fill="none" stroke="' + navy + '" stroke-width="27" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M105 351 C126 337 151 345 158 365 C168 394 125 419 107 401 C88 382 137 354 174 363 C210 371 226 407 266 407 C302 407 310 368 338 365 C365 361 373 389 350 400 C332 409 318 391 330 378" fill="none" stroke="' + accent + '" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>';
}

function icon(scale = 1, rounded = false) {
  const t = 256 * (1 - scale);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' +
    '<rect width="512" height="512"' + (rounded ? ' rx="104"' : '') + ' fill="' + brand.themeColor + '"/>' +
    '<g transform="translate(' + t + ' ' + t + ') scale(' + scale + ')">' + artwork() + '</g></svg>\n';
}

async function main() {
  fs.mkdirSync(path.join(root, "public/icons"), { recursive: true });
  fs.mkdirSync(path.join(root, "public/splash"), { recursive: true });
  fs.mkdirSync(path.join(root, "assets"), { recursive: true });
  const write = (file, data) => fs.writeFileSync(path.join(root, file), data);
  const png = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

  write("public/icons/icon.svg", icon(1, true));
  for (const size of [192, 512]) write("public/icons/icon-" + size + ".png", await png(icon(), size));
  write("public/icons/icon-maskable-512.png", await png(icon(.8), 512));
  write("public/icons/apple-touch-icon.png", await sharp(Buffer.from(icon())).resize(180, 180)
    .flatten({ background: brand.themeColor }).removeAlpha().png().toBuffer());

  const sizes = [16, 32, 48];
  const images = await Promise.all(sizes.map((size) => png(icon(1, true), size)));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const p = 6 + i * 16;
    header[p] = size;
    header[p + 1] = size;
    header.writeUInt16LE(1, p + 4);
    header.writeUInt16LE(32, p + 6);
    header.writeUInt32LE(images[i].length, p + 8);
    header.writeUInt32LE(offset, p + 12);
    offset += images[i].length;
  });
  write("src/app/favicon.ico", Buffer.concat([header, ...images]));

  for (const { width, height, ratio } of brand.iosSplash) {
    const w = width * ratio, h = height * ratio;
    const markSize = Math.round(w * .43);
    const fontSize = Math.round(Math.min(w * .075, w * 1.45 / Math.max(brand.name.length, 1)));
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
      '<rect width="100%" height="100%" fill="' + brand.themeColor + '"/>' +
      '<text x="' + w / 2 + '" y="' + Math.round(h / 2 + markSize * .83) +
      '" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="' +
      fontSize + '" fill="#ffffff">' + escape(brand.name) + '</text></svg>';
    const mark = await png('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' + artwork() + '</svg>', markSize);
    await sharp(Buffer.from(svg))
      .composite([{ input: mark, left: Math.round((w - markSize) / 2), top: Math.round(h / 2 - markSize * .62) }])
      .png({ palette: true, compressionLevel: 9 })
      .toFile(path.join(root, "public/splash/iphone-" + w + "x" + h + ".png"));
  }
  // The deployment repository can restore these exact binary assets from text.
  const binaryFiles = [
    ...fs.readdirSync(path.join(root, "public/icons")).filter((f) => f.endsWith(".png")).map((f) => "public/icons/" + f),
    ...brand.iosSplash.map(({ width, height, ratio }) => "public/splash/iphone-" + width * ratio + "x" + height * ratio + ".png"),
    "src/app/favicon.ico",
  ].sort();
  const bundle = {};
  for (const file of binaryFiles) bundle[file] = fs.readFileSync(path.join(root, file)).toString("base64");
  write("assets/branding-binary.json", JSON.stringify(bundle, null, 2) + "\n");
}
main().catch((error) => { console.error(error); process.exit(1); });

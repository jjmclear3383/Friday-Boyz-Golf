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
  const golf =
    '<ellipse cx="252" cy="382" rx="158" ry="45" fill="#15803d"/>' +
    '<path d="M190 103V376" fill="none" stroke="#ffffff" stroke-width="20" stroke-linecap="round"/>' +
    '<path d="M198 91L371 145L198 222Z" fill="#facc15" stroke="#facc15" stroke-width="12" stroke-linejoin="round"/>' +
    '<ellipse cx="190" cy="378" rx="43" ry="12" fill="#14532d"/>' +
    '<circle cx="309" cy="337" r="70" fill="#ffffff"/>' +
    '<g fill="#cbd5e1">' +
      '<circle cx="284" cy="307" r="7"/><circle cx="312" cy="299" r="7"/><circle cx="339" cy="310" r="7"/>' +
      '<circle cx="270" cy="333" r="7"/><circle cx="298" cy="329" r="7"/><circle cx="326" cy="330" r="7"/>' +
      '<circle cx="352" cy="337" r="7"/><circle cx="284" cy="357" r="7"/><circle cx="312" cy="356" r="7"/>' +
      '<circle cx="339" cy="359" r="7"/><circle cx="299" cy="381" r="7"/><circle cx="326" cy="383" r="7"/>' +
    '</g>';
  if (mono === "P") {
    return '<ellipse cx="258" cy="423" rx="151" ry="24" fill="#15803d"/>' +
      '<path fill="#ffffff" fill-rule="evenodd" d="M143 105H277C348 105 386 143 386 204C386 267 346 303 275 303H211V414H143Z M211 165V243H273C304 243 318 229 318 204C318 179 304 165 273 165Z"/>' +
      '<path d="M151 112V65" stroke="#ffffff" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="M158 61L239 78L158 99Z" fill="#facc15" stroke="#facc15" stroke-width="6" stroke-linejoin="round"/>' +
      '<circle cx="322" cy="365" r="61" fill="#ffffff"/>' +
      '<g fill="#cbd5e1">' +
      '<circle cx="300" cy="339" r="6"/><circle cx="324" cy="333" r="6"/><circle cx="347" cy="344" r="6"/>' +
      '<circle cx="288" cy="362" r="6"/><circle cx="313" cy="359" r="6"/><circle cx="337" cy="362" r="6"/>' +
      '<circle cx="358" cy="371" r="6"/><circle cx="300" cy="384" r="6"/><circle cx="325" cy="383" r="6"/>' +
      '<circle cx="347" cy="389" r="6"/><circle cx="315" cy="404" r="6"/>' +
      '</g>';
  }
  if (!mono) return golf;
  const size = mono.length <= 2 ? 104 : Math.max(48, Math.floor(190 / mono.length));
  return '<g transform="translate(256 215) scale(.73) translate(-256 -256)">' + golf + '</g>' +
    '<text x="256" y="438" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="' +
    size + '" fill="#ffffff">' + escape(mono) + '</text>';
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

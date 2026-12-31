// Restore generated image files before development, tests, and builds.
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const bundle = require(path.join(root, "assets/branding-binary.json"));

for (const [file, content] of Object.entries(bundle)) {
  const target = path.join(root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(content, "base64"));
}

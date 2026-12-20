const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const samplesDir = path.join(root, 'samples');
const outFile = path.join(root, 'core', 'src', 'samples', 'sampleCatalog.ts');

const names = fs.readdirSync(samplesDir)
    .filter((name) => !name.startsWith('.'))
    .sort();

let out = '/** Generated from samples/. Do not edit by hand. */\n';
out += 'export const BUNDLED_SAMPLE_FILES: Record<string, string> = {\n';
for (const name of names) {
  const text = fs.readFileSync(path.join(samplesDir, name), 'utf8');
  out += `  ${JSON.stringify(name)}: ${JSON.stringify(text)},\n`;
}
out += '};\n';
fs.mkdirSync(path.dirname(outFile), {recursive: true});
fs.writeFileSync(outFile, out);

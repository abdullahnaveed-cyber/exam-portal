const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const layoutPath = path.join(root, 'app', 'layout.tsx');
const stylesheetImport = 'import "./ui-icon-contrast.css";';
const anchor = 'import "./site-motion.css";';

if (!fs.existsSync(layoutPath)) {
  console.error('Run this installer from the repository root (the folder containing package.json).');
  process.exit(1);
}

const current = fs.readFileSync(layoutPath, 'utf8');
if (current.includes(stylesheetImport)) {
  console.log('Release 14.1 stylesheet import is already present.');
  process.exit(0);
}
if (!current.includes(anchor)) {
  console.error('Could not find the expected stylesheet import in app/layout.tsx. No file was changed.');
  process.exit(1);
}

const updated = current.replace(anchor, `${anchor}\n${stylesheetImport}`);
fs.writeFileSync(layoutPath, updated, 'utf8');
console.log('Release 14.1 stylesheet import added to app/layout.tsx.');
console.log('Next: node scripts/test-ui-icon-contrast.cjs');

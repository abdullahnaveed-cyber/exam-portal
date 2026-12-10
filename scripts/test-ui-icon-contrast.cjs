const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const css = read('app/ui-icon-contrast.css');
const layout = read('app/layout.tsx');
const consulting = read('app/consulting/page.tsx');
const footer = read('components/layout/Footer.tsx');
const socialIcon = read('components/icons/SocialBrandIcon.tsx');

assert.match(layout, /import "\.\/ui-icon-contrast\.css";/);
assert.match(consulting, /<section id="process"/);
assert.match(consulting, /data-icon-badge="true"/);
assert.match(css, /#process > div > ol\[data-count\] > li\s*\{[\s\S]*?background:\s*linear-gradient/);
assert.match(css, /border:\s*1px solid rgb\(255 255 255 \/ 16%\)/);
assert.match(css, /border-radius:\s*1\.25rem/);
assert.match(css, /color:\s*#f5c95a/);
assert.match(css, /li:hover\s*\{[\s\S]*?translateY\(-4px\)/);
assert.match(css, /li:hover \[data-icon-badge="true"\]\s*\{[\s\S]*?color:\s*#171717/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);
assert.match(css, /\.site-footer \.site-footer-social \[data-studio-icon\][\s\S]*?color:\s*#171717 !important/);
assert.match(footer, /<SocialBrandIcon id=\{id\} asset=\{asset\} size=\{16\} \/>/);
assert.match(socialIcon, /data-studio-icon=\{BRAND_KEYS\[id\]\}/);

console.log('PASS: consulting card surfaces, icon contrast, hover/reduced-motion states, and footer social glyph contrast.');

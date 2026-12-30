'use strict';
// Fails when a design value is typed outside theme.css. Run: node check-theme.js
const fs = require('fs');
const bad = [];
const scan = (file, re, what) => fs.readFileSync(`${__dirname}/${file}`, 'utf8').split('\n').forEach((l, i) => {
  const line = l.replace(/url\("data:[^"]*"\)/g, '').replace(/&#\d+;/g, '');
  const m = line.match(re); if (m) bad.push(`${file}:${i + 1}  ${what}: ${m[0]}`);
});
const colour = /#[0-9a-fA-F]{3,8}\b(?![\w-])|rgba?\(|hsla?\(/;
scan('styles.css', colour, 'colour');
scan('styles.css', /(font-size|border-radius|letter-spacing)\s*:[^;}]*?\b\d*\.?\d+(px|em|rem)/, 'type or radius');
scan('styles.css', /font-weight\s*:\s*\d/, 'weight');
fs.readdirSync(__dirname).filter((f) => /^app-.*\.js$|^core\.js$/.test(f)).forEach((f) => scan(f, /(fill|stroke|color|background)\s*[=:]\s*\\?["']?(#[0-9a-fA-F]{3,8}\b|rgba?\()|'#[0-9a-fA-F]{6}'/, 'colour'));
// every var() used must exist
const theme = fs.readFileSync(`${__dirname}/theme.css`, 'utf8'), css = fs.readFileSync(`${__dirname}/styles.css`, 'utf8');
const defined = new Set([...(theme + css).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1])).forEach((v) => { if (!defined.has(v)) bad.push(`styles.css  undefined variable ${v}`); });
// the browser bar and Home Screen colours cannot use CSS variables, so they must match the palette
const navy = theme.match(/--navy-900:\s*(#\w+)/)[1], paper = theme.match(/--slate-50:\s*(#\w+)/)[1];
const man = JSON.parse(fs.readFileSync(`${__dirname}/manifest.webmanifest`, 'utf8'));
if (man.theme_color !== navy || man.background_color !== paper) bad.push('manifest.webmanifest colours differ from theme.css');
[...fs.readFileSync(`${__dirname}/index.html`, 'utf8').matchAll(/theme-color" content="(#\w+)/g)].forEach((m) => { if (m[1] !== navy) bad.push('index.html theme-color differs from theme.css'); });
console.log(bad.length ? bad.join('\n') : 'ok: all design values come from theme.css'); process.exit(bad.length ? 1 : 0);

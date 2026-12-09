// extract-seed.js — ONE-TIME build step (run once, commit its outputs).
// Reads the live single-file site (~/workspace/rara-website-deploy-single/index.html),
// extracts the PRODUCTS array (with REAL img data URIs) + editable text defaults
// into src/seed.json, and writes a tokenized copy as assets/template.html.
// The tokenized template, filled with the seed values by src/generator.js, must
// regenerate output functionally identical to the live file (see scripts/test-generator.js).
//
// Usage: node scripts/extract-seed.js
// Inputs are read-only; this script never writes to the live site file.

const fs = require('fs');
const path = require('path');

const LIVE = path.resolve(__dirname, '../../rara-website-deploy-single/index.html');
const OUT_TEMPLATE = path.resolve(__dirname, '../assets/template.html');
const OUT_SEED = path.resolve(__dirname, '../src/seed.json');

const html = fs.readFileSync(LIVE, 'utf8');
console.log('Live file bytes:', Buffer.byteLength(html, 'utf8'));

// ---------- 1. Extract PRODUCTS array (balanced-bracket scan) ----------
const start = html.indexOf('var PRODUCTS = [');
if (start === -1) throw new Error('var PRODUCTS = [ not found in live file');
let i = html.indexOf('[', start);
let depth = 0, j = i, inStr = null, esc = false;
while (j < html.length) {
  const c = html[j];
  if (inStr) {
    if (esc) esc = false;
    else if (c === '\\') esc = true;
    else if (c === inStr) inStr = null;
  } else {
    if (c === '"' || c === "'" || c === '`') inStr = c;
    else if (c === '[') depth++;
    else if (c === ']') { depth--; if (depth === 0) break; }
  }
  j++;
}
const arrSrc = html.slice(i, j + 1);
// The array source is plain JS object literals from our own site file; evaluate it.
const products = new Function('return (' + arrSrc + ')')();
if (!Array.isArray(products) || products.length !== 12) {
  throw new Error('Expected 12 products, got ' + (products && products.length));
}
for (const p of products) {
  if (typeof p.img !== 'string' || !p.img.startsWith('data:image/jpeg')) {
    throw new Error('Product ' + p.id + ' has no data:image/jpeg img');
  }
}
console.log('Products extracted:', products.map(p => p.id + ' Rs' + p.price).join(', '));

// ---------- 2. Extract editable text defaults from the ORIGINAL html ----------
function mustFind(needle, label) {
  if (!html.includes(needle)) throw new Error('Not found in live file: ' + label + ' :: ' + needle.slice(0, 80));
  return needle;
}
// Why-choose-us bullets: <li><span class="chk">...svg...</span> TEXT</li>
const whyBullets = [];
{
  const whyMatch = html.match(/<h3>Why Choose Us\?<\/h3>\s*<ul>([\s\S]*?)<\/ul>/);
  if (!whyMatch) throw new Error('Why Choose Us list not found');
  const liRe = /<li><span class="chk">[\s\S]*?<\/span>\s*([\s\S]*?)<\/li>/g;
  let m;
  while ((m = liRe.exec(whyMatch[1])) !== null) whyBullets.push(m[1].trim());
  if (whyBullets.length !== 7) throw new Error('Expected 7 why bullets, got ' + whyBullets.length);
}

const settings = {
  announcementText: mustFind('For original RARA fragrances, <strong>order on WhatsApp!</strong>', 'announcement'),
  welcomeWords: ['په', 'خیر', 'راغلې'],
  heroHeading: 'Shop',
  heroSub: mustFind('RARA perfumes — six signature 50&nbsp;ml scents made in Bannu and worn across Pakistan. Up to 30% OFF, ordered in one tap on WhatsApp.', 'hero sub'),
  heroMeta: '<b>6 Perfumes</b> · <b>6 Attars</b> · 30% OFF · 100% Original',
  featureHeading: 'GHAZAL by RARA',
  featureText: mustFind('Black grape and saffron open into a heart of rose, resting on amber and patchouli. Lasting up to 48 hours with 12+ hours of projection — our most loved scent.', 'feature text'),
  aboutText: mustFind('RARA is a fragrance and fashion brand based in Bannu, Khyber Pakhtunkhwa. Every perfume in our collection is an original RARA creation — from the fresh brightness of B4 Berry to the deep warmth of Signature.', 'about text'),
  whyBullets,
  footerNote: mustFind('Fragrance &amp; Fashion from Bannu — original perfumes, honestly priced, ordered in one tap on WhatsApp.', 'footer note'),
  outlet1Name: 'RARA Outlet',
  outlet1Address: 'Near Lady Park, Railway Road, Bannu City',
  outlet2Name: 'RARA Outlet 2 — Township',
  outlet2Address: 'Khan Plaza, Link Road Chowk, Township, Bannu',
  sundayNote: 'closed on Sundays',
  sundayNoteFooter: 'Open Monday – Saturday · Closed on Sunday',
  whatsappNumber: '923368347648',
  whatsappDisplay: '0336 8347648',
  instagramUrl: 'https://www.instagram.com/rarapkofficial',
  tiktokUrl: 'https://www.tiktok.com/@rarapkofficial',
  facebookUrl: 'https://www.facebook.com/rarapkofficial',
  socialHandle: '@rarapkofficial',
  discountPct: 30,
  discountEnabled: true,
  theme: {
    bg: '#f4f4f4',
    headerBg: '#ffffff',
    btnBg: '#111111',
    btnInk: '#ffffff',
    accent: '#1faa55',
    bannerBg: '#111111',
    bannerText: '#ffffff'
  }
};
// Sanity: the exact strings above must exist in the live file.
mustFind(settings.heroMeta, 'hero meta');
mustFind('<span>په</span> <span>خیر</span> <span>راغلې</span>', 'welcome spans');
mustFind(settings.outlet1Address, 'outlet 1');
mustFind(settings.outlet2Address, 'outlet 2');

// ---------- 3. Build the tokenized template ----------
let tpl = html;
let replaced = 0;
function tplNeedle(str) {
  return str.split('30% OFF').join('__DISCOUNT_PCT__% OFF').split('30% Off').join('__DISCOUNT_PCT__% Off');
}
// repText: like rep, but for text regions that were already discount-tokenized
// above (their needle may contain "30% OFF", which tpl now holds as a token).
function repText(needle, token, label, count) {
  return rep(tplNeedle(needle), token, label, count);
}
function rep(needle, token, label, count) {
  const n = tpl.split(needle).length - 1;
  if (count !== undefined && n !== count) throw new Error(`Replace ${label}: expected ${count}, found ${n} :: ${needle.slice(0, 70)}`);
  if (n === 0) throw new Error('Replace failed (0 found): ' + label + ' :: ' + needle.slice(0, 70));
  tpl = tpl.split(needle).join(token);
  replaced += n;
  console.log(`  tokenized ${label}: ${n}x -> ${token}`);
  return n;
}

// 3a. PRODUCTS array -> placeholder token
const prodToken = '/*__RARA_PRODUCTS_JSON__*/';
tpl = tpl.slice(0, tpl.indexOf('var PRODUCTS = [')) +
  'var PRODUCTS = ' + prodToken + ';' +
  tpl.slice(j + 2); // skip "];" after the array (j points at closing ']', +1 is ';')
console.log('  tokenized PRODUCTS array -> ' + prodToken);

// 3b. WhatsApp + socials (do URLs before bare handle so URLs are not half-tokenized)
rep('https://www.instagram.com/rarapkofficial', '__INSTAGRAM_URL__', 'instagram url', 2);
rep('https://www.tiktok.com/@rarapkofficial', '__TIKTOK_URL__', 'tiktok url', 2);
rep('https://www.facebook.com/rarapkofficial', '__FACEBOOK_URL__', 'facebook url', 2);
rep('@rarapkofficial', '__SOCIAL_HANDLE__', 'social handle');
rep('923368347648', '__WHATSAPP_NUMBER__', 'whatsapp number', 10);
rep('0336 8347648', '__WHATSAPP_DISPLAY__', 'whatsapp display', 2);

// 3c. Discount: every literal "30% OFF" / "30% Off" becomes the pct token.
// The live wasPrice() uses /0.7 — replace it with the discount variable so the
// crossed-out price follows the editable discount: price / (1 - pct/100).
rep('30% OFF', '__DISCOUNT_PCT__% OFF', '30% OFF');
rep('30% Off', '__DISCOUNT_PCT__% Off', '30% Off');
// wasPrice(): keep the comment honest, make the formula discount-driven.
rep('return Math.round(p.price / 0.7);',
  'return Math.round(p.price / (1 - DISCOUNT_PCT / 100));', 'wasPrice formula', 1);
// Discount variable, right after the WhatsApp number constant.
rep('var WA_NUMBER = "__WHATSAPP_NUMBER__";',
  'var WA_NUMBER = "__WHATSAPP_NUMBER__";\n      var DISCOUNT_PCT = __DISCOUNT_PCT__;', 'discount var', 1);
// Badge + crossed-out price only show when a discount is actually on.
// (The badge line below is matched AFTER the "30% OFF" replacement above
// rewrote its literal, so the needle uses the tokenized form.)
rep("if (p.price > 0) badgeHtml += '<span class=\"badge off\">__DISCOUNT_PCT__% OFF</span>';",
  "if (p.price > 0 && DISCOUNT_PCT > 0) badgeHtml += '<span class=\"badge off\">' + DISCOUNT_PCT + '% OFF</span>';",
  'badge gate', 1);
rep("if (p.price > 0) {\n          priceHtml += '<span class=\"was\">' + fmt(wasPrice(p)) + '</span>';",
  "if (p.price > 0 && DISCOUNT_PCT > 0) {\n          priceHtml += '<span class=\"was\">' + fmt(wasPrice(p)) + '</span>';",
  'was-price gate', 1);

// 3d. Editable text regions
rep(settings.announcementText, '__ANNOUNCEMENT_TEXT__', 'announcement', 1);
rep('<span>په</span> <span>خیر</span> <span>راغلې</span>',
  '<span>__WELCOME_WORD_1__</span> <span>__WELCOME_WORD_2__</span> <span>__WELCOME_WORD_3__</span>', 'welcome words', 1);
rep('<h2>Shop</h2>', '<h2>__HERO_HEADING__</h2>', 'hero heading', 1);
repText(settings.heroSub, '__HERO_SUB__', 'hero sub', 1);
repText(settings.heroMeta, '__HERO_META__', 'hero meta', 1);
rep('<h2>GHAZAL by RARA</h2>', '<h2>__FEATURE_HEADING__</h2>', 'feature heading', 1);
rep(settings.featureText, '__FEATURE_TEXT__', 'feature text', 1);
rep(settings.aboutText, '__ABOUT_TEXT__', 'about text', 1);
rep(settings.footerNote, '__FOOTER_NOTE__', 'footer note', 1);
whyBullets.forEach((b, idx) => repText(b, `__WHY_BULLET_${idx + 1}__`, 'why bullet ' + (idx + 1), 1));
// Outlets (both the Visit panel and the footer contact list use the addresses)
rep('<strong>RARA Outlet</strong>', '<strong>__OUTLET1_NAME__</strong>', 'outlet 1 name', 1);
rep('<strong>RARA Outlet 2 — Township</strong>', '<strong>__OUTLET2_NAME__</strong>', 'outlet 2 name', 1);
rep('Near Lady Park, Railway Road, Bannu City', '__OUTLET1_ADDRESS__', 'outlet 1 address', 2);
rep('Khan Plaza, Link Road Chowk, Township, Bannu', '__OUTLET2_ADDRESS__', 'outlet 2 address', 2);
rep('closed on Sundays', '__SUNDAY_NOTE__', 'sunday note', 1);
rep('Open Monday – Saturday · Closed on Sunday', '__SUNDAY_NOTE_FOOTER__', 'sunday note footer', 1);

// 3e. Theme colours (light-mode :root + dark bars). Only the first (light) :root
// values are tokenized; the dark-mode media query block is left untouched.
rep('--bg: #f4f4f4;', '--bg: __THEME_BG__;', 'theme bg', 1);
rep('--header-bg: #ffffff;', '--header-bg: __THEME_HEADER_BG__;', 'theme header bg', 1);
rep('--btn-bg: #111111;', '--btn-bg: __THEME_BTN_BG__;', 'theme button bg', 1);
rep('--btn-ink: #ffffff;', '--btn-ink: __THEME_BTN_INK__;', 'theme button text', 1);
rep('--wa: #1faa55;', '--wa: __THEME_ACCENT__;', 'theme accent', 1);
rep('.welcome {\n        background: #111111; color: #ffffff;',
  '.welcome {\n        background: __THEME_BANNER_BG__; color: __THEME_BANNER_TEXT__;', 'welcome banner colours', 1);
rep('.topbar { background: #111111;', '.topbar { background: __THEME_BANNER_BG__;', 'topbar bg', 1);
rep('.hero { position: relative; background: #111111;',
  '.hero { position: relative; background: __THEME_BANNER_BG__;', 'hero bg', 1);

// ---------- 4. Write outputs ----------
fs.writeFileSync(OUT_TEMPLATE, tpl, 'utf8');
const seed = { products, settings };
fs.writeFileSync(OUT_SEED, JSON.stringify(seed, null, 2), 'utf8');
console.log('Replacements total:', replaced);
console.log('Wrote:', OUT_TEMPLATE, '(' + Buffer.byteLength(tpl, 'utf8') + ' bytes)');
console.log('Wrote:', OUT_SEED, '(' + Buffer.byteLength(JSON.stringify(seed), 'utf8') + ' bytes JSON)');
console.log('Template still contains "Start Shopping"?', tpl.includes('Start Shopping'));
console.log('Template still contains live WA number?', tpl.includes('923368347648'));
console.log('Template still contains "30% OFF"?', tpl.includes('30% OFF'));

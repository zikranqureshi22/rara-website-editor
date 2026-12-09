// test-generator.js — verifies src/generator.js against the live site.
//   node scripts/test-generator.js
// Checks:
//  1. Seed regeneration is functionally identical to the live file (line diff
//     restricted to the deliberate template changes: DISCOUNT_PCT var, wasPrice
//     formula, badge/was-price gates).
//  2. Changing one product price + one banner word appears in the output.
//  3. No "Start Shopping", no welcome-dialog markup; 3 Pashto welcome spans.
//  4. All 12 products present by id; all imgs are data:image/jpeg URIs.
//  5. Crossed-out price for Rs 3199 at 30% OFF = live formula result (4570).
//  6. Output size within 5% of the live single file.
//  7. Discount OFF removes "0% OFF" wording; discount 20% updates wasPrice.
// Exit code 0 = all pass, 1 = any failure.

const fs = require('fs');
const path = require('path');
const { generateHTML, wasPrice } = require('../src/generator');

const LIVE_PATH = path.resolve(__dirname, '../../rara-website-deploy-single/index.html');
const SEED_PATH = path.resolve(__dirname, '../src/seed.json');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name + (detail ? ' — ' + detail : '')); }
  else { fail++; console.log('FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}

const live = fs.readFileSync(LIVE_PATH, 'utf8');
const seed = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
const liveSize = Buffer.byteLength(live, 'utf8');

// --- 1. Identity: seed regeneration vs live file ---------------------------
// The PRODUCTS array is serialized with different whitespace, and the template
// deliberately changed 3 JS spots (DISCOUNT_PCT var, wasPrice formula, gates).
// Every other differing line must be a token substitution resolving to the
// same seed value — i.e. the line must be identical after blanking the
// PRODUCTS block. We compare line-by-line, skipping the PRODUCTS block.
function productsBlockRange(text) {
  const a = text.indexOf('var PRODUCTS = ');
  const b = text.indexOf('];', a);
  return [a, b + 2];
}
// The PRODUCTS array is serialized with different whitespace, and the template
// deliberately changed 3 JS spots (DISCOUNT_PCT var line, wasPrice formula,
// badge/was-price gates). Normalize those known changes away, then the rest
// of the file must be byte-identical to the live file.
function normalizeGenerated(text) {
  return text
    .replace(/\n      var DISCOUNT_PCT = \d+;/, '')
    .replace('return Math.round(p.price / (1 - DISCOUNT_PCT / 100));', 'return Math.round(p.price / 0.7);')
    .replace("if (p.price > 0 && DISCOUNT_PCT > 0) badgeHtml += '<span class=\"badge off\">' + DISCOUNT_PCT + '% OFF</span>';",
      "if (p.price > 0) badgeHtml += '<span class=\"badge off\">30% OFF</span>';")
    .replace("if (p.price > 0 && DISCOUNT_PCT > 0) {\n          priceHtml += '<span class=\"was\">'",
      "if (p.price > 0) {\n          priceHtml += '<span class=\"was\">'");
}
function outsideProducts(text) {
  const [a, b] = productsBlockRange(text);
  return text.slice(0, a) + '\n[[PRODUCTS]]\n' + text.slice(b);
}
const genSeed = generateHTML(JSON.parse(JSON.stringify(seed)));
const normGen = outsideProducts(normalizeGenerated(genSeed));
const normLive = outsideProducts(live);
check('seed output: identical to live file outside PRODUCTS (after normalizing the 3 deliberate JS changes)',
  normGen === normLive,
  normGen === normLive ? 'byte-identical outside PRODUCTS block' : (() => {
    // find first differing position for the report
    let k = 0; while (k < Math.min(normGen.length, normLive.length) && normGen[k] === normLive[k]) k++;
    return 'first diff at char ' + k + ': live ' + JSON.stringify(normLive.slice(k, k + 120)) + ' vs gen ' + JSON.stringify(normGen.slice(k, k + 120));
  })());
// PRODUCTS block itself: parsed JSON must equal the seed products.
{
  const [a, b] = productsBlockRange(genSeed);
  const arrSrc = genSeed.slice(genSeed.indexOf('[', a), b - 1); // up to ']' before ';'
  const parsed = new Function('return (' + arrSrc + ')')();
  check('seed output: PRODUCTS block parses to the 12 seed products',
    JSON.stringify(parsed) === JSON.stringify(seed.products), parsed.length + ' products');
}

// --- 2. Edit propagation ----------------------------------------------------
const edited = JSON.parse(JSON.stringify(seed));
edited.products.find(p => p.id === 'ghazal').price = 3299;
edited.settings.welcomeWords[1] = 'خیر!';
edited.settings.heroHeading = 'Shop Now';
const genEdited = generateHTML(edited);
check('edited price appears in output', genEdited.includes('"price": 3299'), 'ghazal 3199 -> 3299');
check('edited welcome word appears in output', genEdited.includes('<span>خیر!</span>'));
check('edited hero heading appears in output', genEdited.includes('<h2>Shop Now</h2>'));
check('unedited product price untouched', genEdited.includes('"price": 3000'));

// --- 3. Banned / required markup --------------------------------------------
check('no "Start Shopping" anywhere', !genSeed.includes('Start Shopping'));
check('no welcome-dialog markup', !/welcome-dialog|welcomeDialog|start-shopping/i.test(genSeed));
check('3 Pashto welcome spans present',
  genSeed.includes('<p class="welcome-text" lang="ps" dir="rtl">') &&
  (genSeed.match(/<span>په<\/span>/g) || []).length === 1 &&
  (genSeed.match(/<span>خیر<\/span>/g) || []).length === 1 &&
  (genSeed.match(/<span>راغلې<\/span>/g) || []).length === 1);
check('no unfilled template tokens', !/__[A-Z0-9_]+__/.test(genSeed));

// --- 4. Products -------------------------------------------------------------
const expectedIds = ['ghazal', 'b4berry', 'oneday', 'mazdigar', 'nightbloom', 'signature',
  'attar-nightbloom', 'attar-ghazal', 'attar-mazdigar', 'attar-b4berry', 'attar-goldenoud', 'attar-oneday'];
const missing = expectedIds.filter(id => !genSeed.includes('"id": "' + id + '"'));
check('all 12 products present by id', missing.length === 0, missing.join(',') || '12/12');
check('all product imgs are data:image/jpeg URIs',
  seed.products.every(p => typeof p.img === 'string' && p.img.startsWith('data:image/jpeg;base64,')) &&
  (genSeed.match(/"img": "data:image\/jpeg;base64,/g) || []).length === 12);
check('seed prices match live site', JSON.stringify(seed.products.map(p => p.price)) === JSON.stringify([3199, 3000, 2999, 2299, 1799, 1700, 900, 900, 900, 900, 900, 900]));
check('GHAZAL top note kept as live site (Black Grape)', genSeed.includes('Black Grape, Saffron'));

// --- 5. Discount formula ------------------------------------------------------
check('wasPrice(3199, 30) = 4570 (live formula round(3199/0.7))', wasPrice(3199, 30) === 4570, 'got ' + wasPrice(3199, 30));
check('wasPrice(3199, 30) equals round(3199/0.7)', wasPrice(3199, 30) === Math.round(3199 / 0.7));
check('generated HTML carries DISCOUNT_PCT = 30', genSeed.includes('var DISCOUNT_PCT = 30;'));
check('generated HTML wasPrice uses DISCOUNT_PCT', genSeed.includes('Math.round(p.price / (1 - DISCOUNT_PCT / 100))'));
check('feature section still shows Rs 4,570 crossed-out', genSeed.includes('Rs 4,570'));
const gen20 = generateHTML({ ...JSON.parse(JSON.stringify(seed)), settings: { ...seed.settings, discountPct: 20 } });
check('discount 20%: DISCOUNT_PCT = 20 in output', gen20.includes('var DISCOUNT_PCT = 20;'));
check('discount 20%: wasPrice(3199,20)=3999', wasPrice(3199, 20) === 3999, 'got ' + wasPrice(3199, 20));
const genOff = generateHTML({ ...JSON.parse(JSON.stringify(seed)), settings: { ...seed.settings, discountEnabled: false } });
check('discount OFF: no "0% OFF" wording left', !genOff.includes('0% OFF') && !genOff.includes('0% Off'), 'leftover found: ' + (genOff.match(/.{0,30}0% Off.{0,30}/) || ['none'])[0]);
check('discount OFF: DISCOUNT_PCT = 0', genOff.includes('var DISCOUNT_PCT = 0;'));

// --- 6. Size ------------------------------------------------------------------
const genSize = Buffer.byteLength(genSeed, 'utf8');
const ratio = genSize / liveSize;
check('output size within 5% of live file', Math.abs(ratio - 1) <= 0.05,
  `live ${liveSize} bytes, generated ${genSize} bytes (${(ratio * 100).toFixed(2)}%)`);

// --- 7. Determinism ------------------------------------------------------------
check('generateHTML is deterministic', generateHTML(seed) === generateHTML(seed));

console.log(`\n${pass} passed, ${fail} failed (of ${pass + fail})`);
process.exit(fail ? 1 : 0);

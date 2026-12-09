// generator.js — pure Node, no Electron dependency (unit-testable).
// generateHTML(data) -> full single-file index.html string:
//   assets/template.html + PRODUCTS array serialized + tokens substituted.
// Deterministic: same input data always gives the same output string.

const fs = require('fs');
const path = require('path');

const TEMPLATE_PATH = path.join(__dirname, '..', 'assets', 'template.html');

let cachedTemplate = null;
function loadTemplate() {
  if (!cachedTemplate) cachedTemplate = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  return cachedTemplate;
}

// When the discount is OFF, "0% OFF" text would read badly all over the page.
// These exact phrases (as they appear after token substitution with pct = 0)
// are rewritten to discount-free wording. With the discount ON this map is
// never applied, so the output matches the live site exactly.
const DISCOUNT_OFF_CLEANUP = [
  ['Up to 0% OFF — order on WhatsApp.', 'Order on WhatsApp.'],
  ['all at 0% OFF. Tap', 'all at honest prices. Tap'],
  ['Up to <em>0% Off</em>', 'Best prices'],
  ['<span class="off-pill">0% OFF</span>', ''],
  ['Up to 0% OFF, ordered in one tap on WhatsApp.', 'Ordered in one tap on WhatsApp.'],
  ['<b>6 Perfumes</b> · <b>6 Attars</b> · 0% OFF · 100% Original', '<b>6 Perfumes</b> · <b>6 Attars</b> · 100% Original'],
  ['All 50 ml · 0% OFF', 'All 50 ml'],
  ['Honest prices, with up to 0% OFF across the collection', 'Honest prices across the collection'],
  ['Prices shown include the 0% OFF offer.', 'Prices shown are our honest store prices.'],
  ['The crossed-out price and 0% OFF badge update automatically from the price.',
   'The crossed-out price and discount badge update automatically from the price.'],
  ['0% OFF', '']
];

// A settings text may mention the old "30% OFF" wording; keep it in step with
// the current discount percentage (or 0 when the discount is off).
function discountText(str, pct) {
  if (typeof str !== 'string') return str;
  return str.split('30% OFF').join(pct + '% OFF').split('30% Off').join(pct + '% Off');
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Serialize products exactly like the live site's JS array (JSON is valid JS).
function serializeProducts(products) {
  return JSON.stringify(products, null, 2);
}

function generateHTML(data) {
  if (!data || !Array.isArray(data.products) || !data.settings) {
    throw new Error('generateHTML needs { products: [...], settings: {...} }');
  }
  const s = data.settings;
  const pct = s.discountEnabled === false ? 0 : (Number(s.discountPct) || 0);
  const t = s.theme || {};

  let out = loadTemplate();

  // 1. Products array
  if (!out.includes('/*__RARA_PRODUCTS_JSON__*/')) {
    throw new Error('Template is missing the /*__RARA_PRODUCTS_JSON__*/ token');
  }
  out = out.split('/*__RARA_PRODUCTS_JSON__*/').join(serializeProducts(data.products));

  // 2. Text / contact / social tokens
  const textTokens = {
    __ANNOUNCEMENT_TEXT__: discountText(s.announcementText, pct),
    __WELCOME_WORD_1__: (s.welcomeWords && s.welcomeWords[0]) || '',
    __WELCOME_WORD_2__: (s.welcomeWords && s.welcomeWords[1]) || '',
    __WELCOME_WORD_3__: (s.welcomeWords && s.welcomeWords[2]) || '',
    __HERO_HEADING__: s.heroHeading,
    __HERO_SUB__: discountText(s.heroSub, pct),
    __HERO_META__: discountText(s.heroMeta, pct),
    __FEATURE_HEADING__: s.featureHeading,
    __FEATURE_TEXT__: discountText(s.featureText, pct),
    __ABOUT_TEXT__: discountText(s.aboutText, pct),
    __FOOTER_NOTE__: discountText(s.footerNote, pct),
    __OUTLET1_NAME__: s.outlet1Name,
    __OUTLET2_NAME__: s.outlet2Name,
    __OUTLET1_ADDRESS__: s.outlet1Address,
    __OUTLET2_ADDRESS__: s.outlet2Address,
    __SUNDAY_NOTE__: s.sundayNote,
    __SUNDAY_NOTE_FOOTER__: s.sundayNoteFooter,
    __WHATSAPP_NUMBER__: s.whatsappNumber,
    __WHATSAPP_DISPLAY__: s.whatsappDisplay,
    __INSTAGRAM_URL__: s.instagramUrl,
    __TIKTOK_URL__: s.tiktokUrl,
    __FACEBOOK_URL__: s.facebookUrl,
    __SOCIAL_HANDLE__: s.socialHandle,
    __DISCOUNT_PCT__: String(pct),
    __THEME_BG__: t.bg,
    __THEME_HEADER_BG__: t.headerBg,
    __THEME_BTN_BG__: t.btnBg,
    __THEME_BTN_INK__: t.btnInk,
    __THEME_ACCENT__: t.accent,
    __THEME_BANNER_BG__: t.bannerBg,
    __THEME_BANNER_TEXT__: t.bannerText
  };
  (s.whyBullets || []).forEach((b, idx) => {
    textTokens['__WHY_BULLET_' + (idx + 1) + '__'] = discountText(b, pct);
  });

  for (const [token, value] of Object.entries(textTokens)) {
    if (value === undefined || value === null) {
      throw new Error('Missing settings value for token ' + token);
    }
    out = out.split(token).join(String(value));
  }

  // 3. Discount OFF: rewrite leftover "0% OFF" phrases into clean wording.
  if (s.discountEnabled === false) {
    for (const [from, to] of DISCOUNT_OFF_CLEANUP) out = out.split(from).join(to);
  }

  // 4. Safety net: no unfilled token may leak into the published site.
  const leftover = out.match(/__([A-Z0-9_]+)__/g);
  if (leftover) throw new Error('Unfilled template tokens left: ' + [...new Set(leftover)].join(', '));

  return out;
}

// Crossed-out ("was") price, same formula as the live site:
// 30% OFF lands exactly on the real price: was = round(price / (1 - pct/100)).
// At 30%: round(3199 / 0.7) = 4570.
function wasPrice(price, pct) {
  const p = Number(pct) || 0;
  if (p <= 0) return Math.round(Number(price) || 0);
  return Math.round((Number(price) || 0) / (1 - p / 100));
}

module.exports = { generateHTML, wasPrice, discountText, escapeHtml, serializeProducts, loadTemplate };

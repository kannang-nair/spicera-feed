// Daily job: read the live Spicera site and write spicera-products.csv (Meta/Pinterest) and products.json (app).
// Evaluates ONLY the catalog constants in an empty vm context. Usage: node build-feed.mjs [saved-home.html]
import fs from 'node:fs';
import vm from 'node:vm';

const SITE = 'https://spiceranatural.co.in';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';
const html = process.argv[2]
  ? fs.readFileSync(process.argv[2], 'utf8')
  : await fetch(SITE + '/', { headers: { 'user-agent': UA } }).then((r) => { if (!r.ok) throw new Error('site HTTP ' + r.status); return r.text(); });

const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
const main = scripts.find((s) => /const CAT_LABELS/.test(s) && /P\s*=\s*\[/.test(s));
if (!main) throw new Error('catalog script not found (bot-check page?)');

function slice(name) {
  const m = new RegExp('(?:const|let|var)\\s+' + name + '\\s*=\\s*').exec(main);
  if (!m) throw new Error(name + ' missing');
  let i = m.index + m[0].length;
  const open = main[i], close = { '[': ']', '{': '}' }[open];
  let depth = 0, q = null;
  const start = i;
  for (; i < main.length; i++) {
    const c = main[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && main[i + 1] === '*') { i = main.indexOf('*/', i) + 1; continue; }
    if (c === '/' && main[i + 1] === '/') { i = main.indexOf('\n', i); continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) { i++; break; }
  }
  return vm.runInNewContext('(' + main.slice(start, i) + ')', Object.create(null), { timeout: 2000 });
}

const FIELDS = ['name', 'img', 'cat', 'origin', 'prices', 'highlights', 'f6', 'slug', 'skus', 'was'];
const products = slice('P').map((row) => Object.fromEntries(FIELDS.map((k, i) => [k, row[i]])));
if (products.length < 20) throw new Error('suspiciously few products: ' + products.length);

const css = {};
for (const m of html.matchAll(/\.(pimg-[\w-]+)\s*\{background-image:url\(([^)]+)\)\}/g)) css[m[1]] = m[2];

const live = products.map((p) => ({
  slug: p.slug, name: p.name, origin: p.origin, cat: p.cat, hidden: !!p.f6,
  prices: p.prices, was: p.was || null, skus: p.skus || {}, image: css[p.img] || '',
}));
fs.writeFileSync('products.json', JSON.stringify({ updated: new Date().toISOString(), products: live }));

const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const rows = ['id,title,description,availability,condition,price,link,image_link,brand,google_product_category,product_type,item_group_id,sale_price'];
for (const p of products) {
  if (p.f6) continue;
  for (const [w, price] of Object.entries(p.prices)) {
    const was = p.was?.[w];
    const desc = p.highlights?.[0] ? `${p.highlights[0][1]} Origin: ${p.origin}.` : `${p.name} from ${p.origin}.`;
    rows.push([
      p.skus?.[w] || `${p.slug}-${w}`, `${p.name} ${w}`, desc, 'in stock', 'new',
      `${(was && was > price ? was : price).toFixed(2)} INR`, `${SITE}/#product=${p.slug}`,
      css[p.img] || '', 'Spicera', 'Food, Beverages & Tobacco > Food Items', p.cat, p.slug,
      was && was > price ? `${price.toFixed(2)} INR` : '',
    ].map(q).join(','));
  }
}
fs.writeFileSync('spicera-products.csv', rows.join('\n') + '\n');
console.log('products', live.length, 'feed rows', rows.length - 1);

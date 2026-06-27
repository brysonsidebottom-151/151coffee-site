// Runs on every Netlify deploy. Reads YAML content files and regenerates
// drinks-data.js and the STORES array in locator.js.

const fs = require('fs');
const path = require('path');

function parseYaml(text) {
  // Minimal YAML parser for our specific flat/nested structure.
  // We avoid a dependency to keep the build simple.
  const lines = text.split('\n');
  const result = {};
  let currentKey = null;
  let inList = false;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const listMatch = line.match(/^  - (.*)$/);
    if (listMatch && inList && currentKey) {
      result[currentKey].push(parseValue(listMatch[1]));
      continue;
    }

    const kvMatch = line.match(/^([a-zA-Z][a-zA-Z0-9_]*): ?(.*)$/);
    if (kvMatch) {
      const key = kvMatch[1];
      const val = kvMatch[2].trim();
      if (val === '') {
        result[key] = [];
        currentKey = key;
        inList = true;
      } else {
        result[key] = parseValue(val);
        currentKey = key;
        inList = false;
      }
    }
  }
  return result;
}

function parseValue(v) {
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (v.startsWith('"') && v.endsWith('"')) return v.slice(1, -1);
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1);
  const n = Number(v);
  if (!isNaN(n) && v !== '') return n;
  return v;
}

const CATEGORY_SLUG = {
  'Coffee': 'coffee',
  'Cold Brew': 'coldbrew',
  'Dirty Pops': 'dirtypop',
  'Energy': 'energy',
  'Hot Food': 'hotfood',
  'Kids': 'kids',
  'Refreshers': 'refreshers',
  'Smoothies': 'smoothies',
  'Teas': 'teas',
  'Treats': 'treats',
};

// ── Build drinks-data.js ─────────────────────────────────────────────────────
const drinksDir = 'content/drinks';
const drinkFiles = fs.readdirSync(drinksDir)
  .filter(f => f.endsWith('.yaml'))
  .sort();

const drinks = {};
for (const file of drinkFiles) {
  const slug = path.basename(file, '.yaml');
  const d = parseYaml(fs.readFileSync(path.join(drinksDir, file), 'utf8'));
  drinks[slug] = {
    name: d.name || '',
    category: d.category || '',
    catSlug: CATEGORY_SLUG[d.category] || d.category.toLowerCase(),
    subtitle: d.subtitle || '',
    description: d.description || '',
    image: d.image || '',
    tags: Array.isArray(d.tags) ? d.tags : [],
  };
}

const drinksJs = `const DRINKS = ${JSON.stringify(drinks, null, 2)};\n`;
fs.writeFileSync('drinks-data.js', drinksJs);
console.log(`Built drinks-data.js — ${drinkFiles.length} items`);

// ── Build STORES in locator.js ───────────────────────────────────────────────
const locsDir = 'content/locations';
const locFiles = fs.readdirSync(locsDir)
  .filter(f => f.endsWith('.yaml'))
  .sort((a, b) => {
    const la = parseYaml(fs.readFileSync(path.join(locsDir, a), 'utf8'));
    const lb = parseYaml(fs.readFileSync(path.join(locsDir, b), 'utf8'));
    return (la.displayOrder || 99) - (lb.displayOrder || 99);
  });

const stores = locFiles.map(file => {
  const l = parseYaml(fs.readFileSync(path.join(locsDir, file), 'utf8'));
  return {
    name: l.name || '',
    address: l.address || '',
    city: l.city || '',
    state: l.state || '',
    zip: String(l.zip || ''),
    lat: Number(l.lat) || 0,
    lng: Number(l.lng) || 0,
  };
});

const storesLine = `const STORES = ${JSON.stringify(stores, null, 4)};`;
let locJs = fs.readFileSync('locator.js', 'utf8');
locJs = locJs.replace(/const STORES\s*=\s*\[[\s\S]*?\];/, storesLine);
fs.writeFileSync('locator.js', locJs);
console.log(`Built locator.js STORES — ${locFiles.length} locations`);

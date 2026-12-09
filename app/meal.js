// Meal math shared by the review/builder sheet. Pure functions so meal.test.mjs can check them.

// Set in app/.env: EXPO_PUBLIC_API_URL (the hosted server) and EXPO_PUBLIC_APP_TOKEN (matches the server's APP_TOKEN).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';
export const API_HEADERS = { 'Content-Type': 'application/json', 'X-App-Token': process.env.EXPO_PUBLIC_APP_TOKEN ?? '' };

export const NUTRIENTS = ['calories', 'protein_g', 'carbs_g', 'fat_g'];
export const SERVING_CHIPS = [0.5, 1, 1.5, 2]; // quick picks, like OpenNutriTracker's ½× 1× 2×

const num = (v) => (Number.isFinite(Number(v)) ? Math.max(Number(v), 0) : 0);

// Ingredients describe the whole recipe; it makes `makes` servings and you ate `ate` of them.
export function mealTotals(ingredients, makes = 1, ate = 1) {
  const f = num(ate) / Math.max(num(makes), 1);
  return Object.fromEntries(NUTRIENTS.map((k) => [k, Math.round(ingredients.reduce((sum, i) => sum + num(i[k]), 0) * f)]));
}

// Photo result -> ingredient list. Falls back to one line item if the AI skipped the breakdown.
export function ingredientsFrom(result) {
  const list = (Array.isArray(result?.ingredients) ? result.ingredients : []).filter((i) => i && i.name);
  if (list.length) return list.map(cleanIngredient);
  return [cleanIngredient({ name: result?.name || 'Meal', amount: '1 plate', ...result })];
}

export const cleanIngredient = (i) => ({
  name: String(i.name).slice(0, 80),
  amount: String(i.amount ?? '').slice(0, 40),
  ...Object.fromEntries(NUTRIENTS.map((k) => [k, Math.round(num(i[k]))])),
});

export const stepServing = (x, d) => Math.min(10, Math.max(0.25, Math.round((x + d) * 4) / 4));
export const stepMakes = (x, d) => Math.min(20, Math.max(1, x + d));

// Every call to our server. Render answers with a web page, not JSON, while it's deploying or down.
export async function postApi(path, body) {
  const r = await fetch(`${API_URL}${path}`, { method: 'POST', headers: API_HEADERS, body: JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  if (!data) throw new Error('The server is waking up. Try again in a minute.');
  if (!r.ok) throw new Error(data.error || `Server error ${r.status}`);
  return data;
}

export async function fetchIngredients(text) {
  const data = await postApi('/ingredients', { text });
  return (data.ingredients || []).filter((i) => i && i.name).map(cleanIngredient);
}

// ---- Barcode lookup: Open Food Facts (free, no key). Per serving when the label has one, else per 100 g. ----
export function parseOffProduct(d) {
  const p = d?.status === 1 ? d.product : null;
  const n = p?.nutriments;
  if (!n) return null;
  const per = (sfx) => {
    const kj = n[`energy${sfx}`];
    const kcal = n[`energy-kcal${sfx}`] ?? (kj != null ? kj / 4.184 : null);
    if (kcal == null) return null;
    return { calories: kcal, protein_g: n[`proteins${sfx}`], carbs_g: n[`carbohydrates${sfx}`], fat_g: n[`fat${sfx}`] };
  };
  const serving = p.serving_size ? per('_serving') : null;
  const vals = serving || per('_100g');
  if (!vals) return null;
  const brand = p.brands?.split(',')[0]?.trim();
  const dupe = brand && p.product_name?.toLowerCase().includes(brand.toLowerCase());
  const name = [dupe ? null : brand, p.product_name].filter(Boolean).join(' ') || 'Scanned food';
  return cleanIngredient({ name, amount: serving ? p.serving_size : '100 g', ...vals });
}

export async function lookupBarcode(code) {
  if (!/^\d{8,14}$/.test(code)) return null; // EAN/UPC are 8–14 digits
  const fields = 'product_name,brands,serving_size,nutriments';
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`, {
    headers: { 'User-Agent': 'SnapCal/1.0 (personal app)' }, // OFF asks apps to identify themselves
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Food database error ${r.status}`);
  return parseOffProduct(await r.json());
}

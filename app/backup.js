// Copy/paste backup of everything logged, for moving data between copies of the app (each has its own storage).
const KEY = /^(meals-\d{4}-\d{2}-\d{2}|weights|savedMeals|calorieGoal)$/;

export const backupKeys = (keys) => keys.filter((k) => KEY.test(k));

export const makeBackup = (rows) => JSON.stringify({ snapcal: 1, data: Object.fromEntries(rows.filter(([, v]) => v != null)) });

// Pasted text is untrusted: only known keys, and each value must be the JSON shape the app stores.
export function parseBackup(text) {
  let b;
  try {
    b = JSON.parse(String(text).trim());
  } catch {
    throw new Error('That isn’t a SnapCal backup. Copy it again from the old app.');
  }
  if (b?.snapcal !== 1 || typeof b.data !== 'object' || b.data === null) throw new Error('That isn’t a SnapCal backup.');
  const rows = Object.entries(b.data).filter(([k, v]) => {
    if (!KEY.test(k) || typeof v !== 'string') return false;
    try {
      const x = JSON.parse(v);
      return k === 'calorieGoal' ? Number.isFinite(x) : Array.isArray(x);
    } catch {
      return false;
    }
  });
  if (!rows.length) throw new Error('The backup is empty.');
  return rows;
}

// Lists merge with what's already on this phone instead of replacing it: weigh-ins by timestamp, saved meals by id.
const MERGE = { weights: (x) => x.date, savedMeals: (x) => x.id };
export const mergeRows = (rows, current) =>
  rows.map(([k, v]) => {
    const id = MERGE[k];
    if (!id) return [k, v];
    const items = [...JSON.parse(current[k] ?? '[]'), ...JSON.parse(v)].filter((x) => x && typeof x === 'object');
    const list = [...new Map(items.map((x) => [id(x), x])).values()];
    if (k === 'weights') list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    return [k, JSON.stringify(list)];
  });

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

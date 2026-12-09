import assert from 'node:assert/strict';
import { backupKeys, makeBackup, parseBackup } from './backup.js';

assert.deepEqual(backupKeys(['meals-2026-12-04', 'weights', 'soundOn', 'savedMeals', 'calorieGoal', 'meals-x']), ['meals-2026-12-04', 'weights', 'savedMeals', 'calorieGoal']);
const rows = [['meals-2026-12-04', '[{"id":1,"calories":500}]'], ['weights', '[{"date":"2026-12-04","lb":178}]'], ['calorieGoal', '1850'], ['savedMeals', null]];
const text = makeBackup(rows);
assert.deepEqual(parseBackup(`  ${text}\n`), rows.slice(0, 3));
assert.throws(() => parseBackup('hello'), /isn’t a SnapCal backup/);
assert.throws(() => parseBackup('{"snapcal":1,"data":{"soundOn":"1"}}'), /empty/);
// junk values and unknown keys are dropped
assert.deepEqual(parseBackup(JSON.stringify({ snapcal: 1, data: { weights: '{"a":1}', 'meals-2026-12-05': 'not json', evil: '[]', calorieGoal: '1850' } })), [['calorieGoal', '1850']]);
console.log('ok backup');

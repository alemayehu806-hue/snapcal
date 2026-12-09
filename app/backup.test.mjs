import assert from 'node:assert/strict';
import { backupKeys, makeBackup, mergeRows, parseBackup } from './backup.js';

assert.deepEqual(backupKeys(['meals-2026-12-04', 'weights', 'soundOn', 'savedMeals', 'calorieGoal', 'meals-x']), ['meals-2026-12-04', 'weights', 'savedMeals', 'calorieGoal']);
const rows = [['meals-2026-12-04', '[{"id":1,"calories":500}]'], ['weights', '[{"date":"2026-12-04","lb":178}]'], ['calorieGoal', '1850'], ['savedMeals', null]];
const text = makeBackup(rows);
assert.deepEqual(parseBackup(`  ${text}\n`), rows.slice(0, 3));
assert.throws(() => parseBackup('hello'), /isn’t a SnapCal backup/);
assert.throws(() => parseBackup('{"snapcal":1,"data":{"soundOn":"1"}}'), /empty/);
// junk values and unknown keys are dropped
assert.deepEqual(parseBackup(JSON.stringify({ snapcal: 1, data: { weights: '{"a":1}', 'meals-2026-12-05': 'not json', evil: '[]', calorieGoal: '1850' } })), [['calorieGoal', '1850']]);
// pasting keeps weigh-ins and saved meals already on the phone
const merged = Object.fromEntries(mergeRows(
  [['weights', '[{"date":"2026-12-01","lb":180},{"date":"2026-12-03","lb":179}]'], ['savedMeals', '[{"id":"a","name":"old"}]'], ['calorieGoal', '1700']],
  { weights: '[{"date":"2026-12-03","lb":179},{"date":"2026-12-07","lb":177}]', savedMeals: '[{"id":"b","name":"new"}]' },
));
assert.deepEqual(JSON.parse(merged.weights).map((w) => w.lb), [180, 179, 177]);
assert.deepEqual(JSON.parse(merged.savedMeals).map((m) => m.id), ['b', 'a']);
assert.equal(merged.calorieGoal, '1700');
console.log('ok backup');

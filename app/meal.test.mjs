import assert from 'node:assert/strict';
import { ingredientsFrom, mealTotals, stepMakes, stepServing } from './meal.js';

const chicken = { name: 'chicken', amount: '6 oz', calories: 280, protein_g: 52, carbs_g: 0, fat_g: 6 };
const rice = { name: 'rice', amount: '1 cup', calories: 205, protein_g: 4, carbs_g: 45, fat_g: 0 };

assert.deepEqual(mealTotals([chicken, rice]), { calories: 485, protein_g: 56, carbs_g: 45, fat_g: 6 });
assert.deepEqual(mealTotals([chicken, rice], 1, 2), { calories: 970, protein_g: 112, carbs_g: 90, fat_g: 12 });
// batch of 4 servings, ate 1
assert.deepEqual(mealTotals([chicken, rice], 4, 1), { calories: 121, protein_g: 14, carbs_g: 11, fat_g: 2 });
assert.deepEqual(mealTotals([], 1, 1), { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
assert.equal(mealTotals([{ name: 'x', calories: 'junk' }, { name: 'y', calories: -50 }]).calories, 0);

assert.equal(ingredientsFrom({ name: 'Bowl', ingredients: [chicken, null, { amount: 'no name' }] }).length, 1);
assert.deepEqual(ingredientsFrom({ name: 'Pizza', calories: 285, protein_g: 12, carbs_g: 36, fat_g: 10 }),
  [{ name: 'Pizza', amount: '1 plate', calories: 285, protein_g: 12, carbs_g: 36, fat_g: 10 }]);

assert.equal(stepServing(1, 0.5), 1.5);
assert.equal(stepServing(0.25, -0.5), 0.25);
assert.equal(stepServing(10, 1), 10);
assert.equal(stepMakes(1, -1), 1);
console.log('ok meal');

import { parseOffProduct } from './meal.js';
const nutella = { status: 1, product: { product_name: 'Nutella', brands: 'Ferrero, Nutella', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } };
assert.deepEqual(parseOffProduct(nutella), { name: 'Ferrero Nutella', amount: '100 g', calories: 539, protein_g: 6, carbs_g: 58, fat_g: 31 });
const bar = { status: 1, product: { product_name: 'Protein Bar', serving_size: '1 bar (60 g)', nutriments: { 'energy-kcal_serving': 200, proteins_serving: 21, carbohydrates_serving: 22, fat_serving: 8, 'energy-kcal_100g': 333 } } };
assert.deepEqual(parseOffProduct(bar), { name: 'Protein Bar', amount: '1 bar (60 g)', calories: 200, protein_g: 21, carbs_g: 22, fat_g: 8 });
assert.equal(parseOffProduct({ status: 1, product: { product_name: 'x', nutriments: { energy_100g: 418.4 } } }).calories, 100); // kJ only
assert.equal(parseOffProduct({ status: 0 }), null);
assert.equal(parseOffProduct({ status: 1, product: { product_name: 'water', nutriments: {} } }), null);
assert.equal(parseOffProduct({ status: 1, product: { product_name: 'Quest Bar', brands: 'Quest', nutriments: { 'energy-kcal_100g': 1 } } }).name, 'Quest Bar');
console.log('ok barcode');

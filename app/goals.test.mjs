import assert from 'node:assert/strict';
import { streakFrom, weeksToGoal, crossedMilestones, MILESTONES } from './goals.js';
assert.deepEqual(MILESTONES, [195, 190, 185, 180]);

const ok = { logged: true, kcal: 1800 }, over = { logged: true, kcal: 2500 }, none = { logged: false, kcal: 0 };
assert.equal(streakFrom([ok, ok, ok, over], 2000), 3);
assert.equal(streakFrom([none, ok, ok, none], 2000), 2); // today not logged yet keeps streak
assert.equal(streakFrom([over, ok, none], 2000), 1);
assert.equal(streakFrom([none, none, ok], 2000), 0);
// a day eaten under its old 2000 goal still counts after the goal drops to 1700
assert.equal(streakFrom([{ logged: true, kcal: 1600 }, { logged: true, kcal: 1900, goal: 2000 }, { logged: true, kcal: 1900 }], 1700), 2);
assert.equal(weeksToGoal(198), 18);
assert.equal(weeksToGoal(178), 0);
assert.deepEqual(crossedMilestones(196, 194.5), [195]);
assert.deepEqual(crossedMilestones(191, 184), [190, 185]);
assert.deepEqual(crossedMilestones(170, 172), []);
console.log('ok');
import { coachMessage, nextStreakGoal, dailyLine, greeting } from './goals.js';
assert.match(coachMessage({ logged: false, kcalLeft: 2000, proteinLeft: 160, hour: 8 }), /Fresh day/);
assert.match(coachMessage({ logged: false, kcalLeft: 2000, proteinLeft: 160, hour: 14 }), /Nothing logged/);
assert.match(coachMessage({ logged: true, kcalLeft: -50, proteinLeft: 0, hour: 20 }), /over today/);
assert.match(coachMessage({ logged: true, kcalLeft: 400, proteinLeft: 0, hour: 20 }), /Protein goal done/);
assert.match(coachMessage({ logged: true, kcalLeft: 200, proteinLeft: 30, hour: 20 }), /Only 200 cal/);
assert.match(coachMessage({ logged: true, kcalLeft: 900, proteinLeft: 80, hour: 18 }), /80g protein to go/);
assert.match(coachMessage({ logged: true, kcalLeft: 900, proteinLeft: 80, hour: 12 }), /900 cal/);
assert.equal(nextStreakGoal(0), 3);
assert.equal(nextStreakGoal(7), 14);
assert.equal(nextStreakGoal(200), 230);
assert.equal(typeof dailyLine(new Date(2026, 11, 31)), 'string');
assert.equal(greeting(9), 'Good morning');
assert.equal(greeting(20), 'Good evening');
console.log('ok coach');
import { lockInScore, rankFor, SPOTIFY } from './goals.js';
assert.equal(lockInScore({ logged: false, kcal: 0, protein: 0, weighedToday: false }), 0);
assert.equal(lockInScore({ logged: true, kcal: 1600, protein: 160, weighedToday: true }), 100);
assert.equal(lockInScore({ logged: true, kcal: 2500, protein: 80, weighedToday: false }), 38); // logged + half protein, over kcal
assert.equal(lockInScore({ logged: true, kcal: 1500, protein: 400, weighedToday: false }), 75); // protein capped
assert.equal(rankFor(0).name, 'Warming up');
assert.equal(rankFor(40).name, 'Locking in');
assert.equal(rankFor(99).name, 'Locked in');
assert.equal(rankFor(100).name, 'Fully locked');
assert.equal(SPOTIFY.search('Eye of the Tiger').web, 'https://open.spotify.com/search/Eye%20of%20the%20Tiger');
console.log('ok lockin');

import { GOALS, SCHEDULE, SNACKS, WINDOW, fmtTime, windowStatus } from './goals.js';
assert.equal(GOALS.carbs_g, 130); // (1700 - 4×160 - 9×60) / 4
assert.equal(SCHEDULE.reduce((n, x) => n + x.kcal, 0), GOALS.calories);
assert.equal(SCHEDULE.reduce((n, x) => n + x.protein, 0), GOALS.protein_g);
assert.ok(SCHEDULE.every((x) => x.time >= WINDOW.open && x.time <= WINDOW.close));
assert.equal(fmtTime(12 * 60), '12:00 PM');
assert.equal(fmtTime(17 * 60 + 15), '5:15 PM');
assert.equal(fmtTime(9 * 60 + 5), '9:05 AM');
assert.equal(windowStatus(9 * 60).open, false);
assert.match(windowStatus(9 * 60).label, /opens in 3h 0m/);
assert.equal(windowStatus(12 * 60).open, true);
assert.equal(windowStatus(12 * 60).next.id, 'eat-snack');
assert.match(windowStatus(17 * 60 + 30).label, /closes in 30m/);
assert.equal(windowStatus(18 * 60).open, false);
assert.equal(windowStatus(18 * 60).next, null);
assert.ok(SNACKS.every((x) => [x.calories, x.protein_g, x.carbs_g, x.fat_g].every(Number.isInteger)));
console.log('ok window');

import { weeklyChange, weightTrend } from './goals.js';
{
  const now = new Date(2026, 11, 30, 9);
  const at = (daysAgo, lb, h = 8) => ({ date: new Date(2026, 11, 30 - daysAgo, h).toISOString(), lb });
  const pts = weightTrend([at(40, 190), at(8, 178), at(7, 177), at(1, 176), at(0, 176.5, 7), at(0, 175, 9)], now);
  assert.equal(pts.length, 4); // 40 days ago is outside the window; two weigh-ins today count once
  assert.deepEqual(pts[pts.length - 1], { day: 29, lb: 175, avg: 175.5 }); // last today wins; avg of 176 and 175
  assert.equal(pts[0].avg, 178);
  assert.equal(weeklyChange(pts), -2); // 175.5 now vs 177.5 a week earlier (day 22: avg of 178, 177)
  assert.equal(weeklyChange(pts.slice(-2)), null);
  assert.deepEqual(weightTrend([], now), []);
}
console.log('ok trend');

import { goalsFor, scheduleFor, stalled } from './goals.js';
{
  const now = new Date(2026, 11, 30, 9);
  const at = (daysAgo, lb) => ({ date: new Date(2026, 11, 30 - daysAgo, 8).toISOString(), lb });
  const flat = Array.from({ length: 16 }, (_, i) => at(15 - i, 176 + (i % 2) * 0.4)); // 16 daily weigh-ins, bouncing, no drop
  assert.equal(stalled(flat, now), true);
  const losing = Array.from({ length: 16 }, (_, i) => at(15 - i, 178 - i * 0.15)); // ~1 lb/week
  assert.equal(stalled(losing, now), false);
  assert.equal(stalled(flat.slice(-10), now), false); // under 2 weeks of history
  assert.equal(stalled(flat.slice(0, 12), now), false); // last weigh-in 4 days ago: stale
  assert.equal(stalled([at(15, 176), at(14, 176), at(1, 176)], now), false); // too few recent weigh-ins
  assert.deepEqual(goalsFor(1550), { calories: 1550, protein_g: 160, carbs_g: 93, fat_g: 60 });
  assert.deepEqual(goalsFor(GOALS.calories), GOALS);
  const sched = scheduleFor(1550);
  assert.equal(sched.reduce((a, x) => a + x.kcal, 0), 1550);
  assert.match(sched[2].notify, /About 600 cal/);
  assert.equal(lockInScore({ logged: true, kcal: 1600, protein: 160, weighedToday: true }, goalsFor(1550)), 75);
}
console.log('ok plateau');

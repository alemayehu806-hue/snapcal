// Your weights come from EXPO_PUBLIC_START_LB / EXPO_PUBLIC_GOAL_LB (app/.env and EAS env), so they stay out of git.
export const PROFILE = {
  startLb: Number(process.env.EXPO_PUBLIC_START_LB) || 200,
  goalLb: Number(process.env.EXPO_PUBLIC_GOAL_LB) || 180,
  lbPerWeek: 1,
};

// Set calories under your maintenance (Mifflin-St Jeor BMR × activity); ~500/day under ≈ 1 lb/week. Adjust ±150 if the 7-day average stalls 2 weeks.
// Protein and fat stay put; carbs fill the rest (4 cal per g of protein or carbs, 9 per g of fat).
const FIXED = { protein_g: 160, fat_g: 60 };
export const goalsFor = (calories) => ({ calories, ...FIXED, carbs_g: Math.round((calories - 4 * FIXED.protein_g - 9 * FIXED.fat_g) / 4) });
export const GOALS = goalsFor(1700);
export const PLATEAU_KCAL = 1550;

// Every 5 lb below the start weight, ending at the goal.
const top = Math.floor((PROFILE.startLb - 1) / 5) * 5;
export const MILESTONES = [...Array.from({ length: Math.max(0, Math.ceil((top - PROFILE.goalLb) / 5)) }, (_, i) => top - 5 * i), PROFILE.goalLb];

export const CHECK_IN = [
  'Weigh in every morning: after the bathroom, before eating.',
  'Judge your weekly average, not single days. Water swings 2–4 lb.',
  'Average not moving after 2 weeks? Drop 150 kcal.',
  'Losing more than 2 lb/week? Add 150 kcal back.',
];

export const STAY_FULL = [
  '🍗 Protein at every meal. It keeps you fullest.',
  '🥦 Pile on volume: veggies, fruit, popcorn, soups.',
  '🥤 Skip liquid calories. Drink water, diet soda or black coffee.',
  '😴 Sleep 7+ hours. Bad sleep makes you hungrier.',
];

// days[0] is today: { logged, kcal, goal? }. Each day is judged by the goal it had; older days fall back to `goal`.
// Today not done yet doesn't break the streak.
export function streakFrom(days, goal) {
  let n = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i].logged && days[i].kcal <= (days[i].goal ?? goal)) n++;
    else if (i > 0) break;
  }
  return n;
}

export const weeksToGoal = (currentLb) => Math.max(0, Math.ceil((currentLb - PROFILE.goalLb) / PROFILE.lbPerWeek));

// Milestones crossed going from prev to next weight (downward only).
export const crossedMilestones = (prev, next) => MILESTONES.filter((m) => prev > m && next <= m);

// High-protein, high-volume, low-effort. Numbers are approximate.
export const MEAL_IDEAS = [
  { emoji: '🥣', name: 'Greek yogurt bowl', kcal: 280, protein: 30, mins: 2,
    how: '1 cup nonfat Greek yogurt + 1 cup berries + 1 tsp honey + sprinkle of granola. Add a scoop of protein powder for +20g protein.' },
  { emoji: '🍳', name: 'Big egg scramble', kcal: 320, protein: 38, mins: 8,
    how: '2 eggs + 1 cup liquid egg whites, scrambled with a handful of spinach and peppers. Top with salsa. Huge plate, very filling.' },
  { emoji: '🍗', name: 'Rotisserie chicken salad', kcal: 420, protein: 42, mins: 5,
    how: 'Store-bought rotisserie chicken breast (5 oz) over a bagged salad kit, use half the dressing. Zero cooking.' },
  { emoji: '🌯', name: 'Tuna yogurt wrap', kcal: 360, protein: 42, mins: 5,
    how: '1 can tuna + 3 tbsp Greek yogurt (instead of mayo) + mustard, pickles, lettuce in a high-fiber/low-carb tortilla.' },
  { emoji: '🌶️', name: 'Crockpot turkey chili', kcal: 400, protein: 38, mins: 15,
    how: 'Brown 1 lb lean ground turkey, dump in crockpot with 2 cans beans, 1 can diced tomatoes, chili seasoning. 6 hrs low. Makes 4 bowls for the week.' },
  { emoji: '🍚', name: 'Chicken burrito bowl', kcal: 520, protein: 48, mins: 10,
    how: '5 oz chicken (air fryer or rotisserie) + ½ cup rice + ½ cup black beans + salsa + lettuce. Batch-prep chicken on Sunday.' },
  { emoji: '🐟', name: 'Air fryer salmon plate', kcal: 480, protein: 36, mins: 15,
    how: '5 oz salmon, 400°F for 10 min. Microwave-steam a bag of frozen broccoli and a small potato. Lemon + salt.' },
  { emoji: '🍍', name: 'Cottage cheese + fruit', kcal: 200, protein: 26, mins: 1,
    how: '1 cup low-fat cottage cheese + pineapple or peaches. Best late-night snack on a cut.' },
  { emoji: '🍿', name: 'Popcorn snack', kcal: 100, protein: 3, mins: 3,
    how: '3 cups air-popped or light microwave popcorn. Tons of volume for 100 calories when you just need to munch.' },
  { emoji: '🥤', name: 'Protein shake', kcal: 160, protein: 30, mins: 1,
    how: '1 scoop whey + water or unsweetened almond milk + ice. Blend with ½ banana if you want it thick.' },
];

// One per day, rotates by day of year.
export const DAILY_LINES = [
  'Lock in. Nobody is coming to do this for you.',
  'You don’t need a perfect day. You need a logged day.',
  `Future you at ${PROFILE.goalLb} is already proud of today. Don’t let him down.`,
  'Hungry for a minute, locked in for life.',
  'Discipline is choosing what you want most over what you want now.',
  'Small deficits, big results. Stack the days.',
  'The scale lags. Your habits don’t. Stay locked.',
  'Protein first. Excuses never.',
  'Nobody ever regretted the clean meal.',
  'One lb a week is 18 lb by spring. Keep showing up.',
  'Cravings pass in 15 minutes. Your goal doesn’t.',
  'Consistency beats intensity. Every single time.',
  'Headphones in. Phone down. Locked in.',
  'Comfort is the enemy. Get uncomfortable.',
]

export const dailyLine = (date) => {
  const dayOfYear = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / 86400000);
  return DAILY_LINES[dayOfYear % DAILY_LINES.length];
};

export const STREAK_GOALS = [3, 7, 14, 30, 60, 90, 180];
export const nextStreakGoal = (streak) => STREAK_GOALS.find((n) => n > streak) ?? streak + 30;

export const greeting = (hour) => (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');

// The coach reacts to how today is going.
export function coachMessage({ logged, kcalLeft, proteinLeft, hour }) {
  if (!logged && hour < 11) return 'Fresh day. Start with protein and the rest gets easy. 🍳';
  if (!logged) return 'Nothing logged yet. Snap your next meal to keep the streak alive ⚡';
  if (kcalLeft < 0) return 'A little over today. One day doesn’t undo a week. Back at it tomorrow 💪';
  if (proteinLeft <= 0) return 'Protein goal done ✅ This is what a perfect day looks like.';
  if (kcalLeft < 300) return `Only ${kcalLeft} cal left. Keep it light: popcorn or cottage cheese 🍿`;
  if (hour >= 17 && proteinLeft > 50) return `${proteinLeft}g protein to go. A shake or tuna wrap covers it 🥤`;
  return `${kcalLeft} cal and ${proteinLeft}g protein left. You’ve got this 🔥`;
}

// Daily Lock-in score: 4 habits x 25 points.
export function lockInScore({ logged, kcal, protein, weighedToday }, goals = GOALS) {
  let score = 0;
  if (logged) score += 25;
  if (logged && kcal <= goals.calories) score += 25;
  score += Math.round(25 * Math.min(Math.max(protein, 0) / goals.protein_g, 1));
  if (weighedToday) score += 25;
  return score;
}

export const RANKS = [
  { min: 0, name: 'Warming up', icon: 'lock-open' },
  { min: 40, name: 'Locking in', icon: 'lock-open' },
  { min: 75, name: 'Locked in', icon: 'lock-closed' },
  { min: 100, name: 'Fully locked', icon: 'shield-checkmark' },
];
export const rankFor = (score) => RANKS.filter((r) => score >= r.min).pop();

// LOCK IN speech: full podcast episode, streamed in-app (public podcast feed audio).
// "IT'S NOT OVER UNTIL I WIN", Weekly Motivation by Ben Lionel Scott (Feb 18, 2024, ~11 min). Speech starts at 0:00.
export const LOCK_IN_SPEECHES = [
  {
    title: 'IT’S NOT OVER UNTIL I WIN',
    artist: 'Ben Lionel Scott · Weekly Motivation',
    episodeUrl: 'https://dts.podtrac.com/redirect.mp3/pscrb.fm/rss/p/traffic.libsyn.com/secure/blspodcast/89RU489F3000DJR235887602E.mp3?dest-id=2051288',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/53/1a/6d/531a6d06-deaa-2623-4789-32eb78cf6ed0/mza_8130371752660105527.jpg/600x600bb.jpg',
  },
];

// Your hype picks from your Spotify liked songs. Tap plays a 30s preview in-app.
// Slow ones left out on purpose (Cece's Interlude, Practice, Sunflower, Fireworks, etc).
export const HYPE_TRACKS = [
  { title: 'Konnichiwa', artist: 'Future' },
  { title: 'Ran To Atlanta', artist: 'Drake' },
  { title: 'I DID IT', artist: 'DJ Khaled' },
  { title: 'Rodeo (Solo)', artist: 'Lah Pat' },
  { title: 'Under Ground Kings', artist: 'Drake' },
  { title: 'Dead Fresh', artist: 'Lil Baby' },
  { title: 'Snow in Skyami', artist: 'Future' },
  { title: 'Fuk You Mean', artist: 'Toosii' },
  { title: 'Up All Night', artist: 'Drake' },
  { title: 'What You Saying', artist: 'Lil Uzi Vert' },
  { title: 'Show Me A Good Time', artist: 'Drake' },
  { title: 'wgft (Remix)', artist: 'Gunna' },
  { title: 'Gemstone', artist: 'Don Toliver' },
]

const enc = encodeURIComponent;
// Spotify app links first, web fallback if the app isn't installed.
export const SPOTIFY = {
  liked: { app: 'spotify:collection:tracks', web: 'https://open.spotify.com/collection/tracks' },
  search: (q) => ({ app: `spotify:search:${enc(q)}`, web: `https://open.spotify.com/search/${enc(q)}` }),
};

// ---- Eating window (Mrwhosetheboss's 90-day cut, via Doctor Mike: last bite 6 PM, first bite noon) ----
// Times are minutes after midnight. Targets add up to GOALS.
export const WINDOW = { open: 12 * 60, close: 18 * 60 };
const BASE_SCHEDULE = [
  { id: 'eat-meal-1', time: 12 * 60, emoji: '🍗', title: 'Meal 1 · break the fast', kcal: 650, protein: 60,
    idea: 'Burrito bowl or rotisserie chicken salad, plus a piece of fruit.',
    notify: 'Window’s open. Break the fast with protein: about 650 cal, 60g protein.' },
  { id: 'eat-snack', time: 15 * 60, emoji: '🥤', title: 'Protein snack', kcal: 300, protein: 40,
    idea: 'Protein shake + an apple, or a Greek yogurt bowl.',
    notify: 'Snack time: about 300 cal, 40g protein. A shake + fruit does it.' },
  { id: 'eat-meal-2', time: 17 * 60 + 15, emoji: '🍽️', title: 'Last meal', kcal: 750, protein: 60,
    idea: 'Salmon plate or turkey chili with a big pile of veggies. Done by 6.',
    notify: 'Last meal. About {kcal} cal, 60g protein. Kitchen closes at 6.' },
  { id: 'eat-close', time: 18 * 60, emoji: '🔒', title: 'Kitchen closed', kcal: 0, protein: 0,
    idea: 'Water, sparkling water, tea or black coffee until noon.',
    notify: 'Kitchen closed 🔒 Nothing but zero-cal drinks until noon. Stay locked.' },
];
// A lower calorie goal comes off the last meal.
export const scheduleFor = (calories = GOALS.calories) =>
  BASE_SCHEDULE.map((x) => {
    const kcal = x.id === 'eat-meal-2' ? x.kcal - (GOALS.calories - calories) : x.kcal;
    return { ...x, kcal, notify: x.notify.replace('{kcal}', kcal) };
  });
export const SCHEDULE = scheduleFor();

export const fmtTime = (min) => {
  const h = Math.floor(min / 60) % 24, m = min % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const fmtLeft = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);

// now = minutes after midnight. next = the upcoming SCHEDULE slot (or null after close).
export function windowStatus(now) {
  if (now < WINDOW.open) return { open: false, label: `Fasting · window opens in ${fmtLeft(WINDOW.open - now)}`, next: SCHEDULE[0] };
  if (now >= WINDOW.close) return { open: false, label: `Kitchen closed · opens at ${fmtTime(WINDOW.open)}`, next: null };
  return { open: true, label: `Window open · closes in ${fmtLeft(WINDOW.close - now)}`, next: SCHEDULE.find((x) => x.time > now) ?? null };
}

// Hungry inside the window: high protein or high volume, ~200 cal or less. Tap to log.
export const SNACKS = [
  { emoji: '🥤', name: 'Protein shake', amount: '1 scoop whey + water', calories: 120, protein_g: 24, carbs_g: 3, fat_g: 2 },
  { emoji: '🥛', name: 'Greek yogurt cup', amount: '5.3 oz nonfat', calories: 90, protein_g: 16, carbs_g: 6, fat_g: 0 },
  { emoji: '🥩', name: 'Beef jerky', amount: '1 oz', calories: 80, protein_g: 13, carbs_g: 3, fat_g: 1 },
  { emoji: '🥚', name: 'Hard-boiled eggs', amount: '2 eggs', calories: 140, protein_g: 12, carbs_g: 1, fat_g: 10 },
  { emoji: '🍍', name: 'Cottage cheese', amount: '½ cup low-fat', calories: 90, protein_g: 12, carbs_g: 5, fat_g: 2 },
  { emoji: '🦃', name: 'Turkey roll-ups', amount: '3 oz deli turkey + mustard', calories: 90, protein_g: 15, carbs_g: 3, fat_g: 1 },
  { emoji: '🧀', name: 'Light string cheese', amount: '1 stick', calories: 60, protein_g: 7, carbs_g: 1, fat_g: 3 },
  { emoji: '🫛', name: 'Edamame', amount: '1 cup shelled', calories: 190, protein_g: 17, carbs_g: 14, fat_g: 8 },
  { emoji: '🍿', name: 'Popcorn', amount: '3 cups air-popped', calories: 95, protein_g: 3, carbs_g: 19, fat_g: 1 },
  { emoji: '🍎', name: 'Apple + peanut butter', amount: '1 apple + 1 tbsp PB', calories: 190, protein_g: 4, carbs_g: 26, fat_g: 8 },
  { emoji: '🥕', name: 'Carrots + hummus', amount: '1 cup + 2 tbsp', calories: 120, protein_g: 3, carbs_g: 15, fat_g: 5 },
  { emoji: '🥒', name: 'Pickles', amount: '2 spears', calories: 10, protein_g: 0, carbs_g: 2, fat_g: 0 },
];

// Hungry while fasting: zero-calorie fixes.
export const FASTING_FIXES = [
  '💧 Big glass of water first. Thirst often feels like hunger.',
  '🫧 Sparkling water or diet soda for something with a kick.',
  '☕ Black coffee or plain tea. Both blunt hunger.',
  '⚡ Electrolytes in your water, stevia only (his trick). Don’t overdo the sodium.',
  '🍬 Sugar-free gum keeps your mouth busy.',
  '⏱️ Wait 15 minutes. Hunger comes in waves and passes.',
];

// ---- Weight trend: daily weigh-ins + 7-day rolling average (judge the average, not single days) ----
const DAY_MS = 86400000;
// weights: [{ date: ISO, lb }]. Returns the last `days` days: [{ day: 0..days-1, lb, avg }]. Last weigh-in of a day wins.
export function weightTrend(weights, now = new Date(), days = 30) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  const byDay = new Map();
  for (const w of weights) {
    const d = new Date(w.date);
    byDay.set(Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - start) / DAY_MS), w.lb);
  }
  const all = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
  return all
    .filter(([i]) => i >= 0 && i < days)
    .map(([i, lb]) => {
      const win = all.filter(([j]) => j > i - 7 && j <= i).map(([, v]) => v);
      return { day: i, lb, avg: Math.round((win.reduce((a, b) => a + b, 0) / win.length) * 10) / 10 };
    });
}

// Change in the 7-day average vs about a week earlier (negative = losing). null until there's a week of data.
export function weeklyChange(points) {
  const last = points[points.length - 1];
  const prev = last && [...points].reverse().find((p) => p.day <= last.day - 7);
  return prev ? Math.round((last.avg - prev.avg) * 10) / 10 : null;
}

// Plateau: 7-day average hasn't dropped 0.5 lb in 14 days. Needs a weigh-in in the last 3 days and 5+ in the last 2 weeks.
export function stalled(weights, now = new Date()) {
  const pts = weightTrend(weights, now, 30);
  const last = pts[pts.length - 1];
  if (!last || last.day < 27) return false;
  const prev = [...pts].reverse().find((p) => p.day <= last.day - 14);
  const recent = pts.filter((p) => p.day > last.day - 14).length;
  return !!prev && recent >= 5 && last.avg - prev.avg > -0.5;
}

import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, AppState, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
// Per-weight imports so only these font files ship, not the whole family.
import { Nunito_500Medium } from '@expo-google-fonts/nunito/500Medium';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import * as Haptics from 'expo-haptics';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CHECK_IN, GOALS, HYPE_TRACKS, LOCK_IN_SPEECHES, MEAL_IDEAS, MILESTONES, PLATEAU_KCAL, PROFILE, SPOTIFY, STAY_FULL,
  goalsFor, scheduleFor, stalled, coachMessage, lockInScore, rankFor, crossedMilestones, dailyLine, greeting, nextStreakGoal, streakFrom, weeksToGoal,
} from './goals';
import { C, CARD, F, ICON, R } from './theme';
import { findPreview } from './music';
import { API_HEADERS, API_URL, cleanIngredient, ingredientsFrom } from './meal';
import EatingWindow from './EatingWindow';
import EatOut from './EatOut';
import Scanner from './Scanner';
import WeightChart from './WeightChart';
import MealSheet from './MealSheet';
import { backupKeys, makeBackup, mergeRows, parseBackup } from './backup';
const MACROS = [
  { key: 'protein_g', label: 'protein', color: C.protein },
  { key: 'carbs_g', label: 'carbs', color: C.carbs },
  { key: 'fat_g', label: 'fat', color: C.fat },
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
// Local date, not UTC, so evening meals don't land on tomorrow.
const dayKey = (d) => `meals-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const loadDay = async (key) => {
  try {
    return JSON.parse((await AsyncStorage.getItem(key)) ?? '[]');
  } catch {
    return [];
  }
};
// A saved plateau goal from an older, higher base never beats today's base.
const capGoal = (v) => Math.min(Number(v) || GOALS.calories, GOALS.calories);
const clamp01 = (x) => Math.min(Math.max(x || 0, 0), 1);

const openSpotify = async ({ app, web }) => {
  try {
    await Linking.openURL(app);
  } catch {
    // Spotify app not installed: open the web player instead.
    Linking.openURL(web).catch(() => Alert.alert('Could not open Spotify'));
  }
};

const DAILY_ID = 'daily-lock-in';

// Show the banner even when the app is already open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const minutesNow = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

// One daily reminder per eating-window slot. The 12:00 one keeps DAILY_ID so tapping it plays the speech.
// Re-scheduled on each launch so wording/time changes take effect.
async function scheduleDailyLockIn(schedule) {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;
  for (const [i, x] of schedule.entries()) {
    const identifier = i === 0 ? DAILY_ID : x.id;
    await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: i === 0 ? '🔒 LOCK IN · window open' : `${x.emoji} ${x.title}`,
        body: i === 0 ? `Tap for your lock-in speech. ${x.notify}` : x.notify,
        sound: 'default',
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: Math.floor(x.time / 60), minute: x.time % 60 },
    });
  }
}

export default function App() {
  const [fontsLoaded] = useFonts({ Anton_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black });
  if (!fontsLoaded) {
    return (
      <View style={[s.screen, s.center]}>
        <ActivityIndicator color={C.accent} accessibilityLabel="Loading" />
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <Home />
    </SafeAreaProvider>
  );
}

function Home() {
  const today = startOfDay(new Date());
  const [tab, setTab] = useState('today');
  const [day, setDay] = useState(today);
  const [meals, setMeals] = useState([]);
  const [pendingUri, setPendingUri] = useState(null);
  const [weights, setWeights] = useState([]);
  const [streak, setStreak] = useState(0);
  const [celebrate, setCelebrate] = useState(null); // { emoji, title, body }
  const [draft, setDraft] = useState(null); // meal open in the review/builder sheet
  const [saved, setSaved] = useState([]); // My meals
  const [scanning, setScanning] = useState(false);
  const [nowMin, setNowMin] = useState(minutesNow);
  const [calorieGoal, setCalorieGoal] = useState(null); // null until loaded; drops to PLATEAU_KCAL on a weight plateau
  const goals = goalsFor(calorieGoal ?? GOALS.calories);
  useEffect(() => {
    const t = setInterval(() => setNowMin(minutesNow()), 30000);
    return () => clearInterval(t);
  }, []);
  const dayRef = useRef(dayKey(today));
  const insets = useSafeAreaInsets();

  // ---- Music: in-app 30s song previews; LOCK IN plays a full motivational speech ----
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [nowPlaying, setNowPlaying] = useState(null); // { title, artist, artwork, query }
  const [loadingTrack, setLoadingTrack] = useState(null);
  const [soundOn, setSoundOn] = useState(true);
  const [myHype, setMyHype] = useState([]); // hype songs Gemini picked from your Spotify
  const [spotifyState, setSpotifyState] = useState('loading'); // loading | connected | off | error
  const [refreshing, setRefreshing] = useState(false);

  const loadMyHype = async () => {
    try {
      const r = await fetch(`${API_URL}/hype`, { headers: API_HEADERS });
      const data = await r.json();
      if (r.status === 404) return setSpotifyState('off');
      if (!r.ok) throw new Error(data.error);
      setMyHype(data.tracks || []);
      setSpotifyState('connected');
    } catch {
      setSpotifyState('error');
    }
  };
  const refresh = async () => {
    setRefreshing(true);
    await loadMyHype();
    setRefreshing(false);
  };
  useEffect(() => {
    loadMyHype();
    // The free server sleeps after ~15 min idle; poke it on every return to the app so it's awake by the time you snap.
    const sub = AppState.addEventListener('change', (st) => st === 'active' && fetch(`${API_URL}/`).catch(() => {}));
    return () => sub.remove();
  }, []);

  const playTrack = async (t, volume = 1) => {
    setLoadingTrack(t.title);
    try {
      const p = t.episodeUrl
        ? { title: t.title, artist: t.artist, previewUrl: t.episodeUrl, artwork: t.artwork }
        : await findPreview(t.title, t.artist);
      player.replace({ uri: p.previewUrl });
      // Clips with a start point begin muted; the effect below jumps to the start, then unmutes.
      player.volume = t.startSec ? 0 : volume;
      player.play();
      setNowPlaying({
        ...p,
        query: `${t.title} ${t.artist}`,
        uri: t.uri,
        startSec: t.startSec || 0,
        endSec: t.endSec,
      });
    } catch (e) {
      Alert.alert('Couldn’t load that song', e.message);
    } finally {
      setLoadingTrack(null);
    }
  };

  // Keep speech clips inside [startSec, endSec]: self-correcting, so it works even when
  // switching between two clips of the same audiobook (no reliable "loaded" edge in that case).
  useEffect(() => {
    const start = nowPlaying?.startSec;
    if (!start || !status.playing) return;
    if (status.currentTime < start - 1) {
      player.seekTo(start);
      return;
    }
    if (player.volume === 0) player.volume = 1;
    if (nowPlaying.endSec && status.currentTime >= nowPlaying.endSec) player.pause();
  }, [status.currentTime, status.playing]);

  const clipStart = nowPlaying?.startSec || 0;
  const clipEnd = nowPlaying?.endSec || status.duration || 30;
  const clipDone = status.didJustFinish || (!status.playing && status.currentTime >= clipEnd - 0.5);

  const stopMusic = () => {
    player.pause();
    setNowPlaying(null);
  };

  // LOCK IN intro: the motivational speech. Guarded so app-open + notification tap don't double-start.
  const lastIntro = useRef(0);
  const hypeIntro = () => {
    if (Date.now() - lastIntro.current < 10000) return;
    lastIntro.current = Date.now();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    playTrack(LOCK_IN_SPEECHES[Math.floor(Math.random() * LOCK_IN_SPEECHES.length)]);
  };

  // Tapping the 12:00 notification plays the speech even if music is muted.
  const notifResponse = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (notifResponse?.notification.request.identifier === DAILY_ID) hypeIntro();
  }, [notifResponse]);
  useEffect(() => {
    if (calorieGoal != null) scheduleDailyLockIn(scheduleFor(calorieGoal)).catch(() => {});
  }, [calorieGoal]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    AsyncStorage.setItem('soundOn', next ? '1' : '0').catch(() => {});
    if (!next) stopMusic();
  };

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'duckOthers' }).catch(() => {});
    AsyncStorage.getItem('soundOn')
      .then((v) => {
        const on = v !== '0';
        setSoundOn(on);
        if (on) hypeIntro(); // plays every time the app opens; mute button turns it off
      })
      .catch(() => {});
  }, []);

  const cheer = (c) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCelebrate(c);
  };

  useEffect(() => {
    const key = dayKey(day);
    dayRef.current = key;
    setMeals([]);
    loadDay(key).then((m) => dayRef.current === key && setMeals(m));
  }, [day]);

  useEffect(() => {
    AsyncStorage.getItem('weights').then((v) => v && setWeights(JSON.parse(v))).catch(() => {});
    AsyncStorage.getItem('savedMeals').then((v) => v && setSaved(JSON.parse(v))).catch(() => {});
    AsyncStorage.getItem('calorieGoal').then((v) => setCalorieGoal(capGoal(v))).catch(() => setCalorieGoal(GOALS.calories));
  }, []);

  // Weight stuck for 2 weeks? Lower the target once. Checked on each weigh-in.
  const plateauCheck = (nextWeights) => {
    if (goals.calories <= PLATEAU_KCAL || !stalled(nextWeights)) return false;
    setCalorieGoal(PLATEAU_KCAL);
    AsyncStorage.setItem('calorieGoal', String(PLATEAU_KCAL)).catch(() => {});
    Alert.alert(
      `New target: ${PLATEAU_KCAL.toLocaleString()} cal`,
      `Your 7-day average hasn’t dropped in 2 weeks, so your daily target is now ${PLATEAU_KCAL.toLocaleString()}. The ${GOALS.calories - PLATEAU_KCAL} comes off your last meal (now about ${scheduleFor(PLATEAU_KCAL)[2].kcal} cal). Protein stays at ${GOALS.protein_g}g. Moving more helps too.`,
    );
    return true;
  };

  const writeSaved = (next) => {
    setSaved(next);
    AsyncStorage.setItem('savedMeals', JSON.stringify(next)).catch(() => Alert.alert('Could not save to My meals'));
  };
  const deleteSaved = (m) =>
    Alert.alert('Remove from My meals?', m.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => writeSaved(saved.filter((x) => x.id !== m.id)) },
    ]);

  // Recount the streak whenever meals change (last 90 days).
  useEffect(() => {
    const keys = Array.from({ length: 90 }, (_, i) => dayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)));
    AsyncStorage.multiGet(keys)
      .then((rows) => {
        const days = rows.map(([, v]) => {
          const list = v ? JSON.parse(v) : [];
          return { logged: list.length > 0, kcal: list.reduce((sum, m) => sum + (m.calories || 0), 0) };
        });
        setStreak(streakFrom(days, goals.calories));
      })
      .catch(() => {});
  }, [meals, goals.calories]);

  const currentLb = weights.length ? weights[weights.length - 1].lb : PROFILE.startLb;
  const lostLb = PROFILE.startLb - currentLb;
  const goalProgress = clamp01(lostLb / (PROFILE.startLb - PROFILE.goalLb));

  const logWeight = () =>
    Alert.prompt(
      'Log your weight',
      'Weigh in the morning, after the bathroom, before eating.',
      (text) => {
        const lb = parseFloat(text);
        if (!(lb > 80 && lb < 500)) return Alert.alert('Enter your weight in pounds, like 176.4');
        const next = [...weights, { date: new Date().toISOString(), lb }];
        setWeights(next);
        AsyncStorage.setItem('weights', JSON.stringify(next)).catch(() => Alert.alert('Could not save weight'));
        const hit = crossedMilestones(currentLb, lb);
        if (plateauCheck(next)) return;
        if (hit.includes(PROFILE.goalLb)) cheer({ emoji: '🏆', title: 'Goal reached!', body: `You hit ${PROFILE.goalLb}. You actually did it.` });
        else if (hit.length) cheer({ emoji: '🎉', title: `${hit[hit.length - 1]} unlocked!`, body: `${(PROFILE.startLb - lb).toFixed(1)} lb down. Keep going.` });
        else if (lb < currentLb) cheer({ emoji: '📉', title: `Down ${(currentLb - lb).toFixed(1)} lb`, body: 'The work is working.' });
        else Haptics.selectionAsync().catch(() => {});
      },
      'plain-text',
      '',
      'decimal-pad'
    );

  // Read-modify-write from storage so switching days mid-analysis can't overwrite the wrong day.
  const writeDay = async (key, update) => {
    const prev = await loadDay(key);
    const next = update(prev);
    await AsyncStorage.setItem(key, JSON.stringify(next));
    if (dayRef.current === key) setMeals(next);
    return [prev, next];
  };

  const addMeal = async (useCamera) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return Alert.alert('Permission needed', 'Allow access in Settings to add a meal.');

    const opts = { mediaTypes: ['images'], quality: 0.5, base64: true };
    const res = useCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled) return;
    const asset = res.assets[0];
    const key = dayKey(day);

    setTab('today');
    setPendingUri(asset.uri);
    try {
      const r = await fetch(`${API_URL}/analyze`, {
        method: 'POST',
        headers: API_HEADERS,
        body: JSON.stringify({ image: asset.base64, media_type: 'image/jpeg' }), // picker returns JPEG base64
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `Server error ${r.status}`);
      if (!data.is_food) return Alert.alert('No food found', 'Try a clearer photo of your meal.');
      setDraft({ mode: 'photo', key, uri: asset.uri, name: data.name, ingredients: ingredientsFrom(data), makes: 1, servings: 1 });
    } catch (e) {
      Alert.alert('Could not analyze photo', e.message);
    } finally {
      setPendingUri(null);
    }
  };

  // New meals go to the top; an edited meal keeps its spot and time.
  const logMeal = async ({ mode, key, ...meal }, saveIt) => {
    setDraft(null);
    if (saveIt) {
      writeSaved([{ id: Date.now().toString(), name: meal.name, ingredients: meal.ingredients, makes: meal.makes }, ...saved.filter((m) => m.name !== meal.name)]);
    }
    try {
      const [prev, next] = await writeDay(key, (list) =>
        mode === 'edit' ? list.map((m) => (m.id === meal.id ? meal : m)) : [{ ...meal, id: Date.now().toString(), eatenAt: new Date().toISOString() }, ...list]
      );
      const protein = (list) => list.reduce((sum, m) => sum + (m.protein_g || 0), 0);
      if (protein(prev) < goals.protein_g && protein(next) >= goals.protein_g) {
        cheer({ emoji: '💪', title: 'Protein goal smashed!', body: `${protein(next)}g today. That’s how you keep muscle on a cut.` });
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch {
      Alert.alert('Could not save meal');
    }
  };

  const editMeal = (m) =>
    setDraft({ ...m, mode: 'edit', key: dayKey(day), ingredients: m.ingredients || ingredientsFrom(m), makes: m.makes || 1, servings: m.servings || 1 });

  const openAdd = () =>
    Alert.alert('Add a meal', undefined, [
      { text: 'Take photo', onPress: () => addMeal(true) },
      { text: 'Choose from library', onPress: () => addMeal(false) },
      { text: 'Scan barcode', onPress: () => setScanning(true) },
      { text: 'Build from ingredients', onPress: () => setDraft({ mode: 'build', key: dayKey(day), name: '', ingredients: [], makes: 1, servings: 1 }) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  // Wipes logged meals and weigh-ins (streak recounts from meals). Keeps My meals and settings.
  const resetLogs = () =>
    Alert.alert('Reset all logs?', 'Deletes every logged meal, calorie total and weigh-in. Your saved meals and settings stay. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          try {
            const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('meals-') || k === 'weights' || k === 'calorieGoal');
            await AsyncStorage.multiRemove(keys);
            setMeals([]);
            setWeights([]);
            setCalorieGoal(GOALS.calories);
            setDay(startOfDay(new Date()));
            setTab('today');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          } catch {
            Alert.alert('Could not reset', 'Nothing was deleted. Try again.');
          }
        },
      },
    ]);

  // Move data between copies of SnapCal: Share sheet -> Copy in the old one, paste into a prompt in the new one.
  const copyData = async () => {
    try {
      const rows = await AsyncStorage.multiGet(backupKeys(await AsyncStorage.getAllKeys()));
      await Share.share({ message: makeBackup(rows) });
    } catch {
      Alert.alert('Could not copy your data');
    }
  };
  const pasteData = () =>
    Alert.prompt('Paste your data', 'Long-press the box, tap Paste, then OK. Days in the backup replace the same days here; weigh-ins and saved meals are added.', async (text) => {
      try {
        const rows = mergeRows(parseBackup(text), Object.fromEntries(await AsyncStorage.multiGet(['weights', 'savedMeals'])));
        await AsyncStorage.multiSet(rows);
        const get = (k) => rows.find(([key]) => key === k)?.[1];
        if (get('weights')) setWeights(JSON.parse(get('weights')));
        if (get('savedMeals')) setSaved(JSON.parse(get('savedMeals')));
        if (get('calorieGoal')) setCalorieGoal(capGoal(get('calorieGoal')));
        setDay(startOfDay(new Date()));
        Alert.alert('Data imported', `${rows.filter(([k]) => k.startsWith('meals-')).length} days of meals moved over.`);
      } catch (e) {
        Alert.alert('Could not import', e.message);
      }
    }, 'plain-text', '', 'default');

  const removeMeal = (meal) =>
    Alert.alert('Delete meal?', meal.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => writeDay(dayKey(day), (list) => list.filter((m) => m.id !== meal.id)) },
    ]);

  const total = (k) => meals.reduce((sum, m) => sum + (m[k] || 0), 0);
  const eaten = total('calories');
  const kcalLeft = goals.calories - eaten;
  const isToday = dayKey(day) === dayKey(today);
  const week = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i));
  const streakGoal = nextStreakGoal(streak);
  const weighedToday = weights.length > 0 && dayKey(new Date(weights[weights.length - 1].date)) === dayKey(today);
  const score = lockInScore({ logged: meals.length > 0, kcal: eaten, protein: total('protein_g'), weighedToday }, goals);
  const rank = rankFor(score);
  const openLiked = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    openSpotify(SPOTIFY.liked);
  };

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[s.content, nowPlaying && { paddingBottom: 230 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.accent} />}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={s.appBar}>
          <View style={s.logo}>
            <Ionicons name="lock-closed" size={ICON.md} color={C.onAccent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.appTitle} accessibilityRole="header">LOCK IN</Text>
            <Text style={s.appSub}>SnapCal · {greeting(new Date().getHours())}</Text>
          </View>
          <Pressable
            style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
            onPress={toggleSound}
            accessibilityRole="button"
            accessibilityLabel={soundOn ? 'Mute music' : 'Unmute music'}
          >
            <Ionicons name={soundOn ? 'volume-high' : 'volume-mute'} size={ICON.md} color={C.text} />
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.lockBtn, pressed && s.pressed]}
            onPress={() => {
              if (!soundOn) toggleSound();
              lastIntro.current = 0; // a deliberate tap always replays
              hypeIntro();
            }}
            accessibilityRole="button"
            accessibilityLabel="Lock in: play the It’s Not Over Until I Win speech"
          >
            <Ionicons name="headset" size={ICON.sm} color={C.onAccent} />
            <Text style={s.lockBtnText}>LOCK IN</Text>
          </Pressable>
        </View>

        {tab === 'out' ? (
          <EatOut
            kcalLeft={isToday ? kcalLeft : goals.calories}
            proteinLeft={isToday ? goals.protein_g - total('protein_g') : goals.protein_g}
            onLog={(p) =>
              setDraft({ mode: 'build', key: dayKey(today), name: p.name, makes: 1, servings: 1, ingredients: [cleanIngredient({ ...p, amount: 'restaurant order' })] })
            }
          />
        ) : tab === 'today' ? (
          <>
            <View style={s.chipRow}>
              <Pressable
                style={({ pressed }) => [s.chip, pressed && s.pressed]}
                onPress={logWeight}
                accessibilityRole="button"
                accessibilityLabel={`Weight ${currentLb} pounds. Log weight`}
              >
                <Ionicons name="scale" size={ICON.sm} color={C.accent} />
                <Text style={s.chipText}>{currentLb} lb</Text>
                <Ionicons name="pencil" size={14} color={C.muted} />
              </Pressable>
              <View style={s.chip} accessibilityLabel={`${streak} day streak`}>
                <Ionicons name="flash" size={ICON.sm} color={C.carbs} />
                <Text style={s.chipText}>{streak}-day streak</Text>
              </View>
            </View>

            {isToday && (
              <View style={[CARD, s.scoreCard]}>
                <View style={s.rowBetween}>
                  <View>
                    <Text style={s.overline}>Lock-in score</Text>
                    <View style={s.inline}>
                      <Text style={s.scoreNum}>{score}</Text>
                      <Text style={s.scoreMax}>/100</Text>
                    </View>
                  </View>
                  <View style={[s.rankPill, score >= 75 && { backgroundColor: C.accent }]}>
                    <Ionicons name={rank.icon} size={ICON.sm} color={score >= 75 ? C.onAccent : C.accent} />
                    <Text style={[s.rankText, score >= 75 && { color: C.onAccent }]}>{rank.name.toUpperCase()}</Text>
                  </View>
                </View>
                <View style={[s.track, { marginTop: 12 }]} accessibilityLabel={`Lock-in score ${score} of 100`}>
                  <View style={[s.fill, { width: `${score}%`, backgroundColor: C.accent }]} />
                </View>
                <View style={s.checks}>
                  {[
                    ['Logged food', meals.length > 0],
                    [`Under ${goals.calories}`, meals.length > 0 && eaten <= goals.calories],
                    ['Hit protein', total('protein_g') >= goals.protein_g],
                    ['Weighed in', weighedToday],
                  ].map(([label, done]) => (
                    <View key={label} style={s.check} accessibilityLabel={`${label}: ${done ? 'done' : 'not yet'}`}>
                      <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={ICON.sm} color={done ? C.accent : C.muted} />
                      <Text style={[s.checkText, done && { color: C.text }]}>{label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {isToday && (
              <View style={s.banner}>
                <Ionicons name="chatbubble-ellipses" size={ICON.md} color={C.accent} />
                <Text style={s.bannerText}>
                  {coachMessage({
                    logged: meals.length > 0,
                    kcalLeft,
                    proteinLeft: Math.max(0, goals.protein_g - total('protein_g')),
                    hour: new Date().getHours(),
                  })}
                </Text>
              </View>
            )}

            {isToday && (
              <EatingWindow
                now={nowMin}
                schedule={scheduleFor(goals.calories)}
                onPickSnack={(x) => setDraft({ mode: 'build', key: dayKey(day), name: x.name, ingredients: [cleanIngredient(x)], makes: 1, servings: 1 })}
              />
            )}

            <View style={s.week}>
              {week.map((d) => {
                const selected = dayKey(d) === dayKey(day);
                return (
                  <Pressable
                    key={d.toISOString()}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setDay(d);
                    }}
                    style={({ pressed }) => [s.dayBtn, selected && s.dayBtnOn, pressed && s.pressed]}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={d.toDateString()}
                  >
                    <Text style={[s.dayName, selected && s.dayTextOn]}>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
                    <Text style={[s.dayNum, selected && s.dayTextOn]}>{d.getDate()}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[CARD, s.hero]}>
              <View style={s.heroStats}>
                <Stat icon="arrow-down" tint={C.proteinSoft} color={C.protein} value={eaten} label="eaten" />
                <Stat icon="flag" tint={C.carbsSoft} color={C.carbs} value={goals.calories} label="goal" alignRight />
              </View>
              <Ring size={210} stroke={20} progress={eaten / goals.calories} color={kcalLeft >= 0 ? C.accent : C.danger}>
                <Text style={[s.heroNum, kcalLeft < 0 && { color: C.danger }]}>{Math.abs(kcalLeft)}</Text>
                <Text style={s.heroLabel}>{kcalLeft >= 0 ? 'kcal left' : 'kcal over'}</Text>
              </Ring>
            </View>

            <View style={s.macroRow}>
              {MACROS.map((m) => (
                <View key={m.key} style={[CARD, s.macroCard]} accessibilityLabel={`${m.label} ${total(m.key)} of ${goals[m.key]} grams`}>
                  <View style={s.inline}>
                    <View style={[s.dot, { backgroundColor: m.color }]} />
                    <Text style={s.macroLabel}>{m.label}</Text>
                  </View>
                  <View style={s.track}>
                    <View style={[s.fill, { width: `${clamp01(total(m.key) / goals[m.key]) * 100}%`, backgroundColor: m.color }]} />
                  </View>
                  <Text style={s.macroValue}>{total(m.key)}/{goals[m.key]} g</Text>
                </View>
              ))}
            </View>

            <SectionTitle icon="musical-notes" title="Soundtrack" />
            <View style={[CARD, s.pad]}>
              <View style={s.musicRow}>
                <Pressable
                  style={({ pressed }) => [s.musicBtn, { backgroundColor: C.spotify }, pressed && s.pressed]}
                  onPress={openLiked}
                  accessibilityRole="button"
                  accessibilityLabel="Play my Liked Songs on Spotify"
                >
                  <Ionicons name="heart" size={ICON.md} color={C.onAccent} />
                  <Text style={s.musicBtnText}>My Liked Songs</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [s.musicBtn, { backgroundColor: C.accent }, pressed && s.pressed]}
                  onPress={() => openSpotify(SPOTIFY.search('lock in workout motivation'))}
                  accessibilityRole="button"
                  accessibilityLabel="Find hype playlists on Spotify"
                >
                  <Ionicons name="flash" size={ICON.md} color={C.onAccent} />
                  <Text style={s.musicBtnText}>Hype mix</Text>
                </Pressable>
              </View>
              {[
                ['Lock-in speech · full episode', LOCK_IN_SPEECHES],
                myHype.length ? ['Your hype · synced from Spotify', myHype] : ['Your hype', HYPE_TRACKS],
              ].map(([heading, list]) => (
                <View key={heading}>
                  <Text style={[s.small, { marginTop: 14, marginBottom: 8 }]}>{heading} · tap to play here</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {list.map((t) => (
                      <Pressable
                        key={t.uri || t.title}
                        style={({ pressed }) => [s.trackChip, pressed && s.pressed]}
                        onPress={() => playTrack(t)}
                        disabled={!!loadingTrack}
                        accessibilityRole="button"
                        accessibilityLabel={`Play a preview of ${t.title} by ${t.artist}`}
                      >
                        {loadingTrack === t.title ? (
                          <ActivityIndicator size="small" color={C.accent} />
                        ) : (
                          <Ionicons name={nowPlaying?.query === `${t.title} ${t.artist}` && status.playing ? 'volume-high' : 'play'} size={14} color={C.accent} />
                        )}
                        <View>
                          <Text style={s.trackTitle} numberOfLines={1}>{t.title}</Text>
                          <Text style={s.trackArtist} numberOfLines={1}>{t.artist}</Text>
                        </View>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              ))}
            </View>

            <SectionTitle icon="restaurant" title="Meals" />

            {pendingUri && (
              <View style={[CARD, s.mealRow]}>
                <Image source={{ uri: pendingUri }} style={s.thumb} accessibilityIgnoresInvertColors />
                <View style={{ flex: 1 }}>
                  <Text style={s.mealName}>Analyzing food…</Text>
                  <Text style={s.small}>First scan after a break can take up to a minute.</Text>
                </View>
                <ActivityIndicator color={C.accent} />
              </View>
            )}

            {meals.length === 0 && !pendingUri && (
              <View style={[CARD, s.empty]}>
                <View style={s.emptyIcon}>
                  <Ionicons name="camera" size={ICON.lg} color={C.accent} />
                </View>
                <Text style={s.mealName}>No meals yet</Text>
                <Text style={[s.small, { textAlign: 'center' }]}>Tap + to snap your plate or build it from ingredients. Stay locked.</Text>
              </View>
            )}

            {meals.map((m) => (
              <Pressable
                key={m.id}
                style={({ pressed }) => [CARD, s.mealRow, pressed && s.pressed]}
                onPress={() => editMeal(m)}
                onLongPress={() => removeMeal(m)}
                accessibilityHint="Tap to change servings or ingredients. Long press to delete."
              >
                {m.uri ? (
                  <Image source={{ uri: m.uri }} style={s.thumb} accessibilityIgnoresInvertColors />
                ) : (
                  <View style={[s.thumb, s.center]}>
                    <Ionicons name="restaurant" size={ICON.lg} color={C.accent} />
                  </View>
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.mealName} numberOfLines={1}>{m.name}</Text>
                  <Text style={s.small}>
                    {m.eatenAt ? new Date(m.eatenAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) + ' · ' : ''}
                    {m.servings && m.servings !== 1 ? `${m.servings}× · ` : ''}P {m.protein_g} · C {m.carbs_g} · F {m.fat_g}
                  </Text>
                </View>
                <View style={s.kcalPill}>
                  <Ionicons name="flame" size={14} color={C.fat} />
                  <Text style={s.kcalPillText}>{m.calories}</Text>
                </View>
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <View style={s.quoteCard}>
              <Ionicons name="lock-closed" size={ICON.md} color={C.onAccent} />
              <Text style={s.quote}>{dailyLine(today)}</Text>
            </View>

            <View style={[CARD, s.pad]}>
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={s.overline}>Your journey</Text>
                  <Text style={s.big}>{Math.max(0, currentLb - PROFILE.goalLb).toFixed(1)} lb to go</Text>
                  <Text style={s.small}>
                    {lostLb > 0 ? `${lostLb.toFixed(1)} lb down · ` : ''}finish around{' '}
                    {new Date(today.getTime() + weeksToGoal(currentLb) * 7 * 86400000).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}
                  </Text>
                </View>
                <Pressable style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={logWeight} accessibilityRole="button" accessibilityLabel="Log weight">
                  <Ionicons name="scale" size={ICON.sm} color={C.onAccent} />
                  <Text style={s.buttonText}>Log</Text>
                </Pressable>
              </View>
              <View style={[s.track, s.trackL]} accessibilityLabel={`${Math.round(goalProgress * 100)} percent to goal`}>
                <View style={[s.fill, { width: `${goalProgress * 100}%`, backgroundColor: C.accent }]} />
              </View>
              <View style={s.rowBetween}>
                {MILESTONES.map((m) => {
                  const done = currentLb <= m;
                  return (
                    <View key={m} style={[s.milestone, done && s.milestoneDone]} accessibilityLabel={`${m} pounds, ${done ? 'reached' : 'locked'}`}>
                      <Ionicons name={m === PROFILE.goalLb ? 'trophy' : done ? 'checkmark-circle' : 'lock-closed'} size={14} color={done ? C.accent : C.muted} />
                      <Text style={[s.milestoneText, done && { color: C.text }]}>{m}</Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <WeightChart weights={weights} />

            <View style={[CARD, s.pad, { marginTop: 12 }]}>
              <View style={s.rowBetween}>
                <View>
                  <Text style={s.overline}>Streak</Text>
                  <Text style={s.big}>{streak} {streak === 1 ? 'day' : 'days'}</Text>
                </View>
                <View style={[s.statIcon, s.statIconL, { backgroundColor: C.carbsSoft }]}>
                  <Ionicons name="flash" size={ICON.lg} color={C.carbs} />
                </View>
              </View>
              <View style={[s.track, s.trackL]}>
                <View style={[s.fill, { width: `${(streak / streakGoal) * 100}%`, backgroundColor: C.carbs }]} />
              </View>
              <Text style={s.small}>
                {streakGoal - streak} more day{streakGoal - streak === 1 ? '' : 's'} under {goals.calories} kcal for a {streakGoal}-day streak
              </Text>
            </View>

            <SectionTitle icon="bulb" title="Easy, filling ideas" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -16 }}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 8 }}
            >
              {MEAL_IDEAS.map((idea) => (
                <Pressable
                  key={idea.name}
                  style={({ pressed }) => [CARD, s.idea, pressed && s.pressed]}
                  onPress={() => Alert.alert(idea.name, `${idea.how}\n\n~${idea.kcal} kcal · ${idea.protein}g protein · ${idea.mins} min`)}
                  accessibilityRole="button"
                >
                  <View style={s.ideaTile}>
                    <Text style={{ fontSize: 30 }} accessible={false}>{idea.emoji}</Text>
                  </View>
                  <Text style={s.ideaName} numberOfLines={2}>{idea.name}</Text>
                  <Text style={s.small}>{idea.kcal} kcal · {idea.protein}g protein</Text>
                  <View style={s.inline}>
                    <Ionicons name="time" size={14} color={C.muted} />
                    <Text style={s.small}>{idea.mins} min</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>

            <SectionTitle icon="clipboard" title="Your cut plan" />
            <View style={[CARD, s.pad]}>
              <View style={s.rowBetween}>
                {[
                  ['Calories', goals.calories, '', C.accent],
                  ['Protein', goals.protein_g, 'g', C.protein],
                  ['Carbs', goals.carbs_g, 'g', C.carbs],
                  ['Fat', goals.fat_g, 'g', C.fat],
                ].map(([label, value, unit, color]) => (
                  <View key={label} style={{ alignItems: 'center' }}>
                    <Text style={s.targetNum}>{value}{unit}</Text>
                    <View style={s.inline}>
                      <View style={[s.dot, { backgroundColor: color }]} />
                      <Text style={s.small}>{label}</Text>
                    </View>
                  </View>
                ))}
              </View>
              <Text style={s.planHead}>Weekly check-in</Text>
              {CHECK_IN.map((t) => <Text key={t} style={s.tip}>• {t}</Text>)}
              <Text style={s.planHead}>Stay full</Text>
              {STAY_FULL.map((t) => <Text key={t} style={s.tip}>{t}</Text>)}
              <Text style={[s.small, { marginTop: 12 }]}>Estimates, not medical advice.</Text>
            </View>

            <View style={s.backupRow}>
              <Pressable onPress={copyData} style={({ pressed }) => [s.backupBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityHint="Opens the share sheet with all your logs as text">
                <Ionicons name="copy-outline" size={ICON.md} color={C.text} />
                <Text style={s.backupText}>Copy my data</Text>
              </Pressable>
              <Pressable onPress={pasteData} style={({ pressed }) => [s.backupBtn, pressed && s.pressed]} accessibilityRole="button" accessibilityHint="Imports logs copied from another copy of SnapCal">
                <Ionicons name="clipboard-outline" size={ICON.md} color={C.text} />
                <Text style={s.backupText}>Paste my data</Text>
              </Pressable>
            </View>

            <Pressable
              onPress={resetLogs}
              style={({ pressed }) => [s.resetBtn, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityHint="Deletes all logged meals and weigh-ins after you confirm"
            >
              <Ionicons name="refresh" size={ICON.md} color={C.danger} />
              <Text style={s.resetText}>Reset all logs</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      {nowPlaying && (
        <View style={[s.mini, { bottom: Math.max(insets.bottom, 8) + 108 }]}>
          {nowPlaying.artwork && <Image source={{ uri: nowPlaying.artwork }} style={s.miniArt} accessibilityIgnoresInvertColors />}
          <View style={{ flex: 1 }}>
            <Text style={s.trackTitle} numberOfLines={1}>{nowPlaying.title}</Text>
            <Text style={s.trackArtist} numberOfLines={1}>
              {clipDone ? 'Ended · full version on Spotify' : nowPlaying.artist}
            </Text>
            <View style={[s.track, { height: 4, marginTop: 6 }]}>
              <View style={[s.fill, { width: `${clamp01((status.currentTime - clipStart) / (clipEnd - clipStart)) * 100}%`, backgroundColor: C.accent }]} />
            </View>
          </View>
          <Pressable
            style={({ pressed }) => [s.miniBtn, pressed && s.pressed]}
            onPress={() => {
              if (status.playing) return player.pause();
              if (clipDone) return player.seekTo(clipStart).then(() => player.play());
              player.play();
            }}
            accessibilityRole="button"
            accessibilityLabel={status.playing ? 'Pause' : 'Play'}
          >
            <Ionicons name={status.playing ? 'pause' : 'play'} size={ICON.md} color={C.onAccent} />
          </Pressable>
          <Pressable
            style={({ pressed }) => [s.miniSpotify, pressed && s.pressed]}
            onPress={() =>
              openSpotify(
                nowPlaying.uri
                  ? { app: nowPlaying.uri, web: `https://open.spotify.com/track/${nowPlaying.uri.split(':').pop()}` }
                  : SPOTIFY.search(nowPlaying.query)
              )
            }
            accessibilityRole="button"
            accessibilityLabel="Play full song on Spotify"
          >
            <Text style={s.miniSpotifyText}>FULL</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [s.iconBtnSm, pressed && s.pressed]} onPress={stopMusic} accessibilityRole="button" accessibilityLabel="Stop music">
            <Ionicons name="close" size={ICON.md} color={C.muted} />
          </Pressable>
        </View>
      )}

      <BottomBar tab={tab} setTab={setTab} onAdd={openAdd} busy={!!pendingUri} />
      {scanning && (
        <Scanner
          onClose={() => setScanning(false)}
          onFound={(item) => {
            setScanning(false);
            const next = { mode: 'build', key: dayKey(day), name: item?.name || '', ingredients: item ? [item] : [], makes: 1, servings: 1 };
            // iOS drops a modal presented while another is still sliding away.
            setTimeout(() => setDraft(next), 450);
          }}
        />
      )}
      <MealSheet key={draft ? 'open' : 'closed'} draft={draft} saved={saved} onClose={() => setDraft(null)} onLog={logMeal} onDeleteSaved={deleteSaved} />
      <Celebration value={celebrate} onClose={() => setCelebrate(null)} />
    </SafeAreaView>
  );
}

function Stat({ icon, tint, color, value, label, alignRight }) {
  const align = alignRight ? 'flex-end' : 'flex-start';
  return (
    <View style={{ alignItems: align, gap: 6 }} accessible accessibilityLabel={`${value} ${label}`}>
      <View style={[s.statIcon, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={ICON.md} color={color} />
      </View>
      <View style={{ alignItems: align }}>
        <Text style={s.statValue}>{value}</Text>
        <Text style={s.small}>{label}</Text>
      </View>
    </View>
  );
}

function SectionTitle({ icon, title }) {
  return (
    <View style={s.section}>
      <Ionicons name={icon} size={ICON.md + 2} color={C.text} />
      <Text style={s.sectionText} accessibilityRole="header">{title}</Text>
    </View>
  );
}

function TabButton({ id, icon, label, tab, setTab }) {
  const on = tab === id;
  return (
    <Pressable
      style={({ pressed }) => [s.tab, pressed && s.pressed]}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        setTab(id);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
    >
      <Ionicons name={on ? icon : `${icon}-outline`} size={24} color={on ? C.accent : C.muted} />
      <Text style={[s.tabText, on && { color: C.accent }]}>{label}</Text>
    </Pressable>
  );
}

function BottomBar({ tab, setTab, onAdd, busy }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bottomBar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      <View style={s.tabSide}>
        <TabButton id="today" icon="home" label="Today" tab={tab} setTab={setTab} />
        <TabButton id="out" icon="storefront" label="Eat out" tab={tab} setTab={setTab} />
      </View>
      <View style={s.fabSlot}>
        <Pressable
          style={({ pressed }) => [s.fab, busy && { opacity: 0.5 }, pressed && s.pressed]}
          onPress={onAdd}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Add meal"
          accessibilityState={{ disabled: busy }}
        >
          <Ionicons name="add" size={34} color={C.onAccent} />
        </Pressable>
      </View>
      <View style={s.tabSide}>
        <TabButton id="plan" icon="trending-down" label="Plan" tab={tab} setTab={setTab} />
      </View>
    </View>
  );
}

function Celebration({ value, onClose }) {
  const scale = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!value) return;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce) return scale.setValue(1);
      scale.setValue(0.3);
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
    });
  }, [value]);
  return (
    <Modal visible={!!value} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <View style={[CARD, s.celebrate]} accessibilityViewIsModal>
          <Animated.Text style={[s.celebrateEmoji, { transform: [{ scale }] }]}>{value?.emoji}</Animated.Text>
          <Text style={s.celebrateTitle}>{value?.title}</Text>
          <Text style={s.celebrateBody}>{value?.body}</Text>
          <Pressable
            style={({ pressed }) => [s.button, { marginTop: 20, paddingHorizontal: 28 }, pressed && s.pressed]}
            onPress={onClose}
            accessibilityRole="button"
          >
            <Text style={s.buttonText}>STAY LOCKED</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

function Ring({ size, stroke, progress, color, children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = clamp01(progress);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.surfaceMuted} strokeWidth={stroke} fill="none" />
        {p > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={c * (1 - p)}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.7 },
  center: { alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, backgroundColor: C.canvas },
  content: { padding: 16, paddingBottom: 140 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  small: { fontSize: 13, fontFamily: F.semibold, color: C.muted },

  appBar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  logo: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  appTitle: { fontSize: 30, fontFamily: F.display, color: C.text, letterSpacing: 1, lineHeight: 36 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  connectHint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: C.accentSoft },
  iconBtnSm: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mini: {
    position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10,
    borderRadius: 20, backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.accent,
  },
  miniArt: { width: 48, height: 48, borderRadius: 10 },
  miniBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  miniSpotify: { minHeight: 44, paddingHorizontal: 10, borderRadius: 14, backgroundColor: C.spotify, alignItems: 'center', justifyContent: 'center' },
  miniSpotifyText: { fontFamily: F.display, fontSize: 13, letterSpacing: 1, color: C.onAccent },
  lockBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accent },
  lockBtnText: { fontFamily: F.display, fontSize: 16, letterSpacing: 1, color: C.onAccent },
  scoreCard: { padding: 18, marginTop: 12 },
  scoreNum: { fontSize: 44, fontFamily: F.display, color: C.accent, lineHeight: 52 },
  scoreMax: { fontSize: 18, fontFamily: F.bold, color: C.muted, alignSelf: 'flex-end', marginBottom: 8 },
  rankPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: C.accent },
  rankText: { fontFamily: F.display, fontSize: 15, letterSpacing: 1, color: C.accent },
  checks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: C.surfaceMuted },
  checkText: { fontSize: 13, fontFamily: F.bold, color: C.muted },
  musicRow: { flexDirection: 'row', gap: 10 },
  musicBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, borderRadius: 18 },
  musicBtnText: { fontSize: 15, fontFamily: F.heavy, color: C.onAccent },
  trackChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.surfaceMuted, maxWidth: 200 },
  trackTitle: { fontSize: 14, fontFamily: F.heavy, color: C.text },
  trackArtist: { fontSize: 12, fontFamily: F.semibold, color: C.muted },
  appSub: { fontSize: 13, fontFamily: F.semibold, color: C.muted },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16,
    borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  chipText: { fontSize: 15, fontFamily: F.bold, color: C.text },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.accentSoft, borderRadius: R.m, padding: 14, marginTop: 12 },
  bannerText: { flex: 1, fontSize: 15, fontFamily: F.bold, color: C.text, lineHeight: 21 },

  week: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  dayBtn: { minWidth: 44, minHeight: 52, paddingVertical: 6, borderRadius: R.s, alignItems: 'center', justifyContent: 'center' },
  dayBtnOn: { backgroundColor: C.accent },
  dayName: { fontSize: 12, fontFamily: F.bold, color: C.muted },
  dayNum: { fontSize: 17, fontFamily: F.heavy, color: C.text },
  dayTextOn: { color: C.onAccent },

  hero: { marginTop: 14, padding: 20, alignItems: 'center', borderRadius: R.xl },
  heroStats: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', marginBottom: 4 },
  statIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  statIconL: { width: 52, height: 52, borderRadius: 26 },
  statValue: { fontSize: 20, fontFamily: F.heavy, color: C.text },
  heroNum: { fontSize: 60, fontFamily: F.display, color: C.text, lineHeight: 70 },
  heroLabel: { fontSize: 15, fontFamily: F.semibold, color: C.muted },

  macroRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  macroCard: { flex: 1, padding: 14, gap: 10, borderRadius: R.m },
  dot: { width: 10, height: 10, borderRadius: 5 },
  macroLabel: { fontSize: 15, fontFamily: F.bold, color: C.text },
  macroValue: { fontSize: 14, fontFamily: F.bold, color: C.text },
  track: { height: 8, borderRadius: 4, backgroundColor: C.surfaceMuted, overflow: 'hidden' },
  trackL: { height: 10, borderRadius: 5, marginVertical: 14 },
  fill: { height: '100%', borderRadius: 4 },

  section: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 28, marginBottom: 10 },
  sectionText: { fontSize: 26, fontFamily: F.display, color: C.text, letterSpacing: 1, textTransform: 'uppercase' },

  mealRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, marginBottom: 10 },
  thumb: { width: 60, height: 60, borderRadius: R.s, resizeMode: 'cover', backgroundColor: C.surfaceMuted },
  mealName: { fontSize: 16, fontFamily: F.heavy, color: C.text },
  kcalPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.canvas, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  kcalPillText: { fontSize: 15, fontFamily: F.heavy, color: C.text },
  empty: { padding: 28, alignItems: 'center', gap: 6 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },

  quoteCard: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: C.accent, borderRadius: R.l, padding: 18, marginBottom: 12 },
  quote: { flex: 1, color: C.onAccent, fontSize: 17, fontFamily: F.bold, lineHeight: 24 },
  pad: { padding: 18 },
  overline: { fontSize: 13, fontFamily: F.bold, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 },
  big: { fontSize: 32, fontFamily: F.display, color: C.text, letterSpacing: 0.5 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48,
    paddingHorizontal: 18, borderRadius: 24, backgroundColor: C.accent,
  },
  buttonText: { color: C.onAccent, fontSize: 16, fontFamily: F.heavy },
  milestone: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: C.canvas },
  milestoneDone: { backgroundColor: C.accentSoft },
  milestoneText: { fontSize: 14, fontFamily: F.bold, color: C.muted },

  idea: { width: 168, padding: 14, gap: 4 },
  ideaTile: { width: 52, height: 52, borderRadius: R.s, backgroundColor: C.canvas, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  ideaName: { fontSize: 16, fontFamily: F.heavy, color: C.text },

  targetNum: { fontSize: 26, fontFamily: F.display, color: C.text },
  planHead: { fontSize: 17, fontFamily: F.heavy, color: C.text, marginTop: 18, marginBottom: 6 },
  tip: { fontSize: 15, fontFamily: F.medium, color: C.text, lineHeight: 23 },

  resetBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, marginTop: 24, borderRadius: 24, borderWidth: 1, borderColor: C.danger },
  resetText: { fontSize: 16, fontFamily: F.heavy, color: C.danger },
  backupRow: { flexDirection: 'row', gap: 10, marginTop: 24 },
  backupBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: C.border },
  backupText: { fontSize: 15, fontFamily: F.heavy, color: C.text },

  bottomBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52, gap: 2 },
  tabText: { fontSize: 12, fontFamily: F.bold, color: C.muted },
  tabSide: { flex: 1, flexDirection: 'row' },
  fabSlot: { width: 96, alignItems: 'center' },
  fab: {
    width: 68, height: 68, borderRadius: 34, marginTop: -36, backgroundColor: C.accent,
    alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: C.canvas,
  },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  celebrate: { padding: 28, alignItems: 'center', width: '100%', borderRadius: R.xl },
  celebrateEmoji: { fontSize: 84 },
  celebrateTitle: { fontSize: 34, fontFamily: F.display, color: C.text, marginTop: 8, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 },
  celebrateBody: { fontSize: 16, fontFamily: F.semibold, color: C.muted, marginTop: 6, textAlign: 'center', lineHeight: 23 },
});

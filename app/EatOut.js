// Eat Out tab: name a restaurant, get the best cut-friendly orders for what's left today.
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { C, CARD, F, ICON, R } from './theme';
import { API_HEADERS, API_URL } from './meal';

const SPOTS = ['Chipotle', 'Chick-fil-A', 'Subway', 'In-N-Out', 'Panda Express', 'Taco Bell', 'McDonald’s', 'Starbucks', 'Sushi', 'Pizza place'];
const RULES = [
  '🍗 Build the order around protein: grilled chicken, steak, fish, eggs.',
  '🥗 Sauces and dressings on the side. Dip, don’t pour.',
  '🔥 Grilled, not fried. Skip “crispy” and “battered”.',
  '🥤 Water, diet soda or unsweet tea. Never a calorie drink.',
  '📦 Huge portion? Box half before you start.',
  '🍟 Swap fries for a side salad, fruit or veggies.',
];

export default function EatOut({ kcalLeft, proteinLeft, onLog }) {
  const [place, setPlace] = useState('');
  const [result, setResult] = useState(null); // { place, picks, avoid, tip }
  const [loading, setLoading] = useState(false);

  const search = async (where) => {
    const q = where.trim();
    if (!q || loading) return;
    setPlace(q);
    setLoading(true);
    try {
      const r = await fetch(`${API_URL}/eat-out`, {
        method: 'POST',
        headers: API_HEADERS,
        body: JSON.stringify({ place: q, kcal_left: Math.round(kcalLeft), protein_left: Math.max(0, Math.round(proteinLeft)) }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `Server error ${r.status}`);
      setResult({ place: q, ...data });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert('Could not get picks', e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      <View style={[CARD, s.pad]}>
        <Text style={s.overline}>Eating out</Text>
        <Text style={s.big}>WHERE ARE YOU EATING?</Text>
        <Text style={s.small}>
          You have <Text style={{ color: C.accent }}>{Math.max(0, kcalLeft)} cal</Text> and{' '}
          <Text style={{ color: C.protein }}>{Math.max(0, proteinLeft)}g protein</Text> left today.
        </Text>
        <View style={s.searchRow}>
          <TextInput
            value={place}
            onChangeText={setPlace}
            placeholder="Restaurant or food, like Chipotle"
            placeholderTextColor={C.muted}
            style={s.input}
            returnKeyType="search"
            onSubmitEditing={() => search(place)}
            maxLength={100}
            accessibilityLabel="Restaurant name"
          />
          <Pressable
            onPress={() => search(place)}
            disabled={loading || !place.trim()}
            style={({ pressed }) => [s.go, (loading || !place.trim()) && { opacity: 0.5 }, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Find the best orders"
          >
            {loading ? <ActivityIndicator color={C.onAccent} /> : <Ionicons name="search" size={ICON.md} color={C.onAccent} />}
          </Pressable>
        </View>
        <View style={s.spots}>
          {SPOTS.map((x) => (
            <Pressable
              key={x}
              onPress={() => search(x)}
              disabled={loading}
              style={({ pressed }) => [s.spot, pressed && { opacity: 0.7 }]}
              accessibilityRole="button"
              accessibilityLabel={`Best orders at ${x}`}
            >
              <Text style={s.spotText}>{x}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {loading && (
        <View style={[CARD, s.pad, s.loading]}>
          <ActivityIndicator color={C.accent} />
          <Text style={s.small}>Scanning the {place} menu for your best orders… The first search after a break can take up to a minute.</Text>
        </View>
      )}

      {result && !loading && (
        <>
          <Text style={s.section} accessibilityRole="header">Best at {result.place}</Text>
          {result.picks.map((p, i) => (
            <View key={`${i}-${p.name}`} style={[CARD, s.pick, i === 0 && { borderColor: C.accent }]}>
              <View style={s.rowBetween}>
                <Text style={s.pickName}>{i === 0 ? '🏆 ' : ''}{p.name}</Text>
                <Text style={s.kcal}>{p.calories}</Text>
              </View>
              <Text style={s.macros}>
                <Text style={{ color: C.protein }}>P {p.protein_g}g</Text> · <Text style={{ color: C.carbs }}>C {p.carbs_g}g</Text> · <Text style={{ color: C.fat }}>F {p.fat_g}g</Text>
                {p.calories > kcalLeft ? <Text style={{ color: C.danger }}>  · over what’s left</Text> : null}
              </Text>
              <Text style={s.order}>🗣️ {p.order}</Text>
              <Text style={s.small}>{p.why}</Text>
              <Pressable
                onPress={() => onLog(p)}
                style={({ pressed }) => [s.logBtn, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={`Log ${p.name}`}
              >
                <Ionicons name="add-circle" size={ICON.md} color={C.onAccent} />
                <Text style={s.logText}>LOG THIS</Text>
              </Pressable>
            </View>
          ))}
          {result.avoid.length > 0 && (
            <View style={[CARD, s.pad]}>
              <Text style={s.overline}>Skip these</Text>
              {result.avoid.map((a) => <Text key={a} style={s.tip}>🚫 {a}</Text>)}
              {!!result.tip && <Text style={[s.tip, { color: C.accent, marginTop: 8 }]}>💡 {result.tip}</Text>}
            </View>
          )}
          <Text style={[s.small, { marginTop: 8 }]}>AI estimates from published menus. Check the restaurant’s nutrition page when it matters.</Text>
        </>
      )}

      <Text style={s.section} accessibilityRole="header">Rules for any restaurant</Text>
      <View style={[CARD, s.pad, { gap: 8 }]}>
        {RULES.map((t) => <Text key={t} style={s.tip}>{t}</Text>)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  pad: { padding: 18, gap: 6 },
  overline: { fontSize: 13, fontFamily: F.bold, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 },
  big: { fontSize: 30, fontFamily: F.display, color: C.text, letterSpacing: 0.5 },
  small: { fontSize: 13, fontFamily: F.semibold, color: C.muted, lineHeight: 19 },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  input: { flex: 1, minHeight: 48, paddingHorizontal: 14, borderRadius: R.m, backgroundColor: C.canvas, borderWidth: 1, borderColor: C.border, color: C.text, fontSize: 16, fontFamily: F.semibold },
  go: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  spots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  spot: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 22, backgroundColor: C.surfaceMuted },
  spotText: { fontSize: 14, fontFamily: F.bold, color: C.text },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  section: { fontSize: 26, fontFamily: F.display, color: C.text, letterSpacing: 1, textTransform: 'uppercase', marginTop: 28, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  pick: { padding: 16, gap: 6, marginBottom: 10 },
  pickName: { flex: 1, fontSize: 17, fontFamily: F.heavy, color: C.text },
  kcal: { fontSize: 28, fontFamily: F.display, color: C.accent, lineHeight: 34 },
  macros: { fontSize: 14, fontFamily: F.bold, color: C.muted },
  order: { fontSize: 15, fontFamily: F.semibold, color: C.text, lineHeight: 21 },
  tip: { fontSize: 15, fontFamily: F.medium, color: C.text, lineHeight: 22 },
  logBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 22, backgroundColor: C.accent, marginTop: 6 },
  logText: { fontFamily: F.display, fontSize: 16, letterSpacing: 1, color: C.onAccent },
});

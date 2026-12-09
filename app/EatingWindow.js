// Today's 12–6 eating window: status, the 4 slots, and an "I'm hungry" helper.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { C, CARD, F, ICON, R } from './theme';
import { FASTING_FIXES, SCHEDULE, SNACKS, fmtTime, windowStatus } from './goals';

export default function EatingWindow({ now, schedule, onPickSnack }) {
  const [hungry, setHungry] = useState(false);
  const st = windowStatus(now);

  return (
    <View style={[CARD, s.card]}>
      <View style={[s.status, st.open && s.statusOpen]}>
        <Ionicons name={st.open ? 'restaurant' : 'moon'} size={ICON.sm} color={st.open ? C.onAccent : C.accent} />
        <Text style={[s.statusText, st.open && { color: C.onAccent }]}>{st.label}</Text>
      </View>

      {schedule.map((x) => {
        const isNext = st.next?.id === x.id;
        const done = now >= x.time && !isNext;
        return (
          <View key={x.id} style={[s.slot, isNext && s.slotNext]} accessible accessibilityLabel={`${fmtTime(x.time)}, ${x.title}. ${x.idea}${isNext ? '. Up next.' : ''}`}>
            <Text style={[s.time, done && s.dim]}>{fmtTime(x.time)}</Text>
            <Text style={s.emoji}>{x.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[s.slotTitle, done && s.dim]}>
                {x.title}
                {x.kcal ? <Text style={s.target}>{`  ${x.kcal} cal · ${x.protein}g P`}</Text> : null}
              </Text>
              <Text style={[s.idea, done && s.dim]}>{x.idea}</Text>
            </View>
          </View>
        );
      })}

      <Pressable
        onPress={() => { Haptics.selectionAsync().catch(() => {}); setHungry(true); }}
        style={({ pressed }) => [s.hungryBtn, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        <Ionicons name="fast-food" size={ICON.md} color={C.onAccent} />
        <Text style={s.hungryText}>I’M HUNGRY</Text>
      </Pressable>

      <Modal visible={hungry} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setHungry(false)}>
        <View style={s.sheet}>
          <View style={s.header}>
            <Text style={s.title} accessibilityRole="header">{st.open ? 'Snack smart' : 'Ride the wave'}</Text>
            <Pressable onPress={() => setHungry(false)} style={s.close} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={ICON.lg} color={C.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 10 }}>
            {st.open ? (
              <>
                <Text style={s.lead}>Window’s open. Pick one, tap it to log. All under 200 cal and most are high protein.</Text>
                {SNACKS.map((x) => (
                  <Pressable
                    key={x.name}
                    onPress={() => { setHungry(false); onPickSnack(x); }}
                    style={({ pressed }) => [CARD, s.snack, pressed && { opacity: 0.7 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${x.name}, ${x.amount}, ${x.calories} calories, ${x.protein_g} grams protein. Tap to log.`}
                  >
                    <Text style={s.snackEmoji}>{x.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={s.slotTitle}>{x.name}</Text>
                      <Text style={s.idea}>{x.amount}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={s.kcal}>{x.calories}</Text>
                      <Text style={[s.idea, { color: C.protein }]}>{x.protein_g}g P</Text>
                    </View>
                  </Pressable>
                ))}
              </>
            ) : (
              <>
                <Text style={s.lead}>
                  {st.next ? `You’re fasting. Food at ${fmtTime(st.next.time)}.` : `Kitchen’s closed. Food at ${fmtTime(SCHEDULE[0].time)}.`} These cost zero calories:
                </Text>
                {FASTING_FIXES.map((t) => (
                  <View key={t} style={[CARD, s.fix]}>
                    <Text style={s.fixText}>{t}</Text>
                  </View>
                ))}
                <View style={s.warn}>
                  <Ionicons name="alert-circle" size={ICON.md} color={C.carbs} />
                  <Text style={s.warnText}>Dizzy, shaky or can’t focus? Eat something with protein. The window is a tool, not a punishment.</Text>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 14, marginTop: 12, gap: 6 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: C.accentSoft, marginBottom: 6 },
  statusOpen: { backgroundColor: C.accent },
  statusText: { fontSize: 14, fontFamily: F.heavy, color: C.accent },
  slot: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: R.s },
  slotNext: { backgroundColor: C.surfaceMuted, borderWidth: 1, borderColor: C.accent },
  time: { width: 66, fontSize: 13, fontFamily: F.heavy, color: C.text },
  emoji: { fontSize: 22 },
  slotTitle: { fontSize: 15, fontFamily: F.heavy, color: C.text },
  target: { fontSize: 13, fontFamily: F.bold, color: C.accent },
  idea: { fontSize: 13, fontFamily: F.semibold, color: C.muted, lineHeight: 18 },
  dim: { opacity: 0.55 },
  hungryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 25, backgroundColor: C.accent, marginTop: 6 },
  hungryText: { fontFamily: F.display, fontSize: 18, letterSpacing: 1, color: C.onAccent },

  sheet: { flex: 1, backgroundColor: C.canvas },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 4, paddingTop: 8, borderBottomWidth: 1, borderBottomColor: C.border },
  title: { fontSize: 26, fontFamily: F.display, color: C.text, letterSpacing: 1, textTransform: 'uppercase' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  lead: { fontSize: 15, fontFamily: F.bold, color: C.text, lineHeight: 22, marginBottom: 4 },
  snack: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, minHeight: 56 },
  snackEmoji: { fontSize: 28 },
  kcal: { fontSize: 20, fontFamily: F.display, color: C.text },
  fix: { padding: 14 },
  fixText: { fontSize: 15, fontFamily: F.semibold, color: C.text, lineHeight: 22 },
  warn: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: R.m, backgroundColor: C.carbsSoft, marginTop: 6 },
  warnText: { flex: 1, fontSize: 14, fontFamily: F.bold, color: C.text, lineHeight: 20 },
});

// Review a photo result, edit a logged meal, or build one from ingredients.
// Pattern from OpenNutriTracker: quick serving chips + a recipe builder ("makes N servings").
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { C, CARD, F, ICON, R } from './theme';
import { SERVING_CHIPS, fetchIngredients, mealTotals, stepMakes, stepServing } from './meal';

const TITLES = { photo: 'Review meal', build: 'Build a meal', edit: 'Edit meal' };
const fmt = (x) => `${x}×`;

export default function MealSheet({ draft, saved, onClose, onLog, onDeleteSaved }) {
  // App remounts this sheet on every open (key), so state starts from the draft.
  const [name, setName] = useState(draft?.name || '');
  const [ingredients, setIngredients] = useState(draft?.ingredients || []);
  const [makes, setMakes] = useState(draft?.makes || 1);
  const [ate, setAte] = useState(draft?.servings || 1);
  const [text, setText] = useState('');
  const [adding, setAdding] = useState(false);
  const [saveIt, setSaveIt] = useState(false);

  const totals = mealTotals(ingredients, makes, ate);
  const tick = () => Haptics.selectionAsync().catch(() => {});

  const add = async (query, replaceAt) => {
    if (!query.trim() || adding) return;
    setAdding(true);
    try {
      const found = await fetchIngredients(query.trim());
      if (!found.length) return Alert.alert('No food found', 'Try something like “2 eggs” or “6 oz chicken”.');
      setIngredients((list) =>
        replaceAt == null ? [...list, ...found] : [...list.slice(0, replaceAt), ...found, ...list.slice(replaceAt + 1)]
      );
      if (replaceAt == null) setText('');
      tick();
    } catch (e) {
      Alert.alert('Could not look that up', e.message);
    } finally {
      setAdding(false);
    }
  };

  const changeAmount = (i, idx) =>
    Alert.prompt(`How much ${i.name}?`, 'Like “8 oz”, “2 cups” or “3 slices”.', (amt) => amt?.trim() && add(`${amt.trim()} ${i.name}`, idx), 'plain-text', i.amount);

  const loadSaved = (m) => {
    tick();
    setName(m.name);
    setIngredients(m.ingredients);
    setMakes(m.makes || 1);
    setAte(1);
  };

  const log = () => {
    if (!ingredients.length) return;
    onLog({ ...draft, name: name.trim() || 'Meal', ingredients, makes, servings: ate, ...totals }, saveIt);
  };

  return (
    <Modal visible={!!draft} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={s.sheet}>
        <View style={s.header}>
          <Pressable onPress={onClose} style={s.headerBtn} accessibilityRole="button">
            <Text style={s.cancel}>Cancel</Text>
          </Pressable>
          <Text style={s.title} accessibilityRole="header">{TITLES[draft?.mode] || 'Meal'}</Text>
          <View style={s.headerBtn} />
        </View>

        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {draft?.mode === 'build' && saved.length > 0 && (
            <>
              <Text style={s.label}>My meals</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {saved.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={() => loadSaved(m)}
                    onLongPress={() => onDeleteSaved(m)}
                    style={({ pressed }) => [s.savedChip, pressed && s.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Use saved meal ${m.name}`}
                    accessibilityHint="Long press to delete"
                  >
                    <Ionicons name="bookmark" size={ICON.sm} color={C.accent} />
                    <Text style={s.savedText} numberOfLines={1}>{m.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}

          <View style={s.nameRow}>
            <View style={[s.photo, s.center]}>
              <Ionicons name="restaurant" size={ICON.lg} color={C.accent} />
              {draft?.uri && <Image source={{ uri: draft.uri }} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors />}
            </View>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Meal name"
              placeholderTextColor={C.muted}
              style={s.nameInput}
              maxLength={60}
              accessibilityLabel="Meal name"
            />
          </View>

          <View style={[CARD, s.totals]} accessible accessibilityLabel={`${totals.calories} calories, ${totals.protein_g} grams protein, ${totals.carbs_g} carbs, ${totals.fat_g} fat`}>
            <View style={{ alignItems: 'center' }}>
              <Text style={s.kcal}>{totals.calories}</Text>
              <Text style={s.small}>kcal</Text>
            </View>
            <View style={s.macros}>
              <Macro color={C.protein} label="Protein" value={totals.protein_g} />
              <Macro color={C.carbs} label="Carbs" value={totals.carbs_g} />
              <Macro color={C.fat} label="Fat" value={totals.fat_g} />
            </View>
          </View>

          <Text style={s.label}>How much did you eat?</Text>
          <View style={s.row}>
            {SERVING_CHIPS.map((x) => (
              <Pressable
                key={x}
                onPress={() => { tick(); setAte(x); }}
                style={({ pressed }) => [s.chip, ate === x && s.chipOn, pressed && s.pressed]}
                accessibilityRole="button"
                accessibilityState={{ selected: ate === x }}
                accessibilityLabel={`${x} servings`}
              >
                <Text style={[s.chipText, ate === x && s.chipTextOn]}>{fmt(x)}</Text>
              </Pressable>
            ))}
          </View>
          <Stepper label="Servings eaten" value={fmt(ate)} onMinus={() => { tick(); setAte((x) => stepServing(x, -0.25)); }} onPlus={() => { tick(); setAte((x) => stepServing(x, 0.25)); }} />

          <Text style={s.label}>Recipe makes</Text>
          <Stepper
            label="Servings the recipe makes"
            value={`${makes} serving${makes > 1 ? 's' : ''}`}
            onMinus={() => { tick(); setMakes((x) => stepMakes(x, -1)); }}
            onPlus={() => { tick(); setMakes((x) => stepMakes(x, 1)); }}
          />
          <Text style={s.hint}>Meal prepped a batch? Add everything you cooked, then set how many servings it makes.</Text>

          <Text style={s.label}>Ingredients</Text>
          {ingredients.length === 0 && <Text style={s.hint}>Type what’s in it below, like “6 oz chicken, 1 cup rice, 1 tbsp olive oil”.</Text>}
          {ingredients.map((i, idx) => (
            <View key={`${idx}-${i.name}`} style={[CARD, s.ing]}>
              <Pressable
                style={({ pressed }) => [{ flex: 1, minHeight: 44, justifyContent: 'center' }, pressed && s.pressed]}
                onPress={() => changeAmount(i, idx)}
                disabled={adding}
                accessibilityRole="button"
                accessibilityLabel={`${i.name}, ${i.amount}, ${i.calories} calories`}
                accessibilityHint="Change the amount"
              >
                <Text style={s.ingName} numberOfLines={1}>{i.name}</Text>
                <Text style={s.small}>
                  <Text style={{ color: C.accent }}>{i.amount || 'amount?'} ✎</Text> · {i.calories} kcal · P {i.protein_g}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => { tick(); setIngredients((list) => list.filter((_, j) => j !== idx)); }}
                disabled={adding} // a pending amount change replaces by position
                style={[s.iconBtn, adding && { opacity: 0.4 }]}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${i.name}`}
              >
                <Ionicons name="close" size={ICON.md} color={C.muted} />
              </Pressable>
            </View>
          ))}

          <View style={s.addRow}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Add: 2 eggs, 1 slice toast…"
              placeholderTextColor={C.muted}
              style={s.addInput}
              returnKeyType="done"
              onSubmitEditing={() => add(text)}
              maxLength={500}
              accessibilityLabel="Add ingredients"
            />
            <Pressable
              onPress={() => add(text)}
              disabled={adding || !text.trim()}
              style={({ pressed }) => [s.addBtn, (adding || !text.trim()) && { opacity: 0.5 }, pressed && s.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Add ingredient"
            >
              {adding ? <ActivityIndicator color={C.onAccent} /> : <Ionicons name="add" size={ICON.lg} color={C.onAccent} />}
            </Pressable>
          </View>
        </ScrollView>

        <View style={s.footer}>
          <View style={s.saveRow}>
            <Text style={s.saveText}>Save to My meals</Text>
            <Switch value={saveIt} onValueChange={setSaveIt} trackColor={{ true: C.accent, false: C.surfaceMuted }} accessibilityLabel="Save to My meals" />
          </View>
          <Pressable
            onPress={log}
            disabled={!ingredients.length}
            style={({ pressed }) => [s.logBtn, !ingredients.length && { opacity: 0.5 }, pressed && s.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="lock-closed" size={ICON.md} color={C.onAccent} />
            <Text style={s.logText}>{draft?.mode === 'edit' ? 'SAVE CHANGES' : `LOG IT · ${totals.calories} KCAL`}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Macro({ color, label, value }) {
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <Text style={[s.macroVal, { color }]}>{value}g</Text>
      <Text style={s.small}>{label}</Text>
    </View>
  );
}

function Stepper({ label, value, onMinus, onPlus }) {
  return (
    <View style={[CARD, s.stepper]}>
      <Pressable onPress={onMinus} style={s.stepBtn} accessibilityRole="button" accessibilityLabel={`Less, ${label}`}>
        <Ionicons name="remove" size={ICON.md} color={C.text} />
      </Pressable>
      <Text style={s.stepVal} accessibilityLiveRegion="polite">{value}</Text>
      <Pressable onPress={onPlus} style={s.stepBtn} accessibilityRole="button" accessibilityLabel={`More, ${label}`}>
        <Ionicons name="add" size={ICON.md} color={C.text} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: C.canvas },
  pressed: { opacity: 0.7 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingTop: 8, borderBottomWidth: 1, borderBottomColor: C.border },
  headerBtn: { minWidth: 80, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  cancel: { fontSize: 16, fontFamily: F.bold, color: C.accent },
  title: { fontSize: 22, fontFamily: F.display, color: C.text, letterSpacing: 1, textTransform: 'uppercase' },
  body: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 13, fontFamily: F.bold, color: C.muted, textTransform: 'uppercase', letterSpacing: 1, marginTop: 20, marginBottom: 8 },
  hint: { fontSize: 13, fontFamily: F.semibold, color: C.muted, marginTop: 6, lineHeight: 19 },
  small: { fontSize: 13, fontFamily: F.semibold, color: C.muted },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },

  savedChip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: C.accentSoft, borderWidth: 1, borderColor: C.accent, maxWidth: 200 },
  savedText: { fontSize: 15, fontFamily: F.bold, color: C.text },

  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  photo: { width: 64, height: 64, borderRadius: R.s, overflow: 'hidden', backgroundColor: C.surface },
  nameInput: { flex: 1, minHeight: 48, fontSize: 20, fontFamily: F.heavy, color: C.text, borderBottomWidth: 1, borderBottomColor: C.border },

  totals: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, marginTop: 16 },
  kcal: { fontSize: 44, fontFamily: F.display, color: C.accent, lineHeight: 52 },
  macros: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  macroVal: { fontSize: 18, fontFamily: F.heavy },

  chip: { flex: 1, minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { fontSize: 16, fontFamily: F.heavy, color: C.text },
  chipTextOn: { color: C.onAccent },

  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 4, borderRadius: R.m },
  stepBtn: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: R.s, backgroundColor: C.surfaceMuted },
  stepVal: { fontSize: 17, fontFamily: F.heavy, color: C.text },

  ing: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: 4, paddingVertical: 4, marginBottom: 8, borderRadius: R.m },
  ingName: { fontSize: 16, fontFamily: F.heavy, color: C.text, textTransform: 'capitalize' },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  addRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  addInput: { flex: 1, minHeight: 48, paddingHorizontal: 14, borderRadius: R.m, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, color: C.text, fontSize: 16, fontFamily: F.semibold },
  addBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },

  footer: { padding: 16, paddingBottom: 28, gap: 12, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surface },
  saveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  saveText: { fontSize: 15, fontFamily: F.bold, color: C.text },
  logBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, borderRadius: 27, backgroundColor: C.accent },
  logText: { fontFamily: F.display, fontSize: 18, letterSpacing: 1, color: C.onAccent },
});

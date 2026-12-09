// Last 30 days of weigh-ins (dots) with the 7-day average (line) and a dashed goal line.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Stop, Text as SvgText } from 'react-native-svg';
import { C, CARD, F } from './theme';
import { PROFILE, weeklyChange, weightTrend } from './goals';

const DAYS = 30;
const H = 170;
const PAD = { l: 8, r: 44, t: 12, b: 12 }; // right side holds the goal label

export default function WeightChart({ weights }) {
  const [w, setW] = useState(0);
  const pts = weightTrend(weights, new Date(), DAYS);
  const change = weeklyChange(pts);
  const last = pts[pts.length - 1];

  const lbs = pts.map((p) => p.lb);
  const lo = Math.min(PROFILE.goalLb, ...lbs) - 1;
  const hi = Math.max(PROFILE.goalLb, ...lbs) + 1;
  const x = (day) => PAD.l + (day / (DAYS - 1)) * (w - PAD.l - PAD.r);
  const y = (lb) => PAD.t + ((hi - lb) / (hi - lo)) * (H - PAD.t - PAD.b);

  const summary = !last
    ? 'No weigh-ins in the last 30 days.'
    : `7-day average ${last.avg} pounds${change == null ? '' : `, ${change <= 0 ? 'down' : 'up'} ${Math.abs(change)} this week`}.`;

  return (
    <View style={[CARD, s.card]}>
      <View style={s.head}>
        <View>
          <Text style={s.overline}>7-day average</Text>
          <Text style={s.big}>{last ? `${last.avg} lb` : '—'}</Text>
        </View>
        {change != null && (
          <View style={[s.pill, { backgroundColor: change <= 0 ? C.accentSoft : C.carbsSoft }]}>
            <Text style={[s.pillText, { color: change <= 0 ? C.accent : C.carbs }]}>
              {change <= 0 ? '▼' : '▲'} {Math.abs(change)} lb this week
            </Text>
          </View>
        )}
      </View>

      {pts.length < 2 ? (
        <Text style={s.empty}>Log your weight 2+ mornings to see your trend. Daily numbers bounce 2–4 lb from water; the line smooths that out.</Text>
      ) : (
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }} accessible accessibilityLabel={`Weight chart. ${summary}`}>
          {w > 0 && (
            <Svg width={w} height={H}>
              <Defs>
                <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={C.accent} stopOpacity={0.55} />
                  <Stop offset="1" stopColor={C.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Polygon
                points={`${x(pts[0].day)},${H - PAD.b} ${pts.map((p) => `${x(p.day)},${y(p.avg)}`).join(' ')} ${x(last.day)},${H - PAD.b}`}
                fill="url(#area)"
              />
              <Line x1={PAD.l} x2={w - PAD.r} y1={y(PROFILE.goalLb)} y2={y(PROFILE.goalLb)} stroke={C.accent} strokeWidth={1.5} strokeDasharray="6 6" opacity={0.7} />
              <SvgText x={w - PAD.r + 6} y={y(PROFILE.goalLb) + 4} fill={C.accent} fontSize={12} fontWeight="bold">{PROFILE.goalLb}</SvgText>
              <SvgText x={w - PAD.r + 6} y={y(last.avg) + 4} fill={C.text} fontSize={12} fontWeight="bold">{last.avg}</SvgText>
              {pts.map((p) => <Circle key={p.day} cx={x(p.day)} cy={y(p.lb)} r={3.5} fill={C.muted} />)}
              <Polyline points={pts.map((p) => `${x(p.day)},${y(p.avg)}`).join(' ')} fill="none" stroke={C.accent} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
            </Svg>
          )}
        </View>
      )}

      <View style={s.legend}>
        <View style={[s.dot, { backgroundColor: C.muted }]} />
        <Text style={s.small}>Daily weigh-in</Text>
        <View style={[s.bar, { backgroundColor: C.accent }]} />
        <Text style={s.small}>7-day average</Text>
        <Text style={[s.small, { marginLeft: 'auto' }]}>Last 30 days</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { padding: 18, marginTop: 12, gap: 12 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  overline: { fontSize: 13, fontFamily: F.bold, color: C.muted, textTransform: 'uppercase', letterSpacing: 1 },
  big: { fontSize: 32, fontFamily: F.display, color: C.text, letterSpacing: 0.5 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  pillText: { fontSize: 14, fontFamily: F.heavy },
  empty: { fontSize: 14, fontFamily: F.semibold, color: C.muted, lineHeight: 21 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bar: { width: 16, height: 3, borderRadius: 2, marginLeft: 10 },
  small: { fontSize: 12, fontFamily: F.semibold, color: C.muted },
});

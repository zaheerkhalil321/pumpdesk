import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AppText, Card } from '@/components/ui';
import { formatHoursMinutes } from '@/lib/dates';
import { useTheme } from '@/theme';
import { fontFamilies } from '@/theme/typography';

export interface WeekChartProps {
  /** Worked ms for Monday..Sunday. */
  days: number[];
  totalMs: number;
  /** 0 = Monday … 6 = Sunday, or null when this week is not the current one. */
  todayIndex: number | null;
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const HOUR_MS = 60 * 60 * 1000;
const PLOT_HEIGHT = 132;
const TOP_PAD = 22;
const Y_AXIS_WIDTH = 30;

/** Picks a clean Y-axis ceiling in whole hours (8h, 10h, 12h, 16h, 20h, 24h). */
function niceCeilingHours(maxHours: number): number {
  const steps = [8, 10, 12, 16, 20, 24];
  for (const step of steps) {
    if (maxHours <= step) return step;
  }
  return Math.ceil(maxHours / 4) * 4;
}

/** Compact label above a bar: "24h", "8.5h", "45m". */
function shortBarLabel(ms: number): string {
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes <= 0) return '';
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = totalMinutes / 60;
  return hours >= 10 || Number.isInteger(hours) ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}

export const WeekChart: React.FC<WeekChartProps> = ({ days, totalMs, todayIndex }) => {
  const { colors, radius } = useTheme();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [plotWidth, setPlotWidth] = useState(0);

  const workedDays = days.filter((ms) => ms > 0);
  const avgMs = workedDays.length > 0 ? Math.round(totalMs / workedDays.length) : 0;
  const maxDayHours = Math.max(0, ...days.map((ms) => ms / HOUR_MS));
  const ceilingHours = niceCeilingHours(maxDayHours);
  const ceilingMs = ceilingHours * HOUR_MS;
  const midHours = Math.round(ceilingHours / 2);

  const activeIndex = selectedIndex ?? todayIndex;
  const inspectedMs = selectedIndex !== null ? (days[selectedIndex] ?? 0) : totalMs;
  const inspectedCaption =
    selectedIndex !== null
      ? `${DAY_SHORT[selectedIndex]} · Tap again for week total`
      : 'Recorded this week';

  const onPlotLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - plotWidth) > 1) setPlotWidth(w);
  };

  const handleSelectDay = (index: number) => {
    Haptics.selectionAsync().catch(() => {});
    setSelectedIndex((prev) => (prev === index ? null : index));
  };

  const barsAreaWidth = Math.max(0, plotWidth - Y_AXIS_WIDTH);
  const colWidth = barsAreaWidth / 7;
  const barWidth = Math.min(26, Math.max(14, colWidth * 0.54));
  const svgHeight = PLOT_HEIGHT + TOP_PAD;
  const avgY =
    workedDays.length >= 2 && avgMs > 0
      ? TOP_PAD + PLOT_HEIGHT - (Math.min(avgMs, ceilingMs) / ceilingMs) * PLOT_HEIGHT
      : null;

  return (
    <Card tone="default" style={{ ...styles.card, borderRadius: radius.xl }}>
      {/* Header KPI + Daily Average Pill */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <AppText style={[styles.total, { color: colors.heading }]}>
            {formatHoursMinutes(inspectedMs)}
          </AppText>
          <AppText style={[styles.caption, { color: colors.mutedForeground }]}>
            {inspectedCaption}
          </AppText>
        </View>

        {workedDays.length > 0 ? (
          <View
            style={[
              styles.avgPill,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primarySoftBorder,
                borderRadius: radius.full,
              },
            ]}
          >
            <AppText style={[styles.avgLabel, { color: colors.primary }]}>
              Avg {shortBarLabel(avgMs)}/d
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Chart Plot Area (SVG Gridlines + Gradient Bars) */}
      <View
        style={styles.plotWrap}
        onLayout={onPlotLayout}
        accessibilityLabel={days
          .map((ms, i) => `${DAY_SHORT[i]} ${formatHoursMinutes(ms)}`)
          .join(', ')}
      >
        {plotWidth > 0 ? (
          <View style={{ height: svgHeight, width: plotWidth }}>
            <Svg width={plotWidth} height={svgHeight}>
              <Defs>
                <LinearGradient id="barActive" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={colors.primary} stopOpacity="1" />
                  <Stop offset="100%" stopColor={colors.primary} stopOpacity="0.45" />
                </LinearGradient>
                <LinearGradient id="barWorked" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={colors.primary} stopOpacity="0.48" />
                  <Stop offset="100%" stopColor={colors.primary} stopOpacity="0.16" />
                </LinearGradient>
              </Defs>

              {/* Horizontal dashed gridlines: top, mid, baseline */}
              {[TOP_PAD, TOP_PAD + PLOT_HEIGHT / 2, TOP_PAD + PLOT_HEIGHT - 0.5].map((y, idx) => (
                <Line
                  key={idx}
                  x1={0}
                  y1={y}
                  x2={barsAreaWidth}
                  y2={y}
                  stroke={colors.border}
                  strokeWidth={1}
                  strokeDasharray={idx === 2 ? undefined : '3,4'}
                  strokeOpacity={idx === 2 ? 0.9 : 0.7}
                />
              ))}

              {/* Subtle daily average reference line */}
              {avgY !== null ? (
                <Line
                  x1={0}
                  y1={avgY}
                  x2={barsAreaWidth}
                  y2={avgY}
                  stroke={colors.primary}
                  strokeWidth={1.25}
                  strokeDasharray="4,4"
                  strokeOpacity={0.45}
                />
              ) : null}

              {/* Subtle empty tracks + sculpted gradient bars */}
              {days.map((ms, i) => {
                const isActive = i === activeIndex;
                const x = i * colWidth + (colWidth - barWidth) / 2;
                const barH = ms > 0 ? Math.max(8, (Math.min(ms, ceilingMs) / ceilingMs) * PLOT_HEIGHT) : 0;
                const barY = TOP_PAD + PLOT_HEIGHT - barH;
                const r = Math.min(8, barWidth / 2);

                return (
                  <React.Fragment key={i}>
                    {/* Faint pill track so empty days still anchor the grid */}
                    <Rect
                      x={x}
                      y={TOP_PAD}
                      width={barWidth}
                      height={PLOT_HEIGHT}
                      rx={r}
                      ry={r}
                      fill={colors.surfaceMuted}
                      fillOpacity={0.45}
                    />
                    {barH > 0 ? (
                      <Rect
                        x={x}
                        y={barY}
                        width={barWidth}
                        height={barH}
                        rx={r}
                        ry={r}
                        fill={isActive ? 'url(#barActive)' : 'url(#barWorked)'}
                      />
                    ) : null}
                  </React.Fragment>
                );
              })}
            </Svg>

            {/* Right-aligned Y-axis labels */}
            <View pointerEvents="none" style={[styles.yAxis, { width: Y_AXIS_WIDTH, height: svgHeight }]}>
              <AppText style={[styles.yTick, { top: TOP_PAD - 7, color: colors.mutedForeground }]}>
                {ceilingHours}h
              </AppText>
              <AppText
                style={[styles.yTick, { top: TOP_PAD + PLOT_HEIGHT / 2 - 7, color: colors.mutedForeground }]}
              >
                {midHours}h
              </AppText>
              <AppText
                style={[styles.yTick, { top: TOP_PAD + PLOT_HEIGHT - 12, color: colors.mutedForeground }]}
              >
                0h
              </AppText>
            </View>

            {/* Interactive touch columns + crisp value labels above worked bars */}
            <View style={[styles.touchLayer, { width: barsAreaWidth, height: svgHeight }]}>
              {days.map((ms, i) => {
                const isActive = i === activeIndex;
                const barH = ms > 0 ? Math.max(8, (Math.min(ms, ceilingMs) / ceilingMs) * PLOT_HEIGHT) : 0;
                const labelTop = Math.max(0, TOP_PAD + PLOT_HEIGHT - barH - 18);
                const label = shortBarLabel(ms);

                return (
                  <Pressable
                    key={i}
                    onPress={() => handleSelectDay(i)}
                    style={styles.touchCol}
                    accessibilityRole="button"
                    accessibilityLabel={`${DAY_SHORT[i]}, ${formatHoursMinutes(ms)}`}
                    accessibilityState={{ selected: selectedIndex === i }}
                  >
                    {label ? (
                      <AppText
                        style={[
                          styles.barValue,
                          {
                            top: labelTop,
                            color: isActive ? colors.primary : colors.mutedForeground,
                          },
                        ]}
                      >
                        {label}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={{ height: svgHeight }} />
        )}

        {/* Day Letters Row */}
        <View style={[styles.dayRow, { paddingRight: Y_AXIS_WIDTH }]}>
          {DAY_LETTERS.map((letter, i) => {
            const isActive = i === activeIndex;
            const isToday = i === todayIndex;
            return (
              <Pressable
                key={i}
                onPress={() => handleSelectDay(i)}
                style={styles.dayCell}
                accessibilityRole="button"
                accessibilityLabel={`${DAY_SHORT[i]}, ${formatHoursMinutes(days[i] ?? 0)}`}
              >
                <View
                  style={[
                    styles.dayBadge,
                    isActive
                      ? { backgroundColor: colors.primarySoft, borderRadius: radius.full }
                      : null,
                  ]}
                >
                  <AppText
                    style={[
                      styles.letter,
                      { color: isActive ? colors.primary : colors.mutedForeground },
                    ]}
                  >
                    {letter}
                  </AppText>
                </View>
                {isToday ? (
                  <View style={[styles.todayDot, { backgroundColor: colors.primary }]} />
                ) : (
                  <View style={styles.todayDotSpacer} />
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flex: 1,
  },
  total: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    marginTop: 2,
  },
  avgPill: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 4,
  },
  avgLabel: {
    fontFamily: fontFamilies.bold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  plotWrap: {
    marginTop: 14,
  },
  yAxis: {
    position: 'absolute',
    right: 0,
    top: 0,
    alignItems: 'flex-end',
  },
  yTick: {
    position: 'absolute',
    right: 0,
    fontFamily: fontFamilies.medium,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  touchLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    flexDirection: 'row',
  },
  touchCol: {
    flex: 1,
    alignItems: 'center',
  },
  barValue: {
    position: 'absolute',
    fontFamily: fontFamilies.bold,
    fontSize: 10.5,
    fontVariant: ['tabular-nums'],
  },
  dayRow: {
    flexDirection: 'row',
    marginTop: 8,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  dayBadge: {
    width: 26,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontFamily: fontFamilies.bold,
    fontSize: 12,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  todayDotSpacer: {
    width: 4,
    height: 4,
  },
});

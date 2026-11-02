import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";

import { formatUsd } from "@/money";
import { hig, type } from "@/theme";

export type Point = { label: string; value: number };

type Props = {
  title: string;
  data: Point[];
  hidden?: boolean;
};

export function LineChart({ title, data, hidden = false }: Props) {
  const live = data;
  const peak = Math.max(...live.map((row) => row.value), 1);
  const w = 280;
  const h = 88;
  const pad = 8;
  const points = live.map((row, index) => {
    const x = live.length === 1 ? w / 2 : pad + (index / Math.max(live.length - 1, 1)) * (w - pad * 2);
    const y = h - pad - (row.value / peak) * (h - pad * 2);
    return `${x},${y}`;
  });
  const last = live[live.length - 1];
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      {live.length === 0 ? (
        <Text style={styles.hint}>Sin movimiento</Text>
      ) : (
        <>
          <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
            <Polyline
              points={points.join(" ")}
              fill="none"
              stroke={hig.navy}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {live.map((row, index) => {
              const [x, y] = points[index]?.split(",") ?? ["0", "0"];
              return <Circle key={row.label + index} cx={x} cy={y} r="3.5" fill={hig.yellow} stroke={hig.navy} />;
            })}
          </Svg>
          <View style={styles.axis}>
            <Text style={styles.tick}>{live[0]?.label}</Text>
            <Text style={styles.tick}>{last?.label}</Text>
          </View>
          {last ? (
            <Text style={styles.hint}>{hidden ? "••••" : `Último · ${formatUsd(last.value)}`}</Text>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: hig.cell,
    borderRadius: 14,
    padding: 12,
    marginTop: 8,
  },
  title: { ...type.headline, marginBottom: 8 },
  hint: { ...type.footnote, marginTop: 4 },
  axis: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  tick: { ...type.caption, color: hig.navy },
});

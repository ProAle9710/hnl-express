import { StyleSheet, Text, View } from "react-native";

import { formatUsd } from "@/money";
import { hig, type } from "@/theme";

export type Point = { label: string; value: number };

type Props = {
  title: string;
  data: Point[];
  hidden?: boolean;
};

export function SparkRank({ title, data, hidden = false }: Props) {
  const live = data.filter((row) => row.value > 0).slice(-8);
  const peak = Math.max(...live.map((row) => row.value), 1);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      {live.length === 0 ? (
        <Text style={styles.hint}>Sin movimiento</Text>
      ) : (
        live.map((row) => (
          <View key={row.label} style={styles.row}>
            <Text style={styles.tick}>{row.label}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(8, (row.value / peak) * 100)}%` }]} />
            </View>
            <Text style={styles.val}>{hidden ? "••••" : formatUsd(row.value)}</Text>
          </View>
        ))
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
    gap: 8,
  },
  title: type.headline,
  hint: type.footnote,
  row: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 22 },
  tick: { ...type.caption, width: 44, color: hig.navy },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: hig.fill,
    overflow: "hidden",
  },
  fill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: hig.blue,
  },
  val: { ...type.caption, width: 72, textAlign: "right", color: hig.navy },
});

import { useEffect } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { hig, type } from "@/theme";

const PALETTE = [hig.yellow, hig.blue, hig.red, hig.navy] as const;

export type Slice = { label: string; value: number };

type Props = {
  title: string;
  data: Slice[];
};

export function DonutChart({ title, data }: Props) {
  const live = data.filter((row) => row.value > 0);
  const total = live.reduce((sum, row) => sum + row.value, 0);
  let cursor = 0;
  const stops = live
    .map((row, index) => {
      const start = cursor;
      cursor += (row.value / Math.max(total, 1)) * 360;
      return `${PALETTE[index % PALETTE.length]} ${start}deg ${cursor}deg`;
    })
    .join(",");

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const style = document.getElementById("hnl-donut") ?? document.createElement("style");
    style.id = "hnl-donut";
    style.textContent = `
      .hnl-donut-ring {
        width: 96px;
        height: 96px;
        border-radius: 48px;
        flex-shrink: 0;
      }
    `;
    if (!style.parentElement) document.head.appendChild(style);
  }, []);

  return (
    <View style={styles.box}>
      <Text style={styles.title}>{title}</Text>
      {total === 0 ? (
        <Text style={styles.hint}>Sin movimiento</Text>
      ) : (
        <View style={styles.row}>
          {Platform.OS === "web" ? (
            <View
              ref={(node) => {
                if (!node) return;
                const el = node as unknown as HTMLElement;
                el.classList.add("hnl-donut-ring");
                el.style.background = `conic-gradient(${stops})`;
              }}
              style={styles.ring}
            >
              <View style={styles.hole}>
                <Text style={styles.total}>{total}</Text>
              </View>
            </View>
          ) : (
            <View style={[styles.ring, { backgroundColor: hig.fill }]}>
              <View style={styles.hole}>
                <Text style={styles.total}>{total}</Text>
              </View>
            </View>
          )}
          <View style={styles.legend}>
            {live.map((row, index) => (
              <View key={row.label} style={styles.item}>
                <View style={[styles.dot, { backgroundColor: PALETTE[index % PALETTE.length] }]} />
                <Text style={styles.label}>
                  {row.label} · {row.value}
                </Text>
              </View>
            ))}
          </View>
        </View>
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
  hint: type.footnote,
  row: { flexDirection: "row", alignItems: "center", gap: 16 },
  ring: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  hole: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  total: type.headline,
  legend: { flex: 1, gap: 8 },
  item: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  label: { ...type.footnote, color: hig.navy, flex: 1 },
});

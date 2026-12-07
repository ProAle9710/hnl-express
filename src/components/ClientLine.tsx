import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { hig, type } from "@/theme";

type Props = {
  name: string;
  phone?: string;
  vip?: boolean;
  selected?: boolean;
};

function Badge({ vip }: { vip?: boolean }) {
  return (
    <View style={styles.badge}>
      {vip ? <Ionicons name="star" size={16} color={hig.yellow} /> : null}
    </View>
  );
}

export function ClientLine({ name, phone, vip, selected }: Props) {
  const [box, setBox] = useState(0);
  const [need, setNeed] = useState(0);
  const title = phone || name || "Cliente";
  const extra = phone && name ? name : "";
  const showExtra = Boolean(extra) && (box === 0 || need <= box);
  const label = `${title}${showExtra ? ` · ${extra}` : ""}`;
  return (
    <View style={styles.row} onLayout={(event) => setBox(event.nativeEvent.layout.width)}>
      <View
        pointerEvents="none"
        style={styles.probe}
        onLayout={(event) => setNeed(event.nativeEvent.layout.width)}
      >
        <Badge vip />
        <Text style={styles.name}>
          {title}
          {extra ? ` · ${extra}` : ""}
        </Text>
      </View>
      <Badge vip={vip} />
      <Text numberOfLines={1} style={[styles.name, selected ? styles.selected : null]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    overflow: "hidden",
  },
  badge: {
    width: 16,
    height: 16,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  probe: {
    position: "absolute",
    opacity: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  name: { ...type.body, flexShrink: 1 },
  selected: { color: hig.blue, fontWeight: "600" },
});

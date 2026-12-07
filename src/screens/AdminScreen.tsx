import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import { Screen } from "@/components/Screen";
import type { AdminStackParamList } from "@/navigation/types";
import { hig, type } from "@/theme";

type Props = NativeStackScreenProps<AdminStackParamList, "Menu">;
type Tone = { bg: string; fg: string; muted: string };

const TONES: Tone[] = [
  { bg: hig.yellow, fg: hig.navy, muted: "rgba(27, 39, 68, 0.72)" },
  { bg: hig.navy, fg: "#FFFFFF", muted: "rgba(255, 255, 255, 0.72)" },
  { bg: hig.blue, fg: "#FFFFFF", muted: "rgba(255, 255, 255, 0.72)" },
  { bg: hig.red, fg: "#FFFFFF", muted: "rgba(255, 255, 255, 0.72)" },
];

const ITEMS: { key: keyof AdminStackParamList; title: string; meta: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "Usuarios", title: "Usuarios", meta: "Alta, activar y desactivar", icon: "people-outline" },
  { key: "Roles", title: "Roles", meta: "Permisos y plantillas", icon: "shield-checkmark-outline" },
  { key: "Monedas", title: "Monedas", meta: "Crear, editar y borrar", icon: "cash-outline" },
  { key: "Pagos", title: "Tipos de pago", meta: "Los que usa Ganancias", icon: "card-outline" },
];

function shuffle<T>(list: T[]): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const left = next[i];
    const right = next[j];
    if (left == null || right == null) continue;
    next[i] = right;
    next[j] = left;
  }
  return next;
}

export function AdminScreen({ navigation }: Props) {
  const { staff } = useSession();
  const { width } = useWindowDimensions();
  const cols = width >= 768 ? 3 : 2;
  const gap = 12;
  const [box, setBox] = useState(0);
  const tileW = box > 0 ? (box - gap * (cols - 1)) / cols : undefined;
  const tones = useMemo(() => shuffle(TONES), []);

  return (
    <Screen title="Administración" subtitle="Opciones">
      <ScrollView contentContainerStyle={styles.page}>
        <View style={[styles.grid, { gap }]} onLayout={(event) => setBox(event.nativeEvent.layout.width)}>
          {ITEMS.filter((item) => {
            if (item.key === "Usuarios") return staff?.perms.staff !== "off";
            if (item.key === "Roles") return staff?.perms.roles !== "off";
            if (item.key === "Monedas" || item.key === "Pagos") return staff?.perms.roles !== "off" || staff?.perms.staff !== "off";
            return true;
          }).map((item, index) => {
            const tone = tones[index % tones.length] ?? TONES[0];
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                onPress={() => navigation.navigate(item.key)}
                style={({ pressed }) => [
                  styles.tile,
                  { width: tileW, maxWidth: tileW, backgroundColor: tone.bg },
                  pressed ? styles.pressed : null,
                ]}
              >
                <Ionicons name={item.icon} size={32} color={tone.fg} />
                <Text style={[styles.title, { color: tone.fg }]}>{item.title}</Text>
                <Text style={[styles.meta, { color: tone.muted }]}>{item.meta}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 32 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  tile: {
    minHeight: 120,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    justifyContent: "center",
  },
  pressed: { opacity: 0.72 },
  title: type.title2,
  meta: type.footnote,
});

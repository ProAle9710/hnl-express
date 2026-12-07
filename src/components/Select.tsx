import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";

import { Sheet } from "@/components/Sheet";
import { WritingFrame } from "@/components/WritingFrame";
import { hig, listRow, type } from "@/theme";

type Option = { id: string; label: string; detail?: string; flag?: string };

type Props = {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (id: string) => void;
  inline?: boolean;
};

export function Select({ label, value, options, onChange, inline = false }: Props) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.id === value);
  const current = selected?.label ?? "Elegir";
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={inline ? styles.inline : styles.wrap}>
        <WritingFrame active={open}>
          <View style={styles.valueRow}>
            {selected?.flag ? <Image source={{ uri: selected.flag }} style={styles.flag} /> : null}
            <Text style={styles.value} numberOfLines={1}>
              {current}
            </Text>
          </View>
        </WritingFrame>
        <Text style={styles.label}>{label}</Text>
      </Pressable>
      <Sheet visible={open} onDismiss={() => setOpen(false)} title={label}>
        {options.map((option) => (
          <Pressable
            key={option.id || "none"}
            onPress={() => {
              onChange(option.id);
              setOpen(false);
            }}
            style={listRow}
          >
            <View style={styles.valueRow}>
              {option.flag ? <Image source={{ uri: option.flag }} style={styles.flag} /> : null}
              <Text style={[styles.optionText, option.id === value ? styles.selected : null]}>
                {option.detail ?? option.label}
              </Text>
            </View>
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  inline: {
    paddingTop: 12,
    paddingBottom: 8,
    width: 118,
  },
  wrap: {
    paddingHorizontal: 0,
    paddingTop: 12,
    paddingBottom: 8,
    position: "relative",
  },
  valueRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 },
  flag: { width: 22, height: 16, borderRadius: 2 },
  value: {
    ...type.body,
    color: hig.navy,
    flexShrink: 1,
  },
  label: {
    ...type.caption,
    position: "absolute",
    top: 5,
    left: 12,
    paddingHorizontal: 4,
    backgroundColor: "#FFFFFF",
    color: hig.navy,
    zIndex: 2,
  },
  optionText: type.body,
  selected: { color: hig.blue, fontWeight: "600" },
});

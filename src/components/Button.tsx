import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { BrandSpinner } from "@/components/Loader";
import { hig, type } from "@/theme";

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "primary" | "plain" | "danger";
  size?: "regular" | "compact";
  loading?: boolean;
  icon?: ReactNode;
};

export function Button({
  label,
  onPress,
  disabled,
  tone = "primary",
  size = "regular",
  loading = false,
  icon,
}: Props) {
  const compact = size === "compact";
  const color =
    tone === "primary" ? styles.primaryText : tone === "danger" ? styles.dangerText : styles.plainText;
  if (loading) {
    return (
      <View style={[styles.base, compact ? styles.compact : null, styles.loading]} accessibilityLabel={label}>
        <BrandSpinner size={compact ? 18 : 22} />
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : null,
        tone === "primary" ? styles.primary : tone === "danger" ? styles.danger : styles.plain,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      {icon}
      <Text style={[compact ? styles.compactText : styles.regularText, color]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    overflow: "hidden",
    flexDirection: "row",
    gap: 10,
    borderWidth: 0,
  },
  compact: {
    minHeight: 36,
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  primary: {
    backgroundColor: hig.yellow,
  },
  plain: {
    backgroundColor: hig.fill,
  },
  danger: {
    backgroundColor: "rgba(225, 6, 0, 0.1)",
  },
  regularText: {
    ...type.headline,
  },
  compactText: {
    ...type.footnote,
    fontWeight: "600",
  },
  primaryText: {
    color: hig.navy,
  },
  plainText: {
    color: hig.blue,
  },
  dangerText: {
    color: hig.red,
  },
  pressed: {
    opacity: 0.72,
  },
  disabled: {
    opacity: 0.4,
  },
  loading: {
    backgroundColor: hig.yellow,
  },
});

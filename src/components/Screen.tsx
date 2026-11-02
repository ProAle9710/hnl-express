import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { signOut } from "firebase/auth";
import { Modal, Portal } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CLIENT_OPTIONS,
  PANEL_OPTIONS,
  PROFIT_OPTIONS,
  RECEIPT_OPTIONS,
} from "@/auth/perms";
import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { auth } from "@/firebase/client";
import { hig, type } from "@/theme";

type Props = {
  title?: string;
  subtitle?: string;
  includeTopInset?: boolean;
  onBack?: () => void;
  children: ReactNode;
};

function opt(options: { id: string; label: string }[], id: string) {
  return options.find((item) => item.id === id)?.label ?? id;
}

export function Screen({ title, subtitle, includeTopInset = true, onBack, children }: Props) {
  const insets = useSafeAreaInsets();
  const { staff } = useSession();
  const [open, setOpen] = useState(false);
  const initial = (staff?.email ?? "?").slice(0, 1).toUpperCase();
  const roleLabel = staff?.role ? staff.role.charAt(0).toUpperCase() + staff.role.slice(1) : "";

  return (
    <View style={styles.root}>
      <View style={[styles.frame, { paddingTop: includeTopInset ? insets.top + 8 : 8 }]}>
        <View style={styles.header}>
          <View style={styles.banner}>
            {onBack ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={onBack} style={styles.back}>
                <Ionicons name="chevron-back" size={22} color={hig.blue} />
              </Pressable>
            ) : null}
            <View style={styles.titles}>
              {title ? (
                <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
          </View>
          {staff ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Perfil"
              onPress={() => setOpen(true)}
              style={styles.chip}
            >
              <View style={styles.avatar}>
                <Text style={styles.initial}>{initial}</Text>
              </View>
              <Text style={styles.chipRole} numberOfLines={1}>
                {roleLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.body}>{children}</View>
      </View>
      <Portal>
        <Modal visible={open} onDismiss={() => setOpen(false)} contentContainerStyle={styles.modal} style={styles.overlay}>
          <Text style={styles.modalTitle}>Perfil</Text>
          <Text style={styles.email} numberOfLines={2}>
            {staff?.email}
          </Text>
          <Text style={styles.meta}>Rol · {roleLabel}</Text>
          {staff ? (
            <View style={styles.facts}>
              <Text style={styles.meta}>Panel · {opt(PANEL_OPTIONS, staff.perms.panel)}</Text>
              <Text style={styles.meta}>Clientes · {opt(CLIENT_OPTIONS, staff.perms.clients)}</Text>
              <Text style={styles.meta}>Comprobantes · {opt(RECEIPT_OPTIONS, staff.perms.receipts)}</Text>
              <Text style={styles.meta}>Ganancias · {opt(PROFIT_OPTIONS, staff.perms.profit)}</Text>
              <Text style={styles.meta}>{staff.perms.hideAmounts ? "Montos ocultos" : "Montos visibles"}</Text>
            </View>
          ) : null}
          <Button
            label="Salir"
            tone="danger"
            icon={<Ionicons name="log-out-outline" size={20} color={hig.red} />}
            onPress={() => {
              setOpen(false);
              void signOut(auth);
            }}
          />
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "transparent",
    alignItems: "center",
  },
  frame: {
    flex: 1,
    width: "100%",
    maxWidth: 960,
    zIndex: 1,
    elevation: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    flexShrink: 0,
    gap: 12,
    paddingHorizontal: 12,
  },
  banner: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 2,
  },
  back: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  titles: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  title: {
    ...type.title2,
  },
  subtitle: {
    ...type.footnote,
    color: hig.navy,
    marginTop: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: 140,
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: hig.blue,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: {
    ...type.footnote,
    color: hig.cell,
    fontWeight: "700",
  },
  chipRole: {
    ...type.footnote,
    color: hig.navy,
    flexShrink: 1,
  },
  overlay: {
    justifyContent: "flex-start",
    alignItems: "flex-end",
    paddingTop: 56,
    paddingRight: 16,
  },
  modal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    gap: 8,
    width: 280,
    marginRight: 12,
    alignSelf: "flex-end",
  },
  modalTitle: type.headline,
  email: type.headline,
  meta: type.footnote,
  facts: { gap: 4, marginBottom: 8 },
  body: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    overflow: "hidden",
  },
});

import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import {
  CLIENT_OPTIONS,
  HIDE_OPTIONS,
  PANEL_OPTIONS,
  PROFIT_OPTIONS,
  RECEIPT_OPTIONS,
  ROLE_OPTIONS,
  STAFF_OPTIONS,
  type Perms,
} from "@/auth/perms";
import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { Select } from "@/components/Select";
import { Sheet } from "@/components/Sheet";
import { createRole, disableRole, listRoles, updateRole, type RoleRecord } from "@/data/roles";
import { keepName, nameError } from "@/data/validate";
import type { AdminStackParamList } from "@/navigation/types";
import { hig, type } from "@/theme";

type Props = NativeStackScreenProps<AdminStackParamList, "Roles">;

const blank: Perms = {
  panel: "today",
  clients: "view",
  receipts: "view",
  profit: "off",
  staff: "off",
  roles: "off",
  hideAmounts: false,
};

export function AdminRolesScreen({ navigation }: Props) {
  const { staff } = useSession();
  const canEdit = staff?.perms.roles === "manage";
  const [rows, setRows] = useState<RoleRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [perms, setPerms] = useState<Perms>(blank);

  const reload = useCallback(() => {
    return listRoles()
      .then((next) => {
        setRows(next);
        setError("");
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "No se pudieron leer los roles.");
      })
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (staff?.perms.roles === "off") {
        setLoading(false);
        return;
      }
      void reload();
    }, [reload, staff?.perms.roles]),
  );

  function beginCreate() {
    setEditing(null);
    setName("");
    setPerms(blank);
    setOpen(true);
  }

  function beginEdit(row: RoleRecord) {
    if (row.id === "admin") return;
    setEditing(row.id);
    setName(row.name);
    setPerms(row.perms);
    setOpen(true);
  }

  const nameIssue = nameError(name);

  async function save() {
    if (nameIssue || !canEdit) return;
    setBusy(true);
    try {
      if (editing) await updateRole(editing, { name, perms });
      else await createRole({ name, perms });
      setOpen(false);
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el rol.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await disableRole(id);
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo desactivar el rol.");
    } finally {
      setBusy(false);
    }
  }

  function patch<K extends keyof Perms>(key: K, value: Perms[K]) {
    setPerms((current) => ({ ...current, [key]: value }));
  }

  return (
    <Screen title="Roles" subtitle="Permisos" onBack={() => navigation.goBack()}>
      {loading ? (
        <Loader />
      ) : (
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {canEdit ? (
            <Button
              label="Nuevo rol"
              icon={<Ionicons name="add-circle-outline" size={20} color={hig.navy} />}
              onPress={beginCreate}
            />
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {rows.map((row) => (
            <View key={row.id} style={styles.card}>
              <Text style={styles.name}>{row.name}</Text>
              <Text style={styles.meta}>
                Panel {row.perms.panel} · Clientes {row.perms.clients} · Comprobantes {row.perms.receipts}
              </Text>
              {canEdit && row.id !== "admin" ? (
                <View style={styles.actions}>
                  <Button
                    label="Editar"
                    size="compact"
                    tone="plain"
                    icon={<Ionicons name="create-outline" size={16} color={hig.blue} />}
                    onPress={() => beginEdit(row)}
                  />
                  {!row.locked ? (
                    <Button
                      label="Desactivar"
                      size="compact"
                      tone="danger"
                      disabled={busy}
                      icon={<Ionicons name="pause-circle-outline" size={16} color={hig.red} />}
                      onPress={() => void remove(row.id)}
                    />
                  ) : null}
                </View>
              ) : (
                <Text style={styles.meta}>Rol del sistema</Text>
              )}
            </View>
          ))}
        </ScrollView>
      )}
      <Sheet visible={open} onDismiss={() => setOpen(false)} title={editing ? "Editar rol" : "Nuevo rol"}>
        <Field label="Nombre" value={name} onChangeText={setName} filter={keepName} error={name ? nameIssue : ""} />
        <Select label="Panel" value={perms.panel} options={PANEL_OPTIONS} onChange={(id) => patch("panel", id as Perms["panel"])} />
        <Select label="Clientes" value={perms.clients} options={CLIENT_OPTIONS} onChange={(id) => patch("clients", id as Perms["clients"])} />
        <Select label="Comprobantes" value={perms.receipts} options={RECEIPT_OPTIONS} onChange={(id) => patch("receipts", id as Perms["receipts"])} />
        <Select label="Ganancias" value={perms.profit} options={PROFIT_OPTIONS} onChange={(id) => patch("profit", id as Perms["profit"])} />
        <Select label="Usuarios" value={perms.staff} options={STAFF_OPTIONS} onChange={(id) => patch("staff", id as Perms["staff"])} />
        <Select label="Roles" value={perms.roles} options={ROLE_OPTIONS} onChange={(id) => patch("roles", id as Perms["roles"])} />
        <Select
          label="Montos"
          value={perms.hideAmounts ? "1" : "0"}
          options={HIDE_OPTIONS}
          onChange={(id) => patch("hideAmounts", id === "1")}
        />
        <Button
          label="Guardar rol"
          disabled={Boolean(nameIssue) || busy}
          loading={busy}
          icon={<Ionicons name="checkmark-circle-outline" size={20} color={hig.navy} />}
          onPress={() => void save()}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 8, paddingBottom: 32 },
  card: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, gap: 8 },
  name: type.headline,
  meta: type.footnote,
  error: { ...type.footnote, color: hig.red },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
});

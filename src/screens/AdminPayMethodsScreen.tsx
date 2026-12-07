import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { createPayMethod, listPayMethods, payFlag, removePayMethod, updatePayMethod, type PayMethodRecord } from "@/data/payMethods";
import { keepName } from "@/data/validate";
import type { AdminStackParamList } from "@/navigation/types";
import { group, hig, type } from "@/theme";

type Props = NativeStackScreenProps<AdminStackParamList, "Pagos">;

export function AdminPayMethodsScreen({ navigation }: Props) {
  const { staff } = useSession();
  const canWrite = staff?.perms.roles === "manage" || staff?.perms.staff === "manage";
  const [rows, setRows] = useState<PayMethodRecord[]>([]);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    return listPayMethods()
      .then((next) => {
        setRows(next);
        setError("");
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "No se pudieron leer los pagos."))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const ready = name.trim().length >= 2;

  async function save() {
    if (!canWrite || !ready || busy) return;
    setBusy(true);
    try {
      if (editing) await updatePayMethod(editing, { name: name.trim() });
      else await createPayMethod({ name: name.trim() });
      setName("");
      setEditing(null);
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el pago.");
    } finally {
      setBusy(false);
    }
  }

  async function destroy(id: string) {
    if (busy) return;
    setBusy(true);
    try {
      await removePayMethod(id);
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo borrar el pago.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Tipos de pago" subtitle="Ganancias" onBack={() => navigation.goBack()}>
      {loading ? (
        <Loader />
      ) : (
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {canWrite ? (
            <View style={styles.form}>
              <Field label="Nombre" value={name} onChangeText={setName} filter={keepName} autoCapitalize="words" />
              <Button
                label={editing ? "Guardar nombre" : "Crear tipo"}
                disabled={!ready || busy}
                loading={busy}
                icon={<Ionicons name="checkmark-circle-outline" size={20} color={hig.navy} />}
                onPress={() => void save()}
              />
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={[group, styles.list]}>
            {rows.map((row, index) => (
              <View key={row.id} style={[styles.row, index === rows.length - 1 ? styles.last : null]}>
                {payFlag(row.flag) ? (
                  <Image source={{ uri: payFlag(row.flag) }} style={styles.flag} />
                ) : row.flag === "MIX" ? (
                  <Text style={styles.mix}>🔀</Text>
                ) : null}
                <Text style={styles.name}>{row.name}</Text>
                {canWrite ? (
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Editar ${row.name}`}
                      onPress={() => {
                        setEditing(row.id);
                        setName(row.name);
                      }}
                      style={styles.hit}
                    >
                      <Ionicons name="create-outline" size={22} color={hig.blue} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Borrar ${row.name}`}
                      disabled={busy}
                      onPress={() => void destroy(row.id)}
                      style={styles.hit}
                    >
                      <Ionicons name="trash-outline" size={22} color={hig.red} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 32, gap: 12 },
  form: { backgroundColor: hig.grouped, borderRadius: 14, paddingBottom: 12 },
  list: { backgroundColor: hig.grouped },
  row: {
    minHeight: hig.hit,
    paddingLeft: 16,
    paddingRight: 4,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: hig.separator,
  },
  last: { borderBottomWidth: 0 },
  flag: { width: 22, height: 16, borderRadius: 2, marginRight: 10 },
  mix: { width: 22, marginRight: 10, textAlign: "center" },
  name: { ...type.headline, flex: 1 },
  actions: { flexDirection: "row" },
  hit: { width: hig.hit, height: hig.hit, alignItems: "center", justifyContent: "center" },
  error: { ...type.footnote, color: hig.red },
});

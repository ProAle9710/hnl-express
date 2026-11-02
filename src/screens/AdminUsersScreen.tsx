import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { Select } from "@/components/Select";
import { listRoles, type RoleRecord } from "@/data/roles";
import { createStaff, listStaff, patchStaff, type StaffRecord } from "@/data/staff";
import { emailError, keepEmail, passwordError } from "@/data/validate";
import type { AdminStackParamList } from "@/navigation/types";
import { hig, type } from "@/theme";

type Props = NativeStackScreenProps<AdminStackParamList, "Usuarios">;

export function AdminUsersScreen({ navigation }: Props) {
  const { user, staff } = useSession();
  const canManage = staff?.perms.staff === "manage";
  const [rows, setRows] = useState<StaffRecord[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("operator");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const canRoles = staff?.perms.roles !== "off";
  const reload = useCallback(() => {
    return Promise.all([listStaff(), canRoles ? listRoles() : Promise.resolve([] as RoleRecord[])])
      .then(([next, nextRoles]) => {
        setRows(next);
        setRoles(nextRoles);
        setError("");
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "No se pudo leer el personal.");
      })
      .finally(() => setLoading(false));
  }, [canRoles]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const mailIssue = emailError(email);
  const passIssue = passwordError(password);
  const ready = !mailIssue && !passIssue;
  const liveAdmins = rows.filter((row) => row.role === "admin" && row.active).length;
  const roleOptions = roles.map((item) => ({ id: item.id, label: item.name }));
  const roleName = (id: string) => roles.find((item) => item.id === id)?.name ?? id;

  async function create() {
    if (!ready) return;
    setBusy(true);
    try {
      await createStaff({ email: email.trim().toLowerCase(), password, role });
      setEmail("");
      setPassword("");
      setRole("operator");
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo crear el usuario.");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(row: StaffRecord) {
    setBusy(true);
    try {
      await patchStaff(row.uid, { active: !row.active });
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo actualizar el usuario.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Usuarios" subtitle="Alta y estado" onBack={() => navigation.goBack()}>
      {loading ? (
        <Loader />
      ) : (
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {canManage ? (
            <>
              <Field label="Correo" value={email} onChangeText={setEmail} filter={keepEmail} keyboardType="email-address" error={email ? mailIssue : ""} />
              <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry error={password ? passIssue : ""} />
              <Select label="Rol" value={role} options={roleOptions} onChange={setRole} />
              <Button
                label="Crear usuario"
                disabled={!ready || busy}
                loading={busy}
                icon={<Ionicons name="person-add-outline" size={20} color={hig.navy} />}
                onPress={() => void create()}
              />
            </>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {rows.map((row) => {
            const lastAdmin = row.role === "admin" && row.active && liveAdmins <= 1;
            const self = row.uid === user?.uid;
            return (
              <View key={row.uid} style={styles.card}>
                <Text style={styles.name}>{row.email}</Text>
                <Text style={styles.meta}>
                  {roleName(row.role)} · {row.active ? "Activo" : "Inactivo"}
                  {self ? " · tú" : ""}
                </Text>
                {canManage ? (
                  <Select
                    label="Rol"
                    value={row.role}
                    options={roleOptions}
                    onChange={(id) => {
                      if (id === row.role) return;
                      setBusy(true);
                      void patchStaff(row.uid, { role: id })
                        .then(() => reload())
                        .catch((cause: unknown) => {
                          setError(cause instanceof Error ? cause.message : "No se pudo cambiar el rol.");
                        })
                        .finally(() => setBusy(false));
                    }}
                  />
                ) : null}
                <Button
                  label={row.active ? "Desactivar" : "Activar"}
                  size="compact"
                  tone={row.active ? "danger" : "plain"}
                  disabled={!canManage || busy || (row.active && (lastAdmin || self))}
                  icon={
                    <Ionicons
                      name={row.active ? "pause-circle-outline" : "play-circle-outline"}
                      size={16}
                      color={row.active ? hig.red : hig.blue}
                    />
                  }
                  onPress={() => void toggle(row)}
                />
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 8, paddingBottom: 32 },
  card: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, gap: 10 },
  name: type.headline,
  meta: type.footnote,
  error: { ...type.footnote, color: hig.red },
});

import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { ClientLine } from "@/components/ClientLine";
import { Field } from "@/components/Field";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { Select } from "@/components/Select";
import { Sheet } from "@/components/Sheet";
import { STATUS_TAGS } from "@/data/catalog";
import {
  createClient,
  listClients,
  removeClient,
  setClientActive,
  updateClient,
  type ClientRecord,
} from "@/data/records";
import type { ClientsStackParamList } from "@/navigation/types";
import {
  keepName,
  keepNote,
  keepPhone,
  keepSearch,
  nameError,
  noteError,
  phoneError,
} from "@/data/validate";
import { hig, listRow, type } from "@/theme";

const tagOptions = [{ id: "", label: "Sin etiqueta" }, ...STATUS_TAGS.map((tag) => ({ id: tag, label: tag }))];

export function ClientsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ClientsStackParamList>>();
  const { staff, clientId, setClientId } = useSession();
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [filter, setFilter] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [tag, setTag] = useState("");
  const [vip, setVip] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; label: string } | null>(null);

  const reload = useCallback(() => {
    return listClients()
      .then((nextClients) => {
        setClients(nextClients);
        setError("");
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "No se pudieron leer los datos.");
      })
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const canManage = staff?.perms.clients === "manage";
  const canWrite = staff?.perms.clients === "edit" || canManage;

  const visible = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return clients.filter((client) => {
      if (!canManage && !client.active) return false;
      if (!term) return true;
      return (
        client.name.toLowerCase().includes(term) ||
        client.phone.toLowerCase().includes(term) ||
        client.tag.toLowerCase().includes(term)
      );
    });
  }, [clients, filter, canManage]);
  const live = visible.filter((client) => client.active);
  const inactive = visible.filter((client) => !client.active);

  function beginEdit(client: ClientRecord) {
    setEditing(client.id);
    setClientId(client.id);
    setName(client.name);
    setPhone(client.phone);
    setNote(client.note);
    setTag(client.tag);
    setVip(client.vip);
    setFormOpen(true);
  }

  function beginCreate() {
    setEditing(null);
    setName("");
    setPhone("");
    setNote("");
    setTag("");
    setVip(false);
    setFormOpen(true);
  }

  const nameIssue = nameError(name, false);
  const phoneIssue = phoneError(phone, true);
  const noteIssue = noteError(note);
  const clientReady = !nameIssue && !phoneIssue && !noteIssue;

  async function save() {
    if (!clientReady) return;
    setBusy(true);
    try {
      const input = { name, phone, note, tag, vip };
      if (editing) await updateClient(editing, input);
      else await createClient(input);
      setFormOpen(false);
      setEditing(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar el cliente.");
    } finally {
      setBusy(false);
    }
  }

  async function destroyClient(id: string) {
    setBusy(true);
    try {
      await removeClient(id);
      if (clientId === id) setClientId(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo desactivar el cliente.");
    } finally {
      setBusy(false);
    }
  }

  async function restoreClient(id: string) {
    setBusy(true);
    try {
      await setClientActive(id, true);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo activar el cliente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Clientes" subtitle={canManage ? "Gestión" : canWrite ? "Edición" : "Solo lectura"}>
      {loading ? <Loader /> : (
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Field label="Buscar" value={filter} onChangeText={setFilter} filter={keepSearch} />
        {canWrite ? (
          <Button
            label="Nuevo cliente"
            icon={<Ionicons name="person-add-outline" size={20} color={hig.navy} />}
            onPress={beginCreate}
          />
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {live.map((client) => (
          <Pressable
            key={client.id}
            onPress={() => (canWrite ? beginEdit(client) : navigation.navigate("Detalle", { clientId: client.id }))}
            style={[listRow, styles.row]}
          >
            <View style={styles.rowText}>
              <ClientLine name={client.name} phone={client.phone} vip={client.vip} />
              {client.tag ? <Text style={styles.meta}>{client.tag}</Text> : null}
            </View>
            <View style={styles.actions}>
              <Button
                label="Ver"
                size="compact"
                tone="plain"
                icon={<Ionicons name="eye-outline" size={16} color={hig.blue} />}
                onPress={() => navigation.navigate("Detalle", { clientId: client.id })}
              />
              {canManage ? (
                <Button
                  label="Desactivar"
                  size="compact"
                  tone="danger"
                  disabled={busy}
                  icon={<Ionicons name="pause-circle-outline" size={16} color={hig.red} />}
                  onPress={() => setPendingDelete({ id: client.id, label: client.name })}
                />
              ) : null}
            </View>
          </Pressable>
        ))}
        {canManage && inactive.length > 0 ? <Text style={styles.meta}>Inactivos</Text> : null}
        {inactive.map((client) => (
          <View key={client.id} style={[listRow, styles.row]}>
            <View style={styles.rowText}>
              <ClientLine name={client.name} phone={client.phone} vip={client.vip} />
              <Text style={styles.meta}>Inactivo</Text>
            </View>
            <Button
              label="Activar"
              size="compact"
              tone="plain"
              disabled={busy}
              icon={<Ionicons name="play-circle-outline" size={16} color={hig.blue} />}
              onPress={() => void restoreClient(client.id)}
            />
          </View>
        ))}
      </ScrollView>
      )}
      <Sheet visible={formOpen} onDismiss={() => setFormOpen(false)} title={editing ? "Editar cliente" : "Nuevo cliente"}>
        <Field
          label="Celular"
          value={phone}
          onChangeText={setPhone}
          filter={keepPhone}
          keyboardType="phone-pad"
          error={phoneIssue}
        />
        <Field
          label="Nombre"
          value={name}
          onChangeText={setName}
          filter={keepName}
          autoCapitalize="words"
          placeholder="Opcional"
          error={name ? nameIssue : ""}
        />
        <Field label="Nota" value={note} onChangeText={setNote} filter={keepNote} error={note ? noteIssue : ""} />
        <Select label="Etiqueta" value={tag} options={tagOptions} onChange={setTag} />
        <Pressable onPress={() => setVip((current) => !current)} style={styles.vipToggle}>
          <View style={styles.vipFace}>
            <Ionicons name={vip ? "star" : "star-outline"} size={18} color={hig.yellow} />
            <Text style={styles.name}>{vip ? "Cliente VIP" : "Marcar VIP"}</Text>
          </View>
        </Pressable>
        <Button
          label={editing ? "Guardar cambios" : "Crear cliente"}
          disabled={!clientReady || busy}
          loading={busy}
          icon={<Ionicons name="checkmark-circle-outline" size={20} color={hig.navy} />}
          onPress={() => void save()}
        />
      </Sheet>
      <Sheet visible={pendingDelete != null} onDismiss={() => setPendingDelete(null)} title="Desactivar cliente">
        <Text style={styles.meta}>{pendingDelete?.label}</Text>
        <Button
          label="Desactivar"
          tone="danger"
          disabled={busy}
          loading={busy}
          icon={<Ionicons name="pause-circle-outline" size={20} color={hig.red} />}
          onPress={() => {
            if (!pendingDelete) return;
            const target = pendingDelete;
            setPendingDelete(null);
            void destroyClient(target.id);
          }}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 8, paddingBottom: 32 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "transparent",
  },
  rowText: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, flexShrink: 0 },
  name: type.headline,
  meta: type.footnote,
  error: { ...type.footnote, color: hig.red },
  vipToggle: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  vipFace: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: hig.fill,
  },
});

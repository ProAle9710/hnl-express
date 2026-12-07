import { useCallback, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { BrandSpinner, Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { createCurrency, currencyFlag, flagImage, listCurrencies, removeCurrency, type CurrencyRecord } from "@/data/currencies";
import { isoCurrencies } from "@/data/isoCurrencies";
import { keepSearch } from "@/data/validate";
import type { AdminStackParamList } from "@/navigation/types";
import { group, hig, type } from "@/theme";

type Props = NativeStackScreenProps<AdminStackParamList, "Monedas">;

export function AdminCurrenciesScreen({ navigation }: Props) {
  const { staff } = useSession();
  const canWrite = staff?.perms.roles === "manage" || staff?.perms.staff === "manage";
  const [rows, setRows] = useState<CurrencyRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const reload = useCallback(() => {
    return listCurrencies()
      .then((next) => {
        setRows(next);
        setError("");
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "No se pudieron leer las monedas."))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const saved = useMemo(() => new Set(rows.map((row) => row.code)), [rows]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return isoCurrencies;
    return isoCurrencies.filter((row) => row.code.toLowerCase().includes(term) || row.name.toLowerCase().includes(term));
  }, [query]);

  async function add(code: string, name: string) {
    if (!canWrite || saved.has(code) || busy) return;
    setBusy(code);
    try {
      await createCurrency({ code, name });
      setOpen(false);
      setQuery("");
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar la moneda.");
    } finally {
      setBusy(null);
    }
  }

  async function destroy(id: string) {
    if (busy) return;
    setBusy(id);
    try {
      await removeCurrency(id);
      await reload();
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo borrar la moneda.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen title="Monedas" subtitle="Catálogo" onBack={() => navigation.goBack()}>
      {loading ? (
        <Loader />
      ) : (
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          {canWrite ? (
            <Button
              label="Añadir moneda"
              icon={<Ionicons name="add-circle-outline" size={20} color={hig.navy} />}
              onPress={() => setOpen(true)}
            />
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={[group, styles.list]}>
            {rows.map((row, index) => {
              const flag = flagImage(currencyFlag(row.code));
              return (
                <View key={row.id} style={[styles.row, index === rows.length - 1 ? styles.last : null]}>
                  {flag ? <Image source={{ uri: flag }} style={styles.flag} /> : <View style={styles.flag} />}
                  <View style={styles.copy}>
                    <Text style={styles.code}>{row.code}</Text>
                    <Text style={styles.meta}>{row.name}</Text>
                  </View>
                  {canWrite ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Borrar ${row.code}`}
                      disabled={busy != null}
                      onPress={() => void destroy(row.id)}
                      style={styles.hit}
                    >
                      {busy === row.id ? <BrandSpinner size={22} /> : <Ionicons name="trash-outline" size={22} color={hig.red} />}
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
      <Sheet
        visible={open}
        title="Moneda"
        maxHeight="70%"
        query={query}
        onQueryChange={(value) => setQuery(keepSearch(value))}
        onDismiss={() => {
          setOpen(false);
          setQuery("");
        }}
      >
        {visible.length === 0 ? <Text style={styles.meta}>Sin coincidencias.</Text> : null}
        {visible.map((row) => {
          const taken = saved.has(row.code);
          return (
            <Pressable
              key={row.code}
              accessibilityRole="button"
              disabled={taken || busy != null}
              onPress={() => void add(row.code, row.name)}
              style={styles.pick}
            >
              {flagImage(row.flag) ? <Image source={{ uri: flagImage(row.flag) }} style={styles.flag} /> : <View style={styles.flag} />}
              <View style={styles.copy}>
                <Text style={styles.code}>{row.code}</Text>
                <Text style={styles.meta}>{row.name}</Text>
              </View>
              {busy === row.code ? (
                <BrandSpinner size={22} />
              ) : taken ? (
                <Ionicons name="checkmark" size={22} color={hig.blue} />
              ) : null}
            </Pressable>
          );
        })}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 32, gap: 12 },
  list: { backgroundColor: hig.grouped },
  row: {
    minHeight: hig.hit,
    paddingLeft: 16,
    paddingRight: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: hig.separator,
  },
  last: { borderBottomWidth: 0 },
  pick: {
    minHeight: hig.hit,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: hig.separator,
  },
  flag: { width: 28, height: 20, borderRadius: 3 },
  copy: { flex: 1, minWidth: 0 },
  code: type.headline,
  meta: type.footnote,
  hit: { width: hig.hit, height: hig.hit, alignItems: "center", justifyContent: "center" },
  error: { ...type.footnote, color: hig.red },
});

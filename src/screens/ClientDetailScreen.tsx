import { useCallback, useMemo, useState } from "react";
import { Alert, FlatList, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { ClientLine } from "@/components/ClientLine";
import { listClients, listTransactions, refreshShareKey, type ClientRecord, type Operacion, type TxRecord } from "@/data/records";
import { keepDate, keepMoney, keepSearch } from "@/data/validate";
import { formatCop, formatMoney, formatUsd, localDayKey, parseAmount, roundMoney } from "@/money";
import { useSession } from "@/auth/session";
import type { ClientsStackParamList, TabParamList } from "@/navigation/types";
import { copyReceiptLink, shareReceipt } from "@/receipt/exportReceipt";
import { hig, type } from "@/theme";

type Props = NativeStackScreenProps<ClientsStackParamList, "Detalle">;
type KindFilter = "all" | "receipt" | "profit";

function opTitle(op: Operacion, index: number): string {
  return op.nombre.trim() || `Operación ${index + 1}`;
}

function moneyBit(value: number | null, code: string): string {
  if (value == null) return "—";
  return `${formatCop(value)} ${code}`.trim();
}

function OperationLines({ rows }: { rows: Operacion[] }) {
  if (rows.length === 0) return null;
  return (
    <View style={styles.ops}>
      {rows.map((op, index) => (
        <View key={`${opTitle(op, index)}-${index}`}>
          <Text style={styles.opName}>{opTitle(op, index)}</Text>
          <Text style={styles.caption}>
            Monto {moneyBit(op.montoCliente, op.monedaMontoCliente)} · Valor {moneyBit(op.valorCop, op.monedaValorCop)}
          </Text>
          <Text style={styles.caption}>
            Pago {moneyBit(op.pagoCliente, op.monedaPagoCliente)} · Costo {moneyBit(op.costoReal, op.monedaCostoReal)}
            {op.payMethod ? ` · ${op.payMethod === "Zelle (Selly)" ? "Zelle" : op.payMethod}` : ""}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function ClientDetailScreen({ navigation, route }: Props) {
  const { setClientId } = useSession();
  const tabNavigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const { clientId } = route.params;
  const [client, setClient] = useState<ClientRecord | null>(null);
  const [rows, setRows] = useState<TxRecord[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [shareBusy, setShareBusy] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [kind, setKind] = useState<KindFilter>("receipt");

  const load = useCallback(async () => {
    try {
      const [clients, transactions] = await Promise.all([listClients(), listTransactions(clientId)]);
      setClient(clients.find((item) => item.id === clientId) ?? null);
      setRows(transactions);
      setError("");
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "No se pudo leer el cliente.");
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const receipts = useMemo(() => rows.filter((row) => row.kind === "receipt"), [rows]);
  const ingested = useMemo(() => {
    const byCurrency = new Map<string, number>();
    for (const row of receipts) {
      const value = parseAmount(row.amount);
      if (value == null) continue;
      const code = row.currency || "—";
      byCurrency.set(code, roundMoney((byCurrency.get(code) ?? 0) + value));
    }
    return [...byCurrency.entries()].map(
      ([code, value]) =>
        `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)} ${code}`,
    );
  }, [receipts]);
  const profit = roundMoney(rows.reduce((sum, row) => sum + (row.profitUsd ?? 0), 0));

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const min = parseAmount(minAmount);
    const max = parseAmount(maxAmount);
    return rows.filter((row) => {
      if (kind !== "all" && row.kind !== kind) return false;
      const day = localDayKey(row.createdAt);
      if (from && day < from) return false;
      if (to && day > to) return false;
      const amount = parseAmount(row.amount);
      if (min != null && (amount == null || amount < min)) return false;
      if (max != null && (amount == null || amount > max)) return false;
      if (!term) return true;
      return (
        row.transactionId.toLowerCase().includes(term) ||
        row.destinationAccount.toLowerCase().includes(term) ||
        row.amount.toLowerCase().includes(term) ||
        row.currency.toLowerCase().includes(term) ||
        row.tag.toLowerCase().includes(term) ||
        row.operaciones.some((op, index) => opTitle(op, index).toLowerCase().includes(term))
      );
    });
  }, [rows, query, from, to, minAmount, maxAmount, kind]);

  async function issueShare(row: TxRecord, mode: "copy" | "wa") {
    if (row.kind !== "receipt" || shareBusy) return;
    setShareBusy(row.id);
    try {
      const key = await refreshShareKey(row.id);
      setRows((current) => current.map((item) => (item.id === row.id ? { ...item, shareKey: key } : item)));
      if (mode === "copy") {
        await copyReceiptLink(key);
        const ok = "Enlace copiado.";
        if (Platform.OS === "web") window.alert(ok);
        else Alert.alert("Comprobante", ok);
      } else {
        await shareReceipt(key);
      }
    } catch (cause: unknown) {
      const message = cause instanceof Error ? cause.message : "No se pudo generar el enlace.";
      if (Platform.OS === "web") window.alert(message);
      else Alert.alert("Comprobante", message);
    } finally {
      setShareBusy(null);
    }
  }

  return (
    <Screen title={client?.name ?? "Cliente"} subtitle="Detalle" onBack={() => navigation.goBack()}>
      {loading ? (
        <Loader />
      ) : (
        <FlatList
          style={styles.fill}
          data={visible}
          keyExtractor={(item) => item.id}
          initialNumToRender={16}
          windowSize={8}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.page}
          ListHeaderComponent={
            <View style={styles.header}>
              {client ? (
                <View style={styles.card}>
                  <ClientLine name={client.name} phone={client.phone} vip={client.vip} />
                  {client.tag ? <Text style={styles.caption}>{client.tag}</Text> : null}
                  {client.note ? <Text style={styles.caption}>{client.note}</Text> : null}
                  <View style={styles.metrics}>
                    <View style={styles.metric}>
                      <Text style={styles.caption}>Comprobantes</Text>
                      <Text style={styles.value}>{receipts.length}</Text>
                    </View>
                    <View style={styles.metric}>
                      <Text style={styles.caption}>Ganancia</Text>
                      <Text style={styles.value}>{formatUsd(profit)}</Text>
                    </View>
                  </View>
                  <Text style={styles.caption}>Ingresado</Text>
                  <Text style={styles.headline}>{ingested.length ? ingested.join(" · ") : "—"}</Text>
                </View>
              ) : (
                <Text style={styles.error}>Cliente no encontrado.</Text>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Field label="Buscar" value={query} onChangeText={setQuery} filter={keepSearch} />
              <View style={styles.row}>
                <View style={styles.half}>
                  <Field label="Desde" value={from} onChangeText={setFrom} filter={keepDate} placeholder="AAAA-MM-DD" />
                </View>
                <View style={styles.half}>
                  <Field label="Hasta" value={to} onChangeText={setTo} filter={keepDate} placeholder="AAAA-MM-DD" />
                </View>
              </View>
              <View style={styles.row}>
                <View style={styles.half}>
                  <Field label="Monto mín." value={minAmount} onChangeText={setMinAmount} filter={keepMoney} keyboardType="decimal-pad" />
                </View>
                <View style={styles.half}>
                  <Field label="Monto máx." value={maxAmount} onChangeText={setMaxAmount} filter={keepMoney} keyboardType="decimal-pad" />
                </View>
              </View>
              <View style={styles.pills}>
                {(["receipt", "profit", "all"] as const).map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setKind(item)}
                    style={[styles.pill, kind === item ? styles.pillOn : null]}
                  >
                    <Ionicons
                      name={item === "receipt" ? "document-text-outline" : item === "profit" ? "cash-outline" : "apps-outline"}
                      size={16}
                      color={kind === item ? "#FFFFFF" : hig.label}
                    />
                    <Text style={[styles.pillText, kind === item ? styles.pillTextOn : null]}>
                      {item === "receipt" ? "Comprobantes" : item === "profit" ? "Ganancias" : "Todo"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.caption}>
                {visible.length} de {rows.length}
              </Text>
            </View>
          }
          ListEmptyComponent={<Text style={styles.caption}>Sin resultados.</Text>}
          renderItem={({ item }) => {
            const when = new Date(item.createdAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" });
            const busy = shareBusy === item.id;
            if (item.kind !== "receipt") {
              return (
                <View style={styles.txRow}>
                  <View style={styles.txBody}>
                    <Text style={styles.headline}>Ganancia {item.profitUsd == null ? "" : formatUsd(item.profitUsd)}</Text>
                    <Text style={styles.caption}>{when}</Text>
                    <OperationLines rows={item.operaciones} />
                  </View>
                </View>
              );
            }
            return (
              <View style={styles.txRow}>
                <View style={styles.txBody}>
                  <Text style={styles.headline}>{formatMoney(item.amount, item.currency)}</Text>
                  <Text style={styles.caption}>
                    {item.transactionId || "Sin ID"}
                    {item.destinationAccount ? ` · ${item.destinationAccount}` : ""}
                  </Text>
                  <Text style={styles.caption}>{when}</Text>
                  {item.profitUsd == null ? null : (
                    <Text style={styles.caption}>Ganancia {formatUsd(item.profitUsd)}</Text>
                  )}
                  <OperationLines rows={item.operaciones} />
                </View>
                <Button
                  label={item.profitUsd == null ? "Ganancia" : "Editar"}
                  size="compact"
                  tone="plain"
                  icon={<Ionicons name="cash-outline" size={16} color={hig.blue} />}
                  onPress={() => {
                    setClientId(item.clientId);
                    tabNavigation.navigate("Ganancias", {
                      receiptId: item.id,
                      clientId: item.clientId,
                      charged: item.amount,
                      currency: item.currency,
                      transactionId: item.transactionId,
                    });
                  }}
                />
                <Button
                  label="Copiar"
                  size="compact"
                  tone="plain"
                  disabled={busy}
                  icon={<Ionicons name="copy-outline" size={16} color={hig.blue} />}
                  onPress={() => void issueShare(item, "copy")}
                />
                <Button
                  label="WhatsApp"
                  size="compact"
                  disabled={busy}
                  icon={<Ionicons name="logo-whatsapp" size={16} color={hig.navy} />}
                  onPress={() => void issueShare(item, "wa")}
                />
              </View>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingBottom: 24 },
  header: { gap: 8, marginBottom: 8 },
  card: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, gap: 6 },
  metrics: { flexDirection: "row", gap: 8 },
  metric: {
    flex: 1,
    backgroundColor: hig.grouped,
    borderRadius: 14,
    minHeight: 64,
    padding: 10,
    justifyContent: "center",
  },
  row: { flexDirection: "row", gap: 8 },
  half: { flex: 1 },
  pills: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  pill: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: hig.fill,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  pillOn: { backgroundColor: hig.blue },
  pillText: { ...type.footnote, color: hig.label },
  pillTextOn: { color: hig.cell, fontWeight: "600" },
  caption: type.footnote,
  ops: { marginTop: 6, gap: 6 },
  opName: type.headline,
  headline: type.headline,
  value: { ...type.title2, marginTop: 2 },
  error: { ...type.footnote, color: hig.red },
  txRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    backgroundColor: hig.cell,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 8,
    marginBottom: 8,
  },
  txBody: { flex: 1, minWidth: 0 },
});

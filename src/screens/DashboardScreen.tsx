import { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";

import { useSession } from "@/auth/session";
import { BarChart } from "@/components/BarChart";
import { Button } from "@/components/Button";
import { ClientLine } from "@/components/ClientLine";
import { DonutChart } from "@/components/DonutChart";
import { SparkRank } from "@/components/SparkRank";
import { Loader } from "@/components/Loader";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { listClients, listTransactions, type ClientRecord, type TxRecord } from "@/data/records";
import { formatCop, formatUsd, localDayKey, monthKey, parseAmount, roundMoney, todayKey, weekKey } from "@/money";
import { hig, listRow, type } from "@/theme";

type Range = "day" | "week" | "month" | "all";

const BLUR_KEY = "hnl.privacy.blur";

function atHour(hour: number): string {
  const date = new Date();
  date.setHours(hour, 10, 0, 0);
  return date.toISOString();
}

function samplePanel(): { clients: ClientRecord[]; rows: TxRecord[] } {
  const createdAt = atHour(9);
  const clients: ClientRecord[] = [
    { id: "demo-1", name: "Ana Pérez", phone: "+5350000001", note: "", tag: "", vip: true, active: true, createdAt },
    { id: "demo-2", name: "Luis Gómez", phone: "+5350000002", note: "", tag: "Deuda", vip: false, active: true, createdAt },
  ];
  const base = {
    destinationAccount: "",
    charged: null,
    cost: null,
    usdRate: null,
    unitCost: null,
    unitCostCurrency: "USD",
    volumeBand: "",
    tag: "",
    operaciones: [],
    shareKey: "",
  };
  const rows: TxRecord[] = [
    { ...base, id: "d1", clientId: "demo-1", kind: "profit", createdAt: atHour(9), amount: "", currency: "USD", transactionId: "OP-1", profitUsd: 42, payMethod: "Zelle" },
    { ...base, id: "d2", clientId: "demo-2", kind: "profit", createdAt: atHour(11), amount: "", currency: "USD", transactionId: "OP-2", profitUsd: 18, payMethod: "Efectivo" },
    { ...base, id: "d3", clientId: "demo-1", kind: "profit", createdAt: atHour(15), amount: "", currency: "USD", transactionId: "OP-3", profitUsd: 27, payMethod: "Zelle" },
    { ...base, id: "d4", clientId: "demo-2", kind: "receipt", createdAt: atHour(16), amount: "1,250.00", currency: "USD", transactionId: "RC-4", profitUsd: null, payMethod: "" },
    { ...base, id: "d5", clientId: "demo-1", kind: "receipt", createdAt: atHour(17), amount: "890.50", currency: "CUP", transactionId: "RC-5", profitUsd: null, payMethod: "" },
  ];
  return { clients, rows };
}

export function DashboardScreen() {
  const { clientId, staff, demo } = useSession();
  const todayOnly = staff?.perms.panel === "today";
  const forceHide = staff?.perms.hideAmounts === true;
  const [allRows, setAllRows] = useState<TxRecord[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [error, setError] = useState("");
  const [sample, setSample] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<Range>("day");
  const effectiveRange: Range = todayOnly ? "day" : range;
  const [scope, setScope] = useState<"all" | "client">("all");
  const [blur, setBlur] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [raffleOpen, setRaffleOpen] = useState(false);
  const now = new Date().toISOString();
  const day = todayKey();
  const week = weekKey(now);
  const month = monthKey(now);

  const inRange = useCallback(
    (iso: string) => {
      if (effectiveRange === "day") return localDayKey(iso) === day;
      if (effectiveRange === "week") return weekKey(iso) === week;
      if (effectiveRange === "month") return monthKey(iso) === month;
      return true;
    },
    [effectiveRange, day, week, month],
  );

  const load = useCallback(async () => {
    if (staff?.perms.panel === "off") {
      setLoading(false);
      return;
    }
    if (demo) {
      const preview = samplePanel();
      setAllRows(preview.rows);
      setClients(preview.clients);
      setSample(true);
      setError("");
      setLoading(false);
      return;
    }
    try {
      const [transactions, nextClients] = await Promise.all([
        listTransactions(),
        staff?.perms.clients === "off" ? Promise.resolve([] as ClientRecord[]) : listClients(),
      ]);
      setAllRows(transactions);
      setClients(nextClients);
      setSample(false);
      setError("");
    } catch (cause: unknown) {
      const message = cause instanceof Error ? cause.message : "No se pudo leer el panel.";
      if (message.toLowerCase().includes("cuota")) {
        const preview = samplePanel();
        setAllRows(preview.rows);
        setClients(preview.clients);
        setSample(true);
        setError("");
      } else {
        setSample(false);
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }, [staff?.perms.panel, staff?.perms.clients, demo]);

  useFocusEffect(
    useCallback(() => {
      void AsyncStorage.getItem(BLUR_KEY).then((value) => setBlur(value === "1"));
      void load();
    }, [load]),
  );

  const rows = useMemo(() => {
    return allRows.filter((row) => {
      if (scope === "client" && clientId && row.clientId !== clientId) return false;
      return inRange(row.createdAt);
    });
  }, [allRows, scope, clientId, inRange]);

  const names = useMemo(() => new Map(clients.map((client) => [client.id, client.name])), [clients]);
  const byClient = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients]);
  const servedIds = useMemo(() => new Set(rows.map((row) => row.clientId)), [rows]);
  const served = servedIds.size;
  const fresh = clients.filter((client) => inRange(client.createdAt)).length;
  const bars = useMemo(() => {
    const byMethod = new Map<string, number>();
    for (const row of rows) {
      const method = row.payMethod === "Zelle (Selly)" ? "Zelle" : row.payMethod || "Sin método";
      byMethod.set(method, roundMoney((byMethod.get(method) ?? 0) + (row.profitUsd ?? 0)));
    }
    return [...byMethod.entries()].map(([id, value]) => ({ id, label: id, value }));
  }, [rows]);
  const trend = useMemo(() => {
    if (effectiveRange === "day") {
      return Array.from({ length: 13 }, (_, index) => {
        const hour = index + 8;
        const value = roundMoney(
          rows
            .filter((row) => new Date(row.createdAt).getHours() === hour)
            .reduce((sum, row) => sum + (row.profitUsd ?? 0), 0),
        );
        return { label: `${hour}h`, value };
      });
    }
    const byDay = new Map<string, number>();
    for (const row of rows) {
      const key = localDayKey(row.createdAt);
      byDay.set(key, roundMoney((byDay.get(key) ?? 0) + (row.profitUsd ?? 0)));
    }
    return [...byDay.entries()]
      .sort((left, right) => left[0].localeCompare(right[0]))
      .map(([label, value]) => ({ label: label.slice(5), value }));
  }, [rows, effectiveRange]);
  const kinds = useMemo(
    () => [
      { label: "Ganancia", value: rows.filter((row) => row.kind === "profit").length },
      { label: "Comprobante", value: rows.filter((row) => row.kind === "receipt").length },
    ],
    [rows],
  );
  const flags = useMemo(() => {
    const seen = [...servedIds].map((id) => byClient.get(id)).filter((client): client is ClientRecord => client != null);
    return [
      { label: "VIP", value: seen.filter((client) => client.vip).length },
      { label: "Deuda", value: seen.filter((client) => client.tag === "Deuda").length },
      { label: "Pendiente", value: seen.filter((client) => client.tag === "Pago pendiente").length },
    ].filter((row) => row.value > 0);
  }, [servedIds, byClient]);
  const total = roundMoney(rows.reduce((sum, row) => sum + (row.profitUsd ?? 0), 0));
  const copEntered = useMemo(() => {
    let sum = 0;
    for (const row of rows) {
      if (row.operaciones.length > 0) {
        for (const op of row.operaciones) {
          const code = (op.monedaMontoCliente || "COP").trim().toUpperCase();
          if (code !== "COP" || op.montoCliente == null) continue;
          sum += op.montoCliente;
        }
        continue;
      }
      const code = (row.currency || "COP").trim().toUpperCase();
      if (code !== "COP") continue;
      const amount = row.charged ?? parseAmount(row.amount);
      if (amount != null) sum += amount;
    }
    return roundMoney(sum);
  }, [rows]);
  const receiptIncome = useMemo(() => {
    const byCurrency = new Map<string, number>();
    for (const row of rows) {
      if (row.kind !== "receipt" || row.profitUsd != null) continue;
      const amount = parseAmount(row.amount);
      if (amount == null) continue;
      const code = row.currency || "—";
      byCurrency.set(code, roundMoney((byCurrency.get(code) ?? 0) + amount));
    }
    return [...byCurrency.entries()];
  }, [rows]);

  const groups = useMemo(() => {
    const next = new Map<string, TxRecord[]>();
    for (const row of rows) {
      const bucket = next.get(row.clientId) ?? [];
      bucket.push(row);
      next.set(row.clientId, bucket);
    }
    return next;
  }, [rows]);

  const monthProfit = allRows.filter((row) => monthKey(row.createdAt) === month && row.kind === "profit");
  const profitByClient = new Map<string, number>();
  const profitByDay = new Map<string, number>();
  for (const row of monthProfit) {
    profitByClient.set(row.clientId, roundMoney((profitByClient.get(row.clientId) ?? 0) + (row.profitUsd ?? 0)));
    const key = localDayKey(row.createdAt);
    profitByDay.set(key, roundMoney((profitByDay.get(key) ?? 0) + (row.profitUsd ?? 0)));
  }
  const topClient = [...profitByClient.entries()].sort((a, b) => b[1] - a[1])[0];
  const topDay = [...profitByDay.entries()].sort((a, b) => b[1] - a[1])[0];
  const coupons = monthProfit.map((row) => row.clientId);
  const hidden = blur || forceHide;
  const money = (value: string) => (hidden ? "••••" : value);
  const rangeLabel =
    effectiveRange === "day"
      ? "Hoy"
      : effectiveRange === "week"
        ? "Semana"
        : effectiveRange === "month"
          ? "Mes"
          : "Todo";

  async function refresh() {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }

  async function toggleBlur() {
    const next = !blur;
    setBlur(next);
    await AsyncStorage.setItem(BLUR_KEY, next ? "1" : "0");
  }

  function spin() {
    if (coupons.length === 0) {
      setWinner("Sin envíos este mes.");
      setRaffleOpen(true);
      return;
    }
    const id = coupons[Math.floor(Math.random() * coupons.length)];
    setWinner(names.get(id) ?? "Cliente");
    setRaffleOpen(true);
  }

  return (
    <Screen
      title="Panel"
      subtitle={sample ? "Datos de prueba" : scope === "client" && clientId ? `${rangeLabel} · cliente` : rangeLabel}
    >
      {loading ? (
        <Loader />
      ) : (
        <ScrollView style={styles.fill} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <View style={styles.pills}>
            {(todayOnly ? (["day"] as const) : (["day", "week", "month", "all"] as const)).map((item) => (
              <Pressable
                key={item}
                onPress={() => setRange(item)}
                style={[styles.pill, range === item ? styles.pillOn : null]}
              >
                <Ionicons
                  name={item === "day" ? "today-outline" : item === "week" ? "calendar-outline" : item === "month" ? "calendar-number-outline" : "infinite-outline"}
                  size={16}
                  color={range === item ? "#FFFFFF" : hig.label}
                />
                <Text style={[styles.pillText, range === item ? styles.pillTextOn : null]}>
                  {item === "day" ? "Día" : item === "week" ? "Semana" : item === "month" ? "Mes" : "Todo"}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setScope(scope === "all" ? "client" : "all")}
              style={[styles.pill, scope === "client" ? styles.pillOn : null]}
            >
              <Ionicons name="person-outline" size={16} color={scope === "client" ? "#FFFFFF" : hig.label} />
              <Text style={[styles.pillText, scope === "client" ? styles.pillTextOn : null]}>Cliente</Text>
            </Pressable>
            <Button
              label="Actualizar"
              size="compact"
              tone="plain"
              loading={refreshing}
              icon={<Ionicons name="refresh-outline" size={16} color={hig.blue} />}
              onPress={() => void refresh()}
            />
          </View>
          <View style={styles.metrics}>
            <View style={styles.metric}>
              <Text style={styles.caption}>Atendidos</Text>
              <Text style={styles.value}>{served}</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.caption}>Nuevos</Text>
              <Text style={styles.value}>{fresh}</Text>
            </View>
            <View style={styles.metric}>
              <Text style={styles.caption}>Ganancia</Text>
              <Text style={styles.value}>{money(formatUsd(total))}</Text>
            </View>
          </View>
          <View style={styles.income}>
            <Text style={styles.caption}>COP entrado</Text>
            <Text style={styles.headline}>{money(`${formatCop(copEntered)} COP`)}</Text>
          </View>
          <View style={styles.income}>
            <Text style={styles.caption}>Ingresos sin cálculo de ganancia</Text>
            <Text style={styles.headline}>
              {receiptIncome.length === 0
                ? "—"
                : money(receiptIncome.map(([code, value]) => `${formatCop(value)} ${code}`).join(" · "))}
            </Text>
          </View>
          <View style={styles.highlight}>
            <Text style={styles.caption}>Más ganancia este mes</Text>
            {topClient ? (
              <ClientLine
                name={`${names.get(topClient[0]) ?? "Cliente"} · ${money(formatUsd(topClient[1]))}`}
                vip={byClient.get(topClient[0])?.vip}
              />
            ) : (
              <Text style={styles.headline}>—</Text>
            )}
            <Text style={styles.caption}>Mejor día</Text>
            <Text style={styles.headline}>{topDay ? `${topDay[0]} · ${money(formatUsd(topDay[1]))}` : "—"}</Text>
            <View style={styles.links}>
              {forceHide ? null : (
                <Button
                  label={blur ? "Mostrar cifras" : "Ocultar cifras"}
                  size="compact"
                  tone="plain"
                  icon={<Ionicons name={blur ? "eye-outline" : "eye-off-outline"} size={16} color={hig.blue} />}
                  onPress={() => void toggleBlur()}
                />
              )}
              {todayOnly ? null : (
                <Button
                  label="Sorteo"
                  size="compact"
                  tone="plain"
                  icon={<Ionicons name="gift-outline" size={16} color={hig.blue} />}
                  onPress={spin}
                />
              )}
            </View>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <SparkRank title={effectiveRange === "day" ? "Ganancia por hora" : "Ganancia por día"} data={trend} hidden={hidden} />
          <DonutChart title="Operaciones" data={kinds} />
          <BarChart title="Ganancia por método" data={bars} hidden={hidden} />
          {flags.length > 0 ? (
            <View style={styles.flags}>
              {flags.map((flag) => (
                <View key={flag.label} style={styles.flag}>
                  <Text style={styles.caption}>
                    {flag.label} · {flag.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {[...groups.entries()].map(([id, items]) => (
            <View key={id} style={styles.group}>
              <ClientLine name={names.get(id) ?? "Cliente"} vip={byClient.get(id)?.vip} />
              {items.map((row) => (
                <Text key={row.id} style={[listRow, styles.caption]}>
                  {row.kind === "profit" ? "Ganancia" : "Comprobante"} {row.transactionId || row.amount}{" "}
                  {row.profitUsd == null ? "" : money(formatUsd(row.profitUsd))}
                  {row.tag ? ` · ${row.tag}` : ""}
                </Text>
              ))}
            </View>
          ))}
          <Sheet visible={raffleOpen} onDismiss={() => setRaffleOpen(false)} title="Cupón ganador">
            <Text style={styles.headline}>{winner}</Text>
            <Text style={styles.caption}>Un cupón por envío del mes. Recarga gratuita.</Text>
          </Sheet>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", gap: 10, marginBottom: 8, flexWrap: "wrap" },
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
  metrics: { flexDirection: "row", gap: 8 },
  metric: {
    flex: 1,
    backgroundColor: hig.cell,
    borderRadius: 14,
    minHeight: 76,
    padding: 12,
    justifyContent: "center",
  },
  income: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, marginTop: 8, gap: 4 },
  highlight: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, marginTop: 8, gap: 4 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  caption: type.footnote,
  headline: type.headline,
  value: { ...type.title2, marginTop: 2 },
  error: { ...type.footnote, color: hig.red, marginTop: 12 },
  group: { backgroundColor: hig.cell, borderRadius: 14, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 4, marginTop: 8 },
  flags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  flag: {
    backgroundColor: hig.cell,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 36,
    justifyContent: "center",
  },
  page: { paddingBottom: 24 },
  fill: { flex: 1 },
});

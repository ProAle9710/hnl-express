import { useEffect, useMemo, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabScreenProps } from "@react-navigation/bottom-tabs";

import { useSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { ClientSelect } from "@/components/ClientSelect";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { Select } from "@/components/Select";
import { PAY_METHODS, RATE_OPTIONS, STATUS_TAGS } from "@/data/catalog";
import { createTransaction, listTransactions, updateTransaction, type Operacion, type TxRecord } from "@/data/records";
import { formatUsd, maskAmount, parseAmount, roundGain } from "@/money";
import { amountError, idError, keepId, keepMoney, keepRate, rateError } from "@/data/validate";
import type { TabParamList } from "@/navigation/types";
import { hig, type } from "@/theme";

type Props = BottomTabScreenProps<TabParamList, "Ganancias">;

type Line = {
  key: string;
  montoCliente: string;
  valorCop: string;
  pagoCliente: string;
  costoReal: string;
  payMethod: string;
  tasa: string;
  tasaCustom: string;
};

const tagOptions = [{ id: "", label: "Sin etiqueta" }, ...STATUS_TAGS.map((tag) => ({ id: tag, label: tag }))];

function blankLine(): Line {
  return {
    key: `${Date.now()}-${Math.random()}`,
    montoCliente: "",
    valorCop: "",
    pagoCliente: "",
    costoReal: "",
    payMethod: PAY_METHODS[0].id,
    tasa: "",
    tasaCustom: "",
  };
}

function lineGain(line: Line): number | null {
  const montoCliente = parseAmount(line.montoCliente);
  const valorCop = parseAmount(line.valorCop);
  const pagoCliente = parseAmount(line.pagoCliente);
  const costoReal = parseAmount(line.costoReal);
  if (montoCliente == null || valorCop == null || pagoCliente == null || costoReal == null) return null;
  if (valorCop === 0 || costoReal === 0) return null;
  return roundGain(montoCliente / valorCop - pagoCliente / costoReal);
}

function moneyField(value: number | null): string {
  if (value == null) return "";
  return maskAmount(String(value));
}

function lineFromOp(op: Operacion): Line {
  const raw = op.tasa.trim();
  const known = RATE_OPTIONS.some((option) => option.id === raw && option.id !== "");
  const tasa = known ? raw : raw ? "custom" : "";
  return {
    key: `${Date.now()}-${Math.random()}`,
    montoCliente: moneyField(op.montoCliente),
    valorCop: moneyField(op.valorCop),
    pagoCliente: moneyField(op.pagoCliente),
    costoReal: moneyField(op.costoReal),
    payMethod: op.payMethod || PAY_METHODS[0].id,
    tasa,
    tasaCustom: tasa === "custom" ? raw : "",
  };
}

function prefillFromReceipt(amount: string, currency: string): Line {
  const value = maskAmount(amount);
  const cop = currency.trim().toUpperCase() === "COP";
  return {
    ...blankLine(),
    montoCliente: cop ? value : "",
    pagoCliente: cop ? "" : value,
  };
}

function suggestedRate(line: Line): string {
  const montoCliente = parseAmount(line.montoCliente);
  const valorCop = parseAmount(line.valorCop);
  if (montoCliente == null || valorCop == null || valorCop === 0) return "";
  const usd = montoCliente / valorCop;
  if (usd >= 150 || montoCliente >= 1_000_000) return "6%";
  if (usd >= 100) return "8%";
  return "";
}

export function ProfitScreen({ route, navigation }: Props) {
  const { clientId, setClientId, staff } = useSession();
  const canEdit = staff?.perms.profit === "edit";
  const hideAmounts = staff?.perms.hideAmounts === true;
  const prefill = route.params;
  const receiptId = prefill?.receiptId;
  const fromReceipt = Boolean(receiptId);
  const [linked, setLinked] = useState<TxRecord | null>(null);
  const [lines, setLines] = useState<Line[]>([blankLine()]);
  const [tag, setTag] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [wantSave, setWantSave] = useState(false);

  useEffect(() => {
    setWantSave(false);
    if (!receiptId) {
      setLinked(null);
      if (!prefill?.charged && !prefill?.transactionId) return;
      setLines([prefillFromReceipt(prefill.charged ?? "", prefill.currency ?? "")]);
      if (prefill.transactionId) setTransactionId(prefill.transactionId);
      return;
    }
    let active = true;
    listTransactions(prefill?.clientId)
      .then((rows) => {
        if (!active) return;
        const row = rows.find((item) => item.id === receiptId);
        if (!row || row.kind !== "receipt") {
          setMessage("Comprobante no encontrado.");
          return;
        }
        setLinked(row);
        setClientId(row.clientId);
        setTransactionId(row.transactionId);
        setTag(row.tag);
        if (row.operaciones.length > 0) {
          setLines(row.operaciones.map(lineFromOp));
        } else {
          setLines([prefillFromReceipt(row.amount || prefill?.charged || "", row.currency || prefill?.currency || "")]);
        }
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setMessage(cause instanceof Error ? cause.message : "No se pudo abrir el comprobante.");
      });
    return () => {
      active = false;
    };
  }, [receiptId, prefill?.clientId, prefill?.charged, prefill?.transactionId, setClientId]);

  const gains = useMemo(() => lines.map(lineGain), [lines]);
  const complete = gains.every((item) => item != null);
  const profit = complete ? roundGain(gains.reduce((sum, item) => sum + (item ?? 0), 0)) : null;
  const ratesOk = lines.every((line) => line.tasa !== "custom" || !rateError(line.tasaCustom));
  const ready = clientId != null && profit != null && !idError(transactionId) && ratesOk;
  const showRegister = fromReceipt || wantSave;
  const shownProfit = profit == null ? "—" : hideAmounts ? "••••" : formatUsd(profit);

  function patch(key: string, partial: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...partial } : line)));
  }

  function removeLine(key: string) {
    setLines((current) => (current.length < 2 ? current : current.filter((line) => line.key !== key)));
  }

  function resetCalc() {
    setLines([blankLine()]);
    setTag("");
    setTransactionId("");
    setMessage("");
    setWantSave(false);
    setLinked(null);
  }

  async function persist() {
    if (!canEdit || !ready || !clientId || profit == null) return;
    const operaciones: Operacion[] = lines.map((line) => ({
      montoCliente: parseAmount(line.montoCliente),
      valorCop: parseAmount(line.valorCop),
      pagoCliente: parseAmount(line.pagoCliente),
      costoReal: parseAmount(line.costoReal),
      payMethod: line.payMethod,
      tasa: line.tasa === "custom" ? line.tasaCustom.trim() : line.tasa,
    }));
    const first = operaciones[0];
    const payload = {
      clientId,
      transactionId: linked ? linked.transactionId : transactionId.trim(),
      charged: first?.montoCliente ?? null,
      cost: first?.costoReal ?? null,
      usdRate: first?.valorCop ?? null,
      profitUsd: profit,
      payMethod: first?.payMethod ?? "",
      unitCost: first?.costoReal ?? null,
      unitCostCurrency: "COP",
      volumeBand: "",
      tag,
      operaciones,
    };
    setBusy(true);
    try {
      if (linked) {
        await updateTransaction(linked.id, {
          ...payload,
          kind: "receipt",
          destinationAccount: linked.destinationAccount,
          amount: linked.amount,
          currency: linked.currency,
        });
      } else {
        await createTransaction({
          ...payload,
          kind: "profit",
          destinationAccount: "",
          amount: String(first?.montoCliente ?? ""),
          currency: "COP",
        });
      }
      setMessage("Operación guardada.");
      const backTo = linked?.clientId;
      navigation.setParams({
        receiptId: undefined,
        clientId: undefined,
        charged: undefined,
        currency: undefined,
        transactionId: undefined,
      });
      if (backTo) {
        navigation.navigate("Clientes", { screen: "Detalle", params: { clientId: backTo } });
      } else {
        resetCalc();
        navigation.navigate("Panel");
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "No se pudo guardar.";
      if (Platform.OS === "web") window.alert(text);
      else Alert.alert("Ganancias", text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={fromReceipt ? "Ganancia" : "Calculadora"}
      subtitle={
        fromReceipt
          ? `Comprobante ${linked?.transactionId || transactionId || linked?.id.slice(0, 8) || ""}`
          : "Simula el margen. Registrar es opcional."
      }
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.display}>
          <Text style={styles.displayCaption}>Ganancia</Text>
          <Text style={styles.displayValue}>{shownProfit}</Text>
          <Text style={styles.displayFormula}>(monto COP / valor COP) − (pago / costo real)</Text>
        </View>
        {fromReceipt ? <ClientSelect clientId={clientId} onChange={setClientId} /> : null}
        {lines.map((line, index) => {
          const gain = gains[index];
          const hint = suggestedRate(line);
          return (
            <View key={line.key} style={styles.block}>
              <View style={styles.lineHead}>
                <Text style={styles.caption}>{lines.length > 1 ? `Operación ${index + 1}` : "Operación"}</Text>
                <Text style={styles.tape}>{gain == null ? "—" : hideAmounts ? "••••" : formatUsd(gain)}</Text>
              </View>
              <Select
                label="Pago"
                value={line.payMethod}
                options={PAY_METHODS}
                onChange={(id) => patch(line.key, { payMethod: id })}
              />
              <View style={styles.pair}>
                <View style={styles.half}>
                  <Field
                    label="Monto cliente COP"
                    value={line.montoCliente}
                    keyboardType="decimal-pad"
                    placeholder="1,000.00"
                    onChangeText={(montoCliente) => patch(line.key, { montoCliente })}
                    filter={keepMoney}
                    error={line.montoCliente ? amountError(line.montoCliente) : ""}
                  />
                </View>
                <View style={styles.half}>
                  <Field
                    label="Valor COP"
                    value={line.valorCop}
                    keyboardType="decimal-pad"
                    placeholder="3,170.00"
                    onChangeText={(valorCop) => patch(line.key, { valorCop })}
                    filter={keepMoney}
                    error={line.valorCop ? amountError(line.valorCop, "Valor inválido.") : ""}
                  />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.half}>
                  <Field
                    label="Pago al cliente"
                    value={line.pagoCliente}
                    keyboardType="decimal-pad"
                    onChangeText={(pagoCliente) => patch(line.key, { pagoCliente })}
                    filter={keepMoney}
                    error={line.pagoCliente ? amountError(line.pagoCliente, "Pago inválido.") : ""}
                  />
                </View>
                <View style={styles.half}>
                  <Field
                    label="Costo real"
                    value={line.costoReal}
                    keyboardType="decimal-pad"
                    onChangeText={(costoReal) => patch(line.key, { costoReal })}
                    filter={keepMoney}
                    error={line.costoReal ? amountError(line.costoReal, "Costo inválido.") : ""}
                  />
                </View>
              </View>
              <Select
                label="Tasa"
                value={line.tasa}
                options={RATE_OPTIONS}
                onChange={(tasa) => patch(line.key, { tasa })}
              />
              {hint ? <Text style={styles.caption}>Sugerida {hint}. No cambia la fórmula.</Text> : null}
              {line.tasa === "custom" ? (
                <Field
                  label="Tasa personalizada"
                  value={line.tasaCustom}
                  onChangeText={(tasaCustom) => patch(line.key, { tasaCustom })}
                  filter={keepRate}
                  error={line.tasaCustom ? rateError(line.tasaCustom) : ""}
                />
              ) : null}
              {canEdit && lines.length > 1 ? (
                <Button
                  label="Quitar operación"
                  size="compact"
                  tone="danger"
                  icon={<Ionicons name="remove-circle-outline" size={16} color={hig.red} />}
                  onPress={() => removeLine(line.key)}
                />
              ) : null}
            </View>
          );
        })}
        <View style={styles.actions}>
          {canEdit ? (
            <View style={styles.action}>
              <Button
                label="Añadir otra"
                size="compact"
                tone="plain"
                icon={<Ionicons name="add-circle-outline" size={16} color={hig.blue} />}
                onPress={() => setLines((current) => [...current, blankLine()])}
              />
            </View>
          ) : null}
          {!fromReceipt && canEdit ? (
            <View style={styles.action}>
              <Button
                label="Limpiar"
                size="compact"
                tone="plain"
                icon={<Ionicons name="backspace-outline" size={16} color={hig.blue} />}
                onPress={resetCalc}
              />
            </View>
          ) : null}
        </View>
        {showRegister ? (
          <View style={styles.register}>
            {fromReceipt ? null : <ClientSelect clientId={clientId} onChange={setClientId} />}
            <Select label="Etiqueta" value={tag} options={tagOptions} onChange={setTag} />
            {linked ? (
              <View style={styles.idLock}>
                <Text style={styles.caption}>ID</Text>
                <Text style={styles.lockId}>{linked.transactionId || "—"}</Text>
              </View>
            ) : (
              <Field
                label="ID"
                value={transactionId}
                onChangeText={setTransactionId}
                filter={keepId}
                error={transactionId ? idError(transactionId) : ""}
              />
            )}
            {message ? <Text style={styles.note}>{message}</Text> : null}
            <Button
              label={linked ? (linked.profitUsd == null ? "Guardar ganancia" : "Actualizar ganancia") : "Registrar simulación"}
              disabled={!canEdit || !ready || busy}
              loading={busy}
              icon={<Ionicons name="save-outline" size={20} color={hig.navy} />}
              onPress={() => void persist()}
            />
          </View>
        ) : (
          <Button
            label="Registrar esta simulación"
            disabled={!canEdit || profit == null || busy}
            tone="plain"
            icon={<Ionicons name="save-outline" size={20} color={hig.blue} />}
            onPress={() => setWantSave(true)}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 0, paddingBottom: 32 },
  display: {
    backgroundColor: hig.blue,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  displayCaption: { ...type.footnote, color: hig.cell },
  displayValue: { ...type.largeTitle, color: hig.yellow, marginTop: 4 },
  displayFormula: { ...type.caption, color: hig.cell, marginTop: 6 },
  block: {
    backgroundColor: hig.cell,
    borderRadius: 14,
    paddingBottom: 8,
    marginBottom: 10,
  },
  lineHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  tape: { ...type.headline, color: hig.blue },
  pair: { flexDirection: "row", gap: 8 },
  half: { flex: 1 },
  caption: { ...type.footnote, paddingHorizontal: 4 },
  actions: { flexDirection: "row", gap: 16, marginTop: 16, marginBottom: 16 },
  action: { flex: 1 },
  register: { marginTop: 0, gap: 8 },
  note: { ...type.footnote, marginBottom: 8 },
  idLock: { backgroundColor: hig.cell, borderRadius: 14, padding: 12, marginTop: 8, marginBottom: 8 },
  lockId: type.title2,
});

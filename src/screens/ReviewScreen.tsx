import { useEffect, useMemo, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";

import { useSession } from "@/auth/session";
import { Ionicons } from "@expo/vector-icons";
import { Button } from "@/components/Button";
import { ClientSelect } from "@/components/ClientSelect";
import { Field } from "@/components/Field";
import { Screen } from "@/components/Screen";
import { Select } from "@/components/Select";
import { currencyChoices, listCurrencies, type CurrencyRecord } from "@/data/currencies";
import { createTransaction } from "@/data/records";
import { parseAmount } from "@/money";
import {
  accountError,
  amountError,
  currencyError,
  idError,
  keepAccount,
  keepId,
  keepMoney,
} from "@/data/validate";
import type { ReceiptStackParamList, TabParamList } from "@/navigation/types";
import { copyReceiptLink, shareReceipt } from "@/receipt/exportReceipt";
import { hig, type } from "@/theme";
import type { ReceiptDraft } from "@/types";
import { extractReceipt, VisionConfigError } from "@/vision/extract";

type Props = NativeStackScreenProps<ReceiptStackParamList, "Revision">;

const empty: ReceiptDraft = {
  destinationAccount: "",
  amount: "",
  currency: "USD",
  transactionId: "",
};

export function ReviewScreen({ route, navigation }: Props) {
  const { clientId, setClientId, staff } = useSession();
  const canEmit = staff?.perms.receipts === "create";
  const tabNavigation = useNavigation<BottomTabNavigationProp<TabParamList>>();
  const [draft, setDraft] = useState<ReceiptDraft>(empty);
  const [status, setStatus] = useState("Leyendo comprobante…");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ id: string; shareKey: string } | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyRecord[]>([]);

  useEffect(() => {
    listCurrencies()
      .then(setCurrencies)
      .catch(() => setCurrencies([]));
  }, []);

  useEffect(() => {
    let active = true;
    extractReceipt(route.params.imageBase64, route.params.mimeType)
      .then((next) => {
        if (!active) return;
        setDraft(next);
        setStatus("Revisa y elige el cliente.");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus(
          error instanceof VisionConfigError
            ? "Visión sin configurar. Completa los campos a mano."
            : error instanceof Error
              ? error.message
              : "No se pudo extraer el comprobante.",
        );
      });
    return () => {
      active = false;
    };
  }, [route.params.imageBase64, route.params.mimeType]);

  const errors = useMemo(() => {
    return {
      destinationAccount: accountError(draft.destinationAccount),
      amount: amountError(draft.amount),
      currency: currencyError(draft.currency),
      transactionId: idError(draft.transactionId, true),
    };
  }, [draft]);

  const valid = Object.values(errors).every((item) => item === "") && clientId != null;

  function patch(partial: Partial<ReceiptDraft>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function goProfit(receiptId: string, amount: string, currency: string, transactionId: string) {
    tabNavigation.navigate("Ganancias", {
      receiptId,
      clientId: clientId ?? undefined,
      charged: amount,
      currency,
      transactionId,
    });
  }

  async function ensureReceipt(): Promise<{ id: string; shareKey: string; draft: ReceiptDraft } | null> {
    if (!valid || !clientId) return null;
    const normalized: ReceiptDraft = {
      ...draft,
      destinationAccount: draft.destinationAccount.trim(),
      amount: String(parseAmount(draft.amount)),
      currency: draft.currency.trim().toUpperCase(),
      transactionId: draft.transactionId.trim(),
    };
    if (issued) return { ...issued, draft: normalized };
    const created = await createTransaction({
      clientId,
      kind: "receipt",
      destinationAccount: normalized.destinationAccount,
      amount: normalized.amount,
      currency: normalized.currency,
      transactionId: normalized.transactionId,
      charged: null,
      cost: null,
      usdRate: null,
      profitUsd: null,
      payMethod: "",
      unitCost: null,
      unitCostCurrency: "",
      volumeBand: "",
      tag: "",
      operaciones: [],
    });
    if (!created.shareKey) throw new Error("No se pudo crear el enlace del comprobante.");
    const next = { id: created.id, shareKey: created.shareKey };
    setIssued(next);
    return { ...next, draft: normalized };
  }

  async function publish(mode: "whatsapp" | "copy" | "profit") {
    if (!valid) return;
    setBusy(true);
    try {
      const row = await ensureReceipt();
      if (!row) return;
      if (mode === "copy") {
        await copyReceiptLink(row.shareKey);
        setStatus("Enlace copiado.");
      } else if (mode === "whatsapp") {
        await shareReceipt(row.shareKey);
      }
      goProfit(row.id, row.draft.amount, row.draft.currency, row.draft.transactionId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo generar el comprobante.";
      if (Platform.OS === "web") window.alert(message);
      else Alert.alert("Comprobante", message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Datos" subtitle={status} onBack={() => navigation.goBack()}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <ClientSelect clientId={clientId} onChange={setClientId} />
        <Field
          label="Cuenta destino"
          value={draft.destinationAccount}
          onChangeText={(destinationAccount) => patch({ destinationAccount })}
          filter={keepAccount}
          error={draft.destinationAccount ? errors.destinationAccount : ""}
        />
        <View style={styles.money}>
          <View style={styles.moneyField}>
            <Field
              label="Monto"
              value={draft.amount}
              keyboardType="decimal-pad"
              onChangeText={(amount) => patch({ amount })}
              filter={keepMoney}
              error={draft.amount ? errors.amount : ""}
            />
          </View>
          <Select
            inline
            label="Moneda"
            value={draft.currency}
            options={currencyChoices(currencies, [draft.currency])}
            onChange={(currency) => patch({ currency })}
          />
        </View>
        <Field
          label="ID"
          value={draft.transactionId}
          onChangeText={(transactionId) => patch({ transactionId })}
          filter={keepId}
          error={draft.transactionId ? errors.transactionId : ""}
        />
        {!canEmit ? <Text style={styles.note}>Tu rol solo puede ver el formulario.</Text> : null}
        {!valid && canEmit ? <Text style={styles.note}>Completa los datos para emitir.</Text> : null}
        <View style={styles.actions}>
          <View style={styles.action}>
            <Button
              label="WhatsApp"
              disabled={!canEmit || !valid || busy}
              loading={busy}
              icon={<Ionicons name="logo-whatsapp" size={22} color={hig.navy} />}
              onPress={() => void publish("whatsapp")}
            />
          </View>
          <View style={styles.action}>
            <Button
              label="Copiar enlace"
              tone="plain"
              disabled={!canEmit || !valid || busy}
              icon={<Ionicons name="link-outline" size={20} color={hig.blue} />}
              onPress={() => void publish("copy")}
            />
          </View>
        </View>
        <Button
          label="Registrar ganancia"
          disabled={!canEmit || !valid || busy}
          icon={<Ionicons name="cash-outline" size={20} color={hig.navy} />}
          onPress={() => void publish("profit")}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: 32,
  },
  money: { flexDirection: "row", alignItems: "flex-start", paddingRight: 8 },
  moneyField: { flex: 1, minWidth: 0 },
  note: {
    ...type.footnote,
    marginVertical: 8,
  },
  actions: { flexDirection: "row", gap: 16, marginTop: 8, marginBottom: 12 },
  action: { flex: 1 },
});

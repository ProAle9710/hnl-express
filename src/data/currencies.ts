import { api } from "@/data/api";
import { isoCurrencies } from "@/data/isoCurrencies";

export type CurrencyRecord = {
  id: string;
  code: string;
  name: string;
};

export async function listCurrencies(): Promise<CurrencyRecord[]> {
  const rows = await api<unknown[]>("/api/currencies");
  return rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("Moneda dañada.");
    const item = row as Record<string, unknown>;
    if (typeof item.code !== "string") throw new Error("Moneda dañada.");
    return { id: typeof item.id === "string" ? item.id : item.code, code: item.code, name: typeof item.name === "string" ? item.name : item.code };
  });
}

export async function createCurrency(input: { code: string; name: string }): Promise<void> {
  await api("/api/currencies", { method: "POST", body: JSON.stringify(input) });
}

export async function updateCurrency(id: string, input: { name: string }): Promise<void> {
  await api(`/api/currencies/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function removeCurrency(id: string): Promise<void> {
  await api(`/api/currencies/${id}`, { method: "DELETE" });
}

export function currencyFlag(code: string): string {
  return isoCurrencies.find((row) => row.code === code.trim().toUpperCase())?.flag ?? "";
}

export function flagImage(flag: string): string {
  const chars = [...flag];
  if (chars.length < 2) return "";
  const code = chars
    .slice(0, 2)
    .map((char) => String.fromCharCode((char.codePointAt(0) ?? 0) - 127397))
    .join("")
    .toLowerCase();
  if (!/^[a-z]{2}$/.test(code)) return "";
  return `https://flagcdn.com/w40/${code}.png`;
}

export function currencyChoices(rows: CurrencyRecord[], used: string[]) {
  const known = new Set(rows.map((row) => row.code));
  const historical = [...new Set(used.map((code) => code.trim().toUpperCase()).filter((code) => code && !known.has(code)))];
  return [
    ...rows.map((row) => {
      const name = row.name ? `${row.code} · ${row.name}` : row.code;
      return { id: row.code, label: row.code, detail: name, flag: flagImage(currencyFlag(row.code)) };
    }),
    ...historical.map((code) => ({ id: code, label: code, detail: `${code} · histórica` })),
  ];
}

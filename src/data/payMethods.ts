import { api } from "@/data/api";

export type PayMethodRecord = {
  id: string;
  name: string;
  flag: string;
};

export function payFlag(flag: string): string {
  if (!/^[A-Za-z]{2}$/.test(flag)) return "";
  return `https://flagcdn.com/w40/${flag.toLowerCase()}.png`;
}

export async function listPayMethods(): Promise<PayMethodRecord[]> {
  const rows = await api<unknown[]>("/api/pay-methods");
  return rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("Tipo de pago dañado.");
    const item = row as Record<string, unknown>;
    if (typeof item.name !== "string") throw new Error("Tipo de pago dañado.");
    return {
      id: typeof item.id === "string" ? item.id : item.name,
      name: item.name,
      flag: typeof item.flag === "string" ? item.flag : "",
    };
  });
}

export async function createPayMethod(input: { name: string }): Promise<void> {
  await api("/api/pay-methods", { method: "POST", body: JSON.stringify(input) });
}

export async function updatePayMethod(id: string, input: { name: string }): Promise<void> {
  await api(`/api/pay-methods/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function removePayMethod(id: string): Promise<void> {
  await api(`/api/pay-methods/${encodeURIComponent(id)}`, { method: "DELETE" });
}

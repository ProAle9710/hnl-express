import { api } from "@/data/api";
import { maskAmount } from "@/money";
import type { ReceiptDraft } from "@/types";

export class VisionConfigError extends Error {
  constructor() {
    super("No se pudo leer el comprobante. Completa los campos a mano.");
    this.name = "VisionConfigError";
  }
}

type VisionPayload = {
  destinationAccount: string;
  amount: string;
  currency: string;
  transactionId: string;
};

function isPayload(value: unknown): value is VisionPayload {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.destinationAccount === "string" &&
    typeof row.amount === "string" &&
    typeof row.currency === "string" &&
    typeof row.transactionId === "string"
  );
}

export async function extractReceipt(imageBase64: string, mimeType: string): Promise<ReceiptDraft> {
  const body = await api<unknown>("/api/receipts/extract", {
    method: "POST",
    body: JSON.stringify({ imageBase64, mimeType }),
  });
  if (!isPayload(body)) throw new VisionConfigError();
  return {
    destinationAccount: body.destinationAccount,
    amount: maskAmount(body.amount),
    currency: body.currency.toUpperCase(),
    transactionId: body.transactionId,
  };
}

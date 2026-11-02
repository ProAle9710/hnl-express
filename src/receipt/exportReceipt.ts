import { Linking, Platform } from "react-native";

export function publicReceiptUrl(shareKey: string): string {
  const env = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, "") ?? "";
  const base = Platform.OS === "web" ? window.location.origin : env;
  return `${base}/r/${shareKey}`;
}

function message(shareKey: string): string {
  return `Comprobante HN Xpress\n${publicReceiptUrl(shareKey)}`;
}

export async function copyReceiptLink(shareKey: string): Promise<void> {
  const url = publicReceiptUrl(shareKey);
  if (Platform.OS === "web") {
    await navigator.clipboard.writeText(url);
    return;
  }
  throw new Error("Copia no disponible en este dispositivo.");
}

export async function shareReceipt(shareKey: string): Promise<void> {
  const text = message(shareKey);
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (Platform.OS === "web") {
    const popup = window.open(url, "_blank", "noopener,noreferrer");
    if (!popup) window.location.assign(url);
    return;
  }
  const app = `whatsapp://send?text=${encodeURIComponent(text)}`;
  const canApp = await Linking.canOpenURL(app);
  await Linking.openURL(canApp ? app : url);
}

export function readShareKey(): string | null {
  if (Platform.OS !== "web") return null;
  const path = window.location.pathname.match(/^\/r\/([a-f0-9]{32})$/i);
  if (path?.[1]) return path[1].toLowerCase();
  const query = new URLSearchParams(window.location.search).get("r");
  return query && /^[a-f0-9]{32}$/i.test(query) ? query.toLowerCase() : null;
}

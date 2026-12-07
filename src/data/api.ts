import { Platform } from "react-native";

import { auth } from "@/firebase/client";

export function apiBase(): string {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const origin = window.location.origin.replace(/\/$/, "");
    const metro = /:(8081|8082|19006)$/.test(origin);
    if (!metro) return origin;
  }
  const value = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!value) throw new Error("Falta EXPO_PUBLIC_API_URL.");
  return value.replace(/\/$/, "");
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sesión no iniciada.");
  const token = await user.getIdToken();
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...init?.headers,
      },
    });
  } catch {
    throw new Error("No hay conexión con el servidor.");
  }
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  let body: unknown = null;
  if (raw) {
    try {
      body = JSON.parse(raw) as unknown;
    } catch {
      throw new Error("El servidor no respondió JSON.");
    }
  }
  if (!response.ok) {
    const message =
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : `Error ${response.status}`;
    throw new Error(message);
  }
  return body as T;
}

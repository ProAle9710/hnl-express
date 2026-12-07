import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";

import { FULL_PERMS, parsePerms, type Perms } from "@/auth/perms";
import { api } from "@/data/api";
import { auth } from "@/firebase/client";

export type StaffProfile = {
  email: string;
  role: string;
  active: boolean;
  perms: Perms;
};

type SessionValue = {
  ready: boolean;
  user: User | null;
  staff: StaffProfile | null;
  error: string;
  demo: boolean;
  clientId: string | null;
  setClientId: (id: string | null) => void;
};

const SessionContext = createContext<SessionValue | null>(null);

function isStaff(value: unknown): value is StaffProfile {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  if (typeof row.email !== "string" || typeof row.role !== "string" || row.active !== true) return false;
  return true;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);

  useEffect(() => {
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      if (!next) {
        setStaff(null);
        setDemo(false);
        setError("");
        setReady(true);
        return;
      }
      setReady(false);
      api<unknown>("/api/me")
        .then((data) => {
          if (!isStaff(data)) {
            setStaff(null);
            return;
          }
          setStaff({
            email: data.email,
            role: data.role,
            active: true,
            perms: data.role === "admin" ? FULL_PERMS : parsePerms("perms" in data ? data.perms : undefined),
          });
          setDemo(false);
          setError("");
        })
        .catch((cause: unknown) => {
          const message = cause instanceof Error ? cause.message : "No se pudo verificar el acceso.";
          if (message.toLowerCase().includes("cuota")) {
            setStaff({
              email: next.email ?? "demo",
              role: "admin",
              active: true,
              perms: FULL_PERMS,
            });
            setDemo(true);
            setError("");
            return;
          }
          setDemo(false);
          setStaff(null);
          setError(message);
        })
        .finally(() => setReady(true));
    });
  }, []);

  const value = useMemo(
    () => ({ ready, user, staff, error, demo, clientId, setClientId }),
    [ready, user, staff, error, demo, clientId],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Sesión no disponible.");
  return value;
}

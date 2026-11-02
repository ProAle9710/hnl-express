import { api } from "@/data/api";

export type StaffRecord = {
  uid: string;
  email: string;
  role: string;
  active: boolean;
};

export async function listStaff(): Promise<StaffRecord[]> {
  const rows = await api<unknown[]>("/api/staff");
  return rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("Usuario dañado.");
    const item = row as Record<string, unknown>;
    if (typeof item.uid !== "string" || typeof item.email !== "string" || typeof item.role !== "string") {
      throw new Error("Usuario dañado.");
    }
    return {
      uid: item.uid,
      email: item.email,
      role: item.role,
      active: item.active === true,
    };
  });
}

export async function createStaff(input: { email: string; password: string; role: string }): Promise<void> {
  await api("/api/staff", { method: "POST", body: JSON.stringify(input) });
}

export async function patchStaff(uid: string, input: { role?: string; active?: boolean }): Promise<void> {
  await api(`/api/staff/${uid}`, { method: "PATCH", body: JSON.stringify(input) });
}

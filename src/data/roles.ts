import { parsePerms, type Perms } from "@/auth/perms";
import { api } from "@/data/api";

export type RoleRecord = {
  id: string;
  name: string;
  locked: boolean;
  perms: Perms;
};

export async function listRoles(): Promise<RoleRecord[]> {
  const rows = await api<unknown[]>("/api/roles");
  return rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("Rol dañado.");
    const item = row as Record<string, unknown>;
    if (typeof item.id !== "string" || typeof item.name !== "string") throw new Error("Rol dañado.");
    return {
      id: item.id,
      name: item.name,
      locked: item.locked === true,
      perms: parsePerms(item.perms),
    };
  });
}

export async function createRole(input: { name: string; perms: Perms }): Promise<void> {
  await api("/api/roles", { method: "POST", body: JSON.stringify(input) });
}

export async function updateRole(id: string, input: { name: string; perms: Perms }): Promise<void> {
  await api(`/api/roles/${id}`, { method: "PATCH", body: JSON.stringify(input) });
}

export async function disableRole(id: string): Promise<void> {
  await api(`/api/roles/${id}`, { method: "DELETE" });
}

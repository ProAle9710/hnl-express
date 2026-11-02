export const FULL_PERMS = {
  panel: "all",
  clients: "manage",
  receipts: "create",
  profit: "edit",
  staff: "manage",
  roles: "manage",
  hideAmounts: false,
};

export const OPERATOR_PERMS = {
  panel: "all",
  clients: "edit",
  receipts: "create",
  profit: "edit",
  staff: "off",
  roles: "off",
  hideAmounts: false,
};

export const VIEWER_PERMS = {
  panel: "today",
  clients: "view",
  receipts: "view",
  profit: "view",
  staff: "off",
  roles: "off",
  hideAmounts: true,
};

export const CASHIER_PERMS = {
  panel: "today",
  clients: "view",
  receipts: "create",
  profit: "off",
  staff: "off",
  roles: "off",
  hideAmounts: false,
};

export function parsePerms(value) {
  const row = value && typeof value === "object" ? value : {};
  const panel = row.panel === "off" || row.panel === "today" || row.panel === "all" ? row.panel : "off";
  const clients =
    row.clients === "off" || row.clients === "view" || row.clients === "edit" || row.clients === "manage"
      ? row.clients
      : "off";
  const receipts = row.receipts === "off" || row.receipts === "view" || row.receipts === "create" ? row.receipts : "off";
  const profit = row.profit === "off" || row.profit === "view" || row.profit === "edit" ? row.profit : "off";
  const staff = row.staff === "off" || row.staff === "view" || row.staff === "manage" ? row.staff : "off";
  const roles = row.roles === "off" || row.roles === "view" || row.roles === "manage" ? row.roles : "off";
  return {
    panel,
    clients,
    receipts,
    profit,
    staff,
    roles,
    hideAmounts: row.hideAmounts === true,
  };
}

export async function seedRoles(db) {
  const defaults = [
    { id: "admin", name: "Administrador", locked: true, perms: FULL_PERMS },
    { id: "operator", name: "Operador", locked: false, perms: OPERATOR_PERMS },
    { id: "viewer", name: "Solo lectura", locked: false, perms: VIEWER_PERMS },
    { id: "cashier", name: "Caja", locked: false, perms: CASHIER_PERMS },
  ];
  for (const role of defaults) {
    const ref = db.doc(`roles/${role.id}`);
    const snap = await ref.get();
    if (!snap.exists) {
      await ref.set({ ...role, active: true, createdAt: new Date().toISOString() });
      continue;
    }
    if (role.id === "admin") {
      await ref.set({ ...role, active: true }, { merge: true });
    }
  }
}

export async function permsForRole(db, roleId) {
  if (roleId === "admin") return FULL_PERMS;
  const snap = await db.doc(`roles/${roleId}`).get();
  if (!snap.exists) {
    return roleId === "operator" ? OPERATOR_PERMS : null;
  }
  const data = snap.data() ?? {};
  if (data.active === false) return null;
  return parsePerms(data.perms);
}

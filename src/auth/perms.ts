export type PanelAccess = "off" | "today" | "all";
export type ClientAccess = "off" | "view" | "edit" | "manage";
export type ReceiptAccess = "off" | "view" | "create";
export type ProfitAccess = "off" | "view" | "edit";
export type StaffAccess = "off" | "view" | "manage";
export type RoleAccess = "off" | "view" | "manage";

export type Perms = {
  panel: PanelAccess;
  clients: ClientAccess;
  receipts: ReceiptAccess;
  profit: ProfitAccess;
  staff: StaffAccess;
  roles: RoleAccess;
  hideAmounts: boolean;
};

export const FULL_PERMS: Perms = {
  panel: "all",
  clients: "manage",
  receipts: "create",
  profit: "edit",
  staff: "manage",
  roles: "manage",
  hideAmounts: false,
};

export const PANEL_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "today", label: "Solo el día" },
  { id: "all", label: "Todo el historial" },
];

export const CLIENT_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "view", label: "Solo ver" },
  { id: "edit", label: "Ver y editar" },
  { id: "manage", label: "Editar y desactivar" },
];

export const RECEIPT_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "view", label: "Solo ver" },
  { id: "create", label: "Emitir comprobantes" },
];

export const PROFIT_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "view", label: "Solo ver" },
  { id: "edit", label: "Registrar ganancia" },
];

export const STAFF_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "view", label: "Solo ver" },
  { id: "manage", label: "Crear y desactivar" },
];

export const ROLE_OPTIONS = [
  { id: "off", label: "Sin acceso" },
  { id: "view", label: "Solo ver" },
  { id: "manage", label: "Crear y editar roles" },
];

export const HIDE_OPTIONS = [
  { id: "0", label: "Mostrar montos" },
  { id: "1", label: "Ocultar montos" },
];

export function parsePerms(value: unknown): Perms {
  const row = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    panel: row.panel === "off" || row.panel === "today" || row.panel === "all" ? row.panel : "off",
    clients:
      row.clients === "off" || row.clients === "view" || row.clients === "edit" || row.clients === "manage"
        ? row.clients
        : "off",
    receipts: row.receipts === "off" || row.receipts === "view" || row.receipts === "create" ? row.receipts : "off",
    profit: row.profit === "off" || row.profit === "view" || row.profit === "edit" ? row.profit : "off",
    staff: row.staff === "off" || row.staff === "view" || row.staff === "manage" ? row.staff : "off",
    roles: row.roles === "off" || row.roles === "view" || row.roles === "manage" ? row.roles : "off",
    hideAmounts: row.hideAmounts === true,
  };
}

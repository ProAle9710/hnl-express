export const PAY_METHODS = [
  { id: "Tarjeta CUP", label: "Tarjeta CUP", flag: "CU" },
  { id: "Tarjeta USD", label: "Tarjeta USD", flag: "CU" },
  { id: "Efectivo (USD o CUP)", label: "Efectivo (USD o CUP)", flag: "CU" },
  { id: "Zelle", label: "Zelle", flag: "US" },
  { id: "Real", label: "Real", flag: "BR" },
  { id: "Mixto", label: "Mixto", flag: "MIX" },
  { id: "Recarga celular", label: "Recarga celular", flag: "CU" },
] as const;

export const RATE_OPTIONS = [
  { id: "", label: "Sin tasa" },
  { id: "8", label: "8%" },
  { id: "6", label: "6%" },
  { id: "custom", label: "Personalizada" },
] as const;

export const STATUS_TAGS = ["Pago pendiente", "Seguimiento", "Negocio finalizado", "Deuda"] as const;

export const VOLUME_BANDS = [
  { id: "", label: "Sin rango" },
  { id: "lt75", label: "Menos de 75 USD" },
  { id: "75_150", label: "75 a 150 USD" },
  { id: "gt150", label: "Más de 150 USD" },
  { id: "cop1m", label: "1 millón de pesos+" },
] as const;

export type PayMethodId = (typeof PAY_METHODS)[number]["id"];

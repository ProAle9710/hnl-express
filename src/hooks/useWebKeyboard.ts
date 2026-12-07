import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

// Teclado en la versión web móvil (Safari iOS y Chrome Android).
//
// Safari iOS no soporta `interactive-widget` ni `navigator.virtualKeyboard`:
// al abrir el teclado encoge el *visual viewport* y lo desplaza (offsetTop)
// para mostrar el campo. Antes la app medía eso a medias y el formulario
// quedaba debajo del teclado, la cabecera se encogía y no volvía a su tamaño.
//
// Ahora el <body> (fijo) se pega siempre al área visible: misma altura y
// posición que el visual viewport. Todo lo que hay dentro, incluidos los
// sheets, queda encima del teclado sin cálculos extra en cada pantalla.

type Snapshot = {
  /** Alto que tapa el teclado (0 si está cerrado). */
  keyboard: number;
  /** Alto visible sin teclado; estable mientras el teclado está abierto. */
  rest: number;
  /** Alto visible ahora mismo. */
  visible: number;
};

const EMPTY: Snapshot = { keyboard: 0, rest: 0, visible: 0 };
const MOBILE_MAX = 719;
const KEYBOARD_MIN = 120;

let snapshot: Snapshot = EMPTY;
let started = false;
let restWidth = 0;
const listeners = new Set<() => void>();

function typing(): boolean {
  const active = document.activeElement;
  return (
    active instanceof HTMLTextAreaElement ||
    (active instanceof HTMLInputElement && !["button", "checkbox", "radio", "submit", "file"].includes(active.type))
  );
}

function mobile(): boolean {
  return window.innerWidth <= MOBILE_MAX;
}

function pinBody(top: number, height: number | null) {
  const body = document.body.style;
  if (height == null) {
    body.top = "";
    body.bottom = "";
    body.height = "";
    return;
  }
  body.top = `${Math.round(top)}px`;
  body.bottom = "auto";
  body.height = `${Math.round(height)}px`;
}

function update() {
  const viewport = window.visualViewport;
  const visible = viewport?.height ?? window.innerHeight;
  const offset = viewport?.offsetTop ?? 0;
  const width = window.innerWidth;

  let rest = snapshot.rest;
  if (width !== restWidth || !rest) {
    // Cambió la orientación o es la primera medida.
    rest = visible;
    restWidth = width;
  }
  const open = typing() && rest - visible > KEYBOARD_MIN;
  if (!open) rest = visible;
  const keyboard = open ? Math.round(rest - visible) : 0;

  if (mobile()) {
    pinBody(offset, visible);
    if (!open && offset !== 0) window.scrollTo(0, 0);
  } else {
    pinBody(0, null);
  }

  if (keyboard === snapshot.keyboard && rest === snapshot.rest && visible === snapshot.visible) return;
  snapshot = { keyboard, rest, visible };
  for (const listener of listeners) listener();
}

function start() {
  if (started || Platform.OS !== "web" || typeof window === "undefined") return;
  started = true;
  const viewport = window.visualViewport;
  const later = () => window.setTimeout(update, 60);
  viewport?.addEventListener("resize", update);
  viewport?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  window.addEventListener("orientationchange", later);
  document.addEventListener("focusin", later);
  document.addEventListener("focusout", later);
  update();
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function current() {
  return snapshot;
}

function server() {
  return EMPTY;
}

export function useWebViewport(): Snapshot {
  return useSyncExternalStore(subscribe, current, server);
}

/** Alto del teclado en web (0 en nativo o si está cerrado). */
export function useWebKeyboard(): number {
  return useWebViewport().keyboard;
}

import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

// Teclado en la versión web móvil (Safari iOS y Chrome Android).
//
// Safari iOS no soporta `interactive-widget` ni `navigator.virtualKeyboard`:
// al abrir el teclado encoge el *visual viewport* y lo desplaza (offsetTop)
// para mostrar el campo. Antes la app medía eso a medias y el formulario
// quedaba debajo del teclado, la cabecera se encogía y no volvía a su tamaño.
//
// Android (Chrome): el viewport usa `interactive-widget=resizes-content`, así
// que el propio navegador achica la página encima del teclado. No se toca el
// <body>.
//
// iOS (Safari): no soporta eso, así que SOLO mientras el teclado está abierto
// el <body> (fijo) se pega al área visible (alto y desplazamiento del visual
// viewport). Al cerrarse se limpian los estilos y se vuelve arriba, para que
// la página nunca quede corrida si el navegador no avisa algún cambio.

type Snapshot = {
  /** Alto que tapa el teclado (0 si está cerrado). */
  keyboard: number;
  /** Alto visible sin teclado; estable mientras el teclado está abierto. */
  rest: number;
  /** Alto visible ahora mismo. */
  visible: number;
  /**
   * Hay un campo de texto enfocado. Cambia en cuanto el teclado empieza a
   * subir o bajar; Safari avisa del cambio de área visible recién al final.
   */
  focused: boolean;
  /**
   * Modo compacto (logo pequeño): campo enfocado y teclado sin cerrar.
   * En iOS el teclado puede ocultarse sin quitar el foco; en ese caso deja
   * de ser compacto al detectar que el área visible volvió a crecer.
   */
  compact: boolean;
  /** Alto del teclado la última vez que se cerró (0 si aún no se abrió). */
  lastKeyboard: number;
};

const EMPTY: Snapshot = { keyboard: 0, rest: 0, visible: 0, focused: false, compact: false, lastKeyboard: 0 };
const MOBILE_MAX = 719;
const KEYBOARD_MIN = 120;

let snapshot: Snapshot = EMPTY;
let started = false;
let frame = 0;
// El teclado llegó a abrirse durante este foco.
let seenOpen = false;
let sessionMax = 0;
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

const IOS =
  typeof navigator !== "undefined" &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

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
  // El alto en reposo solo crece: así no se "olvida" al pasar de un campo a
  // otro (hay un instante sin foco) y la cabecera no salta.
  if (visible > rest) rest = visible;
  // Abierto/cerrado según la geometría real, no según el foco: la cabecera
  // cambia en el mismo cuadro que el área visible, sin parpadeo.
  const shrink = rest - visible;
  const open = shrink > KEYBOARD_MIN && (typing() || snapshot.keyboard > 0);
  if (!open && shrink > KEYBOARD_MIN && !typing()) {
    // Encogido sin teclado (p. ej. barra del navegador): es el nuevo reposo.
    rest = visible;
  }
  const keyboard = open ? Math.round(shrink) : 0;
  const focused = typing();
  if (!focused) seenOpen = false;
  else if (open) seenOpen = true;
  const compact = focused && !(seenOpen && !open);
  // Se actualiza solo al cerrar, para no cambiar decisiones a mitad de uso.
  let lastKeyboard = snapshot.lastKeyboard;
  if (open) sessionMax = Math.max(sessionMax, keyboard);
  else if (sessionMax > 0) {
    lastKeyboard = sessionMax;
    sessionMax = 0;
  }

  if (IOS && mobile() && open) {
    pinBody(offset, visible);
  } else {
    pinBody(0, null);
    if (offset !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
  }

  if (
    focused === snapshot.focused &&
    compact === snapshot.compact &&
    lastKeyboard === snapshot.lastKeyboard &&
    keyboard === snapshot.keyboard &&
    Math.abs(rest - snapshot.rest) < 2 &&
    Math.abs(visible - snapshot.visible) < 2
  ) {
    return;
  }
  snapshot = { keyboard, rest, visible, focused, compact, lastKeyboard };
  for (const listener of listeners) listener();
}

// Un solo cálculo por cuadro aunque Safari dispare muchos eventos seguidos.
function schedule() {
  if (frame) return;
  frame = window.requestAnimationFrame(() => {
    frame = 0;
    update();
  });
}

function start() {
  if (started || Platform.OS !== "web" || typeof window === "undefined") return;
  started = true;
  const viewport = window.visualViewport;
  const later = () => window.setTimeout(schedule, 60);
  // focusin: de inmediato. focusout: en la siguiente tarea, para que al pasar
  // de un campo a otro ya esté enfocado el nuevo y no cuente como cierre.
  const onFocusIn = () => update();
  const onFocusOut = () => window.setTimeout(update, 0);
  // Tocar el campo que ya tenía foco vuelve a abrir el teclado en iOS:
  // pasar a compacto de inmediato, sin esperar a Safari.
  const onTap = (event: Event) => {
    if (event.target === document.activeElement && typing()) {
      seenOpen = false;
      update();
    }
  };
  viewport?.addEventListener("resize", schedule);
  viewport?.addEventListener("scroll", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("orientationchange", later);
  document.addEventListener("focusin", onFocusIn);
  document.addEventListener("touchend", onTap, { passive: true });
  document.addEventListener("click", onTap);
  document.addEventListener("focusout", onFocusOut);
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

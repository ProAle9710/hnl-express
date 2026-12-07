import { useEffect, useRef, useState, type Ref } from "react";
import { Platform, StyleSheet, Text, TextInput, View } from "react-native";

import { GlyphStrip } from "@/components/GlyphStrip";
import { WritingFrame } from "@/components/WritingFrame";
import { hig, type } from "@/theme";

type Props = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  keyboardType?: "default" | "decimal-pad" | "phone-pad" | "email-address";
  autoCapitalize?: "none" | "characters" | "words";
  placeholder?: string;
  secureTextEntry?: boolean;
  inputRef?: Ref<TextInput>;
  returnKeyType?: "next" | "go" | "done";
  blurOnSubmit?: boolean;
  onSubmitEditing?: () => void;
  filter?: (value: string) => string;
  /**
   * Acepta autocompletado (navegador, llavero, gestores de contraseñas).
   * Por defecto los campos ignoran cambios sin foco, para que Chrome no
   * llene formularios internos con datos guardados.
   */
  autoComplete?: "username" | "email" | "current-password";
  /** Web: el navegador o un gestor de contraseñas llenó el campo. */
  onAutofill?: () => void;
};

function autofilled(node: HTMLElement): boolean {
  for (const selector of [":autofill", ":-webkit-autofill"]) {
    try {
      if (node.matches(selector)) return true;
    } catch {
      // Selector no soportado en este navegador.
    }
  }
  return false;
}

export function Field({
  label,
  value,
  onChangeText,
  error,
  keyboardType = "default",
  autoCapitalize = "none",
  placeholder,
  secureTextEntry,
  inputRef,
  returnKeyType,
  blurOnSubmit,
  onSubmitEditing,
  filter,
  autoComplete,
  onAutofill,
}: Props) {
  const acceptsAutofill = Boolean(autoComplete);
  const [writing, setWriting] = useState(false);
  const host = useRef<unknown>(null);
  const latest = useRef({ value, onChangeText, filter, onAutofill });
  latest.current = { value, onChangeText, filter, onAutofill };

  // Autocompletado (Chrome, llavero de iOS, gestores de contraseñas): llena el
  // campo sin enfocarlo, y antes esos cambios se descartaban, así que el
  // botón "Continuar" quedaba desactivado. Se detecta con la animación que
  // dispara :-webkit-autofill (ver iosWeb.ts) y se copia el valor real.
  // Chrome oculta el valor hasta que el usuario interactúa con la página, por
  // eso también se vuelve a leer tras el primer toque o tecla.
  useEffect(() => {
    if (!acceptsAutofill || Platform.OS !== "web" || typeof document === "undefined") return;
    const node = host.current;
    if (!(node instanceof HTMLInputElement)) return;
    const sync = () => {
      const { value: current, onChangeText: change, filter: keep, onAutofill: filled } = latest.current;
      if (autofilled(node)) filled?.();
      const raw = node.value;
      if (!raw) return;
      const next = keep ? keep(raw) : raw;
      if (next !== current) change(next);
    };
    const onAnimation = (event: AnimationEvent) => {
      if (event.animationName === "hnl-autofill") sync();
    };
    const onGesture = () => window.setTimeout(sync, 0);
    node.addEventListener("animationstart", onAnimation);
    node.addEventListener("change", sync);
    document.addEventListener("pointerdown", onGesture, true);
    document.addEventListener("keydown", onGesture, true);
    return () => {
      node.removeEventListener("animationstart", onAnimation);
      node.removeAttribute("data-hnl-synced");
      node.removeEventListener("change", sync);
      document.removeEventListener("pointerdown", onGesture, true);
      document.removeEventListener("keydown", onGesture, true);
    };
  }, [acceptsAutofill]);

  // Cuando el valor ya está en la app, el texto lo dibuja GlyphStrip: se
  // oculta el del autocompletado para que no se vea doble.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = host.current;
    if (!(node instanceof HTMLInputElement)) return;
    node.setAttribute("data-hnl-synced", value && node.value === value ? "1" : "0");
  }, [value]);

  return (
    <View style={styles.wrap}>
      <WritingFrame active={writing} error={Boolean(error)}>
        <GlyphStrip value={secureTextEntry ? "•".repeat(value.length) : value} />
        <TextInput
          ref={(node) => {
            host.current = node;
            if (typeof inputRef === "function") inputRef(node);
            else if (inputRef) inputRef.current = node;
          }}
          value={value}
          returnKeyType={returnKeyType}
          blurOnSubmit={blurOnSubmit}
          onSubmitEditing={onSubmitEditing}
          enterKeyHint={returnKeyType === "next" ? "next" : returnKeyType === "go" ? "go" : undefined}
          onChangeText={(next) => {
            if (Platform.OS === "web" && typeof document !== "undefined") {
              const node = host.current;
              // Sin foco solo se aceptan cambios en campos con autocompletado.
              if (node instanceof HTMLElement && document.activeElement !== node) {
                if (!acceptsAutofill) return;
                // Autocompletado: se copia el valor sin "activar" el marco.
                onChangeText(filter ? filter(next) : next);
                return;
              }
            }
            setWriting(true);
            onChangeText(filter ? filter(next) : next);
          }}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete ?? "off"}
          secureTextEntry={secureTextEntry}
          placeholder={placeholder}
          placeholderTextColor={hig.tertiary}
          cursorColor={hig.label}
          selectionColor={hig.blue}
          underlineColorAndroid="transparent"
          onFocus={() => setWriting(true)}
          onBlur={() => setWriting(false)}
          style={[styles.input, Platform.OS === "web" ? styles.ghost : null]}
          accessibilityLabel={label}
        />
      </WritingFrame>
      <Text style={styles.label}>{label}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 0,
    paddingTop: 12,
    paddingBottom: 8,
    position: "relative",
  },
  label: {
    ...type.caption,
    position: "absolute",
    top: 5,
    left: 12,
    paddingHorizontal: 4,
    backgroundColor: "#FFFFFF",
    color: hig.navy,
    zIndex: 2,
  },
  input: {
    ...type.body,
    color: hig.navy,
    height: 48,
    paddingHorizontal: 14,
    paddingVertical: 0,
    margin: 0,
    outlineWidth: 0,
    borderWidth: 0,
  },
  ghost: {
    color: "transparent",
  },
  error: {
    ...type.caption,
    color: hig.red,
    marginTop: 4,
  },
});

import { useState, useRef } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { signInWithEmailAndPassword } from "firebase/auth";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { ReleaseNotes } from "@/components/ReleaseNotes";
import { Sheet } from "@/components/Sheet";
import { WaveBackdrop, WaveWord } from "@/components/WaveBackdrop";
import { useWebViewport } from "@/hooks/useWebKeyboard";
import { auth } from "@/firebase/client";
import { emailError, keepEmail, passwordError } from "@/data/validate";
import { hig, type } from "@/theme";

export function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState(false);
  const passwordRef = useRef<TextInput>(null);
  const [logoBox, setLogoBox] = useState<{ x: number; y: number } | null>(null);
  const [slotBox, setSlotBox] = useState<{ x: number; y: number } | null>(null);
  const [formHeight, setFormHeight] = useState(0);
  const wide = width >= 720;
  const web = useWebViewport();
  const keyboardOpen = !wide && web.keyboard > 0;
  const hideWords = keyboardOpen || notes;
  // Alto estable (sin teclado): evita que la cabecera se encoja y no vuelva.
  const layoutHeight = web.rest > 0 ? web.rest : height;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setError("Correo o contraseña incorrectos.");
    } finally {
      setBusy(false);
    }
  }

  const mailIssue = emailError(email);
  const passIssue = passwordError(password);
  const ready = !mailIssue && !passIssue;

  const form = (
    <>
      <Field
        label="Correo"
        value={email}
        onChangeText={setEmail}
        filter={keepEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        returnKeyType="next"
        blurOnSubmit={false}
        error={email ? mailIssue : ""}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <Field
        label="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        inputRef={passwordRef}
        returnKeyType="go"
        error={password ? passIssue : ""}
        onSubmitEditing={() => {
          if (ready && !busy) void submit();
        }}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={busy ? "Entrando…" : "Continuar"}
        disabled={!ready || busy}
        loading={busy}
        icon={<Ionicons name="log-in-outline" size={20} color={hig.navy} />}
        onPress={() => void submit()}
      />
      {wide ? null : (
        <Pressable accessibilityRole="button" onPress={() => setNotes(true)} style={styles.notesMobile}>
          <WaveWord hidden={hideWords} layer="25" text="Notas de versión" style={styles.notesLabel} />
        </Pressable>
      )}
    </>
  );

  // La cabecera no cambia de tamaño con el teclado (cambiar el tamaño real
  // deformaba el logo en Safari). Con el teclado abierto solo se mueve y se
  // escala el logo con transform. El destino depende del alto en reposo, no
  // del teclado, así que al pasar de Correo a Contraseña (iOS muestra otra
  // barra sobre el teclado) el logo no se vuelve a animar.
  const band = layoutHeight * 0.52 - insets.top;
  const logoSize = Math.min(band * 0.46, width * 0.42);
  // Con teclado: fila compacta arriba con el ícono y el nombre a su derecha.
  // La fila ocupa todo el ancho, así que las x medidas en ella son de la cabecera.
  // El logo grande viaja (transform) hasta el hueco de la fila.
  const compactSize = layoutHeight < 700 ? 48 : Math.min(logoSize, Math.max(60, layoutHeight * 0.09));
  const compactScale = compactSize / logoSize;
  const shift =
    logoBox && slotBox
      ? {
          x: slotBox.x + compactSize / 2 - (logoBox.x + logoSize / 2),
          y: COMPACT_TOP + slotBox.y + compactSize / 2 - (logoBox.y + logoSize / 2),
        }
      : { x: 0, y: 0 };
  // El logo sigue al foco (empieza junto con el teclado al subir y al bajar);
  // Safari avisa del área visible recién cuando el teclado terminó.
  const compact = !wide && web.compact;
  const hideBigWords = hideWords || compact;
  // ¿Cabe la fila encima del formulario con el teclado abierto? Se estima con
  // el último teclado visto (o un 45 % del alto) y el alto medido del
  // formulario; no depende de cada evento, así no cambia al pasar de campo.
  const keyboardGuess = web.lastKeyboard || layoutHeight * 0.45;
  const sheetGuess = formHeight + 112 + Math.max(insets.bottom, 20);
  const rowFits = layoutHeight - keyboardGuess - sheetGuess >= compactSize + COMPACT_TOP * 2;
  const showRow = compact && rowFits;
  const brand = wide ? (
    <View style={styles.brand}>
      <Image source={require("../../assets/logo-primary.png")} style={styles.logo} accessibilityLabel="HNL Xpress" />
      <WaveWord text="HNL" style={styles.mark} />
      <WaveWord text="XPRESS" style={styles.word} />
      <WaveWord text="Acceso interno" style={[styles.tag, { color: hig.blue }]} />
    </View>
  ) : (
    <View nativeID="hnl-brand-band" style={[styles.brandMobile, { height: band }]}>
      <Image
        nativeID="hnl-brand-logo"
        source={require("../../assets/logo-primary.png")}
        onLayout={(event) => setLogoBox({ x: event.nativeEvent.layout.x, y: event.nativeEvent.layout.y })}
        style={{
          width: logoSize,
          height: logoSize,
          borderRadius: logoSize / 2,
          opacity: compact && !rowFits ? 0 : 1,
          transform: [
            { translateX: showRow ? shift.x : 0 },
            { translateY: showRow ? shift.y : 0 },
            { scale: showRow ? compactScale : compact ? 0.9 : 1 },
          ],
        }}
        accessibilityLabel="HNL Xpress"
      />
      <View
        nativeID={hideBigWords ? "hnl-brand-copy-off" : "hnl-brand-copy"}
        style={[styles.brandCopy, { opacity: hideBigWords ? 0 : 1, transform: [{ translateY: hideBigWords ? -8 : 0 }] }]}
      >
        <WaveWord hidden={hideBigWords} text="HNL" style={[styles.mark, { fontSize: band * 0.16, lineHeight: band * 0.17, marginTop: band * 0.03 }]} />
        <WaveWord
          hidden={hideBigWords}
          text="XPRESS"
          style={[styles.word, { fontSize: band * 0.075, lineHeight: band * 0.09, letterSpacing: band * 0.012, marginTop: 0 }]}
        />
        <WaveWord
          hidden={hideBigWords}
          text="Acceso interno"
          style={[styles.tag, { marginTop: band * 0.02, fontSize: band * 0.045, color: hig.blue }]}
        />
      </View>
      <View
        nativeID={showRow ? "hnl-brand-row" : "hnl-brand-row-off"}
        pointerEvents="none"
        style={[styles.compactRow, { top: COMPACT_TOP, opacity: showRow ? 1 : 0, transform: [{ translateX: showRow ? 0 : 12 }] }]}
      >
        <View
          onLayout={(event) => setSlotBox({ x: event.nativeEvent.layout.x, y: event.nativeEvent.layout.y })}
          style={{ width: compactSize, height: compactSize }}
        />
        <View style={styles.compactCopy}>
          <WaveWord
            hidden={!showRow}
            text="HNL"
            style={{ ...styles.mark, fontSize: compactSize * 0.46, lineHeight: compactSize * 0.5, textAlign: "left" }}
          />
          <WaveWord
            hidden={!showRow}
            text="XPRESS"
            style={{
              ...styles.word,
              fontSize: compactSize * 0.17,
              lineHeight: compactSize * 0.22,
              letterSpacing: compactSize * 0.04,
              marginTop: 0,
              textAlign: "left",
            }}
          />
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <WaveBackdrop />
      {wide ? (
        <View style={[styles.desktop, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
          {brand}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Entrar</Text>
            {form}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setNotes(true)}
            style={[styles.notesDesktop, { bottom: insets.bottom + 20, right: 24 }]}
          >
            <WaveWord hidden={notes} layer="6" text="Notas de versión" style={styles.notesLabel} />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.mobile, { paddingTop: insets.top }]}>
          {brand}
          <Sheet visible scrim={false} title="Entrar" maxHeight="48%">
            <View onLayout={(event) => setFormHeight(event.nativeEvent.layout.height)}>{form}</View>
          </Sheet>
        </View>
      )}
      <Sheet
        visible={notes}
        onDismiss={() => setNotes(false)}
        title="Notas de versión"
        maxHeight="80%"
        side="end"
        closable
      >
        <ReleaseNotes />
      </Sheet>
    </View>
  );
}

// Distancia de la fila compacta al borde superior de la cabecera.
const COMPACT_TOP = 12;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FFE566" },
  desktop: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 72,
    paddingHorizontal: 48,
  },
  mobile: { flex: 1, alignItems: "center" },
  card: {
    width: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
  },
  cardTitle: { ...type.title2, marginBottom: 12 },
  brand: { alignItems: "flex-start", maxWidth: 420 },
  brandMobile: { width: "100%", alignItems: "center", justifyContent: "center" },
  brandCopy: { alignItems: "center" },
  compactRow: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  compactCopy: { alignItems: "flex-start" },
  logo: {
    width: 132,
    height: 132,
    borderRadius: 66,
    marginBottom: 18,
  },
  mark: { ...type.largeTitle, color: hig.navy, fontSize: 64, lineHeight: 68, textAlign: "center" },
  word: { ...type.title2, color: hig.blue, letterSpacing: 8, marginTop: 4, fontSize: 28, textAlign: "center" },
  tag: { ...type.footnote, color: "#5C6770", marginTop: 12 },
  error: { ...type.footnote, color: hig.red, marginBottom: 8 },
  notesDesktop: {
    position: "absolute",
    minHeight: 44,
    justifyContent: "center",
  },
  notesMobile: {
    alignSelf: "flex-end",
    minHeight: 44,
    justifyContent: "center",
    paddingTop: 8,
  },
  notesLabel: { ...type.footnote, fontWeight: "600" },
});
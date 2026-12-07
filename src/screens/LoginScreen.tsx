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
  const [logoTop, setLogoTop] = useState<number | null>(null);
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
  const compactSize = Math.min(logoSize, Math.max(64, layoutHeight * 0.1));
  const compactScale = compactSize / logoSize;
  const compactShift = logoTop == null ? 0 : 12 + compactSize / 2 - (logoTop + logoSize / 2);
  // El logo sigue al foco (empieza junto con el teclado al subir y al bajar);
  // Safari avisa del área visible recién cuando el teclado terminó.
  const compact = !wide && web.compact;
  // En pantallas bajas no cabe el logo encima del formulario: se desvanece.
  const logoFades = compact && layoutHeight < 700;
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
        onLayout={(event) => setLogoTop(event.nativeEvent.layout.y)}
        style={{
          width: logoSize,
          height: logoSize,
          borderRadius: logoSize / 2,
          opacity: logoFades ? 0 : 1,
          transform: [
            { translateY: compact ? compactShift : 0 },
            { scale: compact ? compactScale : 1 },
          ],
        }}
        accessibilityLabel="HNL Xpress"
      />
      <View
        nativeID={hideWords ? "hnl-brand-copy-off" : "hnl-brand-copy"}
        style={[styles.brandCopy, { opacity: hideWords ? 0 : 1, transform: [{ translateY: hideWords ? -8 : 0 }] }]}
      >
        <WaveWord hidden={hideWords} text="HNL" style={[styles.mark, { fontSize: band * 0.16, lineHeight: band * 0.17, marginTop: band * 0.03 }]} />
        <WaveWord
          hidden={hideWords}
          text="XPRESS"
          style={[styles.word, { fontSize: band * 0.075, lineHeight: band * 0.09, letterSpacing: band * 0.012, marginTop: 0 }]}
        />
        <WaveWord
          hidden={hideWords}
          text="Acceso interno"
          style={[styles.tag, { marginTop: band * 0.02, fontSize: band * 0.045, color: hig.blue }]}
        />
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
            {form}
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
import { createElement, useEffect, useRef, useState } from "react";
import { Alert, Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Screen } from "@/components/Screen";
import { hig, type } from "@/theme";
import type { ReceiptStackParamList } from "@/navigation/types";
import { PickCanceled, pickImageFile, type PickedImage } from "@/web/iosWeb";

type Props = NativeStackScreenProps<ReceiptStackParamList, "Captura">;

async function ensurePermission(kind: "camera" | "library"): Promise<boolean> {
  const request =
    kind === "camera"
      ? ImagePicker.requestCameraPermissionsAsync
      : ImagePicker.requestMediaLibraryPermissionsAsync;
  const result = await request();
  if (result.granted) return true;
  Alert.alert(
    "Permiso requerido",
    kind === "camera"
      ? "Activa el permiso de cámara para fotografiar el comprobante."
      : "Activa el permiso de fotos para elegir el comprobante.",
  );
  return false;
}

function WebCamera({ onShot, onClose }: { onShot: (image: PickedImage) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let gone = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then((stream) => {
        if (gone) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const node = videoRef.current;
        if (node) {
          node.srcObject = stream;
          void node.play();
        }
      })
      .catch(() => {
        if (!gone) setError("No se pudo abrir la cámara.");
      });
    return () => {
      gone = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function snap() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const uri = canvas.toDataURL("image/jpeg", 0.85);
    onShot({
      uri,
      mimeType: "image/jpeg",
      base64: uri.slice(uri.indexOf(",") + 1),
    });
  }

  return (
    <View style={styles.live}>
      {error ? (
        <Text style={styles.hint}>{error}</Text>
      ) : (
        createElement("video", {
          ref: (node: HTMLVideoElement | null) => {
            videoRef.current = node;
          },
          autoPlay: true,
          playsInline: true,
          muted: true,
          style: { width: "100%", height: "100%", objectFit: "cover" },
        })
      )}
      <View style={styles.liveBar}>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.ghostHit}>
          <Text style={styles.ghostText}>Cerrar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={snap} style={styles.snap}>
          <Ionicons name="camera" size={28} color={hig.navy} />
        </Pressable>
      </View>
    </View>
  );
}

export function CaptureScreen({ navigation }: Props) {
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);

  function useImage(image: PickedImage) {
    setPreview(image.uri);
    navigation.navigate("Revision", {
      imageBase64: image.base64,
      mimeType: image.mimeType,
    });
  }

  function pickOnWeb(source: "camera" | "library") {
    if (source === "camera" && navigator.mediaDevices?.getUserMedia) {
      setLive(true);
      return;
    }
    setBusy(true);
    pickImageFile(source === "camera")
      .then(useImage)
      .catch((error: unknown) => {
        if (error instanceof PickCanceled) return;
        const message = error instanceof Error ? error.message : "No se pudo leer la imagen.";
        window.alert(message);
      })
      .finally(() => setBusy(false));
  }

  async function pick(source: "camera" | "library") {
    if (Platform.OS === "web") {
      pickOnWeb(source);
      return;
    }
    const allowed = await ensurePermission(source);
    if (!allowed) return;
    setBusy(true);
    try {
      const launch =
        source === "camera" ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const result = await launch({
        mediaTypes: ["images"],
        base64: true,
        quality: 0.7,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        throw new Error("La imagen no incluyó datos para el análisis.");
      }
      useImage({
        uri: asset.uri,
        base64: asset.base64,
        mimeType: asset.mimeType ?? "image/jpeg",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo leer la imagen.";
      Alert.alert("Imagen", message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Comprobante" subtitle="Foto del voucher. Luego eliges el cliente.">
      <View style={styles.page}>
      <View style={styles.preview}>
        {live ? (
          <WebCamera
            onShot={(image) => {
              setLive(false);
              useImage(image);
            }}
            onClose={() => setLive(false)}
          />
        ) : preview ? (
          <Image source={{ uri: preview }} style={styles.image} accessibilityLabel="Vista previa" />
        ) : (
          <Text style={styles.hint}>Aún no hay imagen.</Text>
        )}
      </View>
      {!live ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tomar foto"
            disabled={busy}
            onPress={() => void pick("camera")}
            style={({ pressed }) => [styles.action, styles.camera, pressed ? styles.pressed : null, busy ? styles.dim : null]}
          >
            <Ionicons name="camera" size={22} color={hig.navy} />
            <Text style={styles.cameraText}>Foto</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Elegir de galería"
            disabled={busy}
            onPress={() => void pick("library")}
            style={({ pressed }) => [styles.action, styles.gallery, pressed ? styles.pressed : null, busy ? styles.dim : null]}
          >
            <Ionicons name="images" size={22} color="#FFFFFF" />
            <Text style={styles.galleryText}>Galería</Text>
          </Pressable>
        </View>
      ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    gap: 16,
  },
  preview: {
    flex: 1,
    minHeight: 220,
    borderRadius: 14,
    backgroundColor: hig.cell,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
  hint: {
    ...type.footnote,
  },
  actions: {
    flexDirection: "row",
    gap: 16,
  },
  action: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  camera: {
    backgroundColor: hig.yellow,
  },
  gallery: {
    backgroundColor: hig.navy,
  },
  cameraText: {
    ...type.headline,
    color: hig.navy,
  },
  galleryText: {
    ...type.headline,
    color: "#FFFFFF",
  },
  pressed: { opacity: 0.72 },
  dim: { opacity: 0.45 },
  live: {
    flex: 1,
    width: "100%",
    height: "100%",
    backgroundColor: "#000000",
  },
  liveBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  snap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: hig.yellow,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostHit: { minHeight: 44, justifyContent: "center" },
  ghostText: { ...type.headline, color: "#FFFFFF" },
});

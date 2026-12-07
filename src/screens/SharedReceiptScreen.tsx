import { useEffect, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";

import { Loader } from "@/components/Loader";
import { CertSeal } from "@/receipt/CertSeal";
import { formatMoney } from "@/money";
import { hig, type } from "@/theme";

import { apiBase } from "@/data/api";

export type PublicReceipt = {
  destinationAccount: string;
  amount: string;
  currency: string;
  transactionId: string;
  createdAt: string;
  shareKey: string;
};

type Props = {
  shareKey: string;
};

const WATERMARK_SVG = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="180" viewBox="0 0 260 180">
    <text x="130" y="100" fill="#1B2744" fill-opacity="1" font-size="20" font-family="system-ui,sans-serif" font-weight="700" text-anchor="middle" transform="rotate(-28 130 100)">HNL XPRESS</text>
  </svg>`,
);

function protectCss() {
  if (Platform.OS !== "web") return;
  const style = document.getElementById("hnl-share") ?? document.createElement("style");
  style.id = "hnl-share";
  style.textContent = `
    html, body, #root {
      min-height: 100dvh;
      -webkit-user-select: none !important;
      user-select: none !important;
      -webkit-touch-callout: none !important;
    }
    img { -webkit-user-drag: none; }
    #hnl-wm {
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      pointer-events: none;
      background-image: url("data:image/svg+xml;charset=utf-8,${WATERMARK_SVG}");
      background-repeat: repeat;
      background-size: 260px 180px;
      opacity: 0.16;
      mix-blend-mode: multiply;
    }
    @media print {
      body::after {
        content: "COPIA NO VÁLIDA — HNL XPRESS";
        position: fixed;
        inset: 40%;
        font-size: 28px;
        font-weight: 700;
        color: rgba(225,6,0,0.55);
        text-align: center;
      }
    }
  `;
  if (!style.parentElement) document.head.appendChild(style);
  const layer = document.getElementById("hnl-wm") ?? document.createElement("div");
  layer.id = "hnl-wm";
  layer.setAttribute("aria-hidden", "true");
  if (!layer.parentElement) document.body.appendChild(layer);
  const block = (event: Event) => event.preventDefault();
  document.addEventListener("copy", block);
  document.addEventListener("cut", block);
  document.addEventListener("contextmenu", block);
  return () => {
    layer.remove();
    document.removeEventListener("copy", block);
    document.removeEventListener("cut", block);
    document.removeEventListener("contextmenu", block);
  };
}

export function SharedReceiptScreen({ shareKey }: Props) {
  const [row, setRow] = useState<PublicReceipt | null>(null);
  const [error, setError] = useState("");

  useEffect(() => protectCss(), []);

  useEffect(() => {
    let base: string;
    try {
      base = apiBase();
    } catch {
      setError("No se pudo abrir el comprobante.");
      return;
    }
    fetch(`${base}/api/share/${encodeURIComponent(shareKey)}`)
      .then(async (response) => {
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            body && typeof body === "object" && "error" in body && typeof body.error === "string"
              ? body.error
              : "Comprobante no encontrado.";
          throw new Error(message);
        }
        setRow(body as PublicReceipt);
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "No se pudo abrir el comprobante.");
      });
  }, [shareKey]);

  const when = row
    ? new Date(row.createdAt).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" })
    : "";

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <Image
          source={require("../../assets/logo-primary.png")}
          style={styles.logo}
          accessibilityLabel="HNL Xpress"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!row && !error ? <Loader /> : null}
        {row ? (
          <>
            <Text style={styles.kicker}>Comprobante certificado</Text>
            <Text style={styles.amount}>{formatMoney(row.amount, row.currency)}</Text>
            <View style={styles.line}>
              <Text style={styles.key}>Cuenta destino</Text>
              <Text style={styles.val}>{row.destinationAccount}</Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.key}>ID</Text>
              <Text style={styles.val}>{row.transactionId}</Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.key}>Emitido</Text>
              <Text style={styles.val}>{when}</Text>
            </View>
            <View style={styles.seal}>
              <CertSeal />
            </View>
            <Text style={styles.foot}>
              Documento emitido por HNL Xpress. Este comprobante es solo orientativo y no constituye un documento
              legal, título de crédito, prueba fehaciente ni recurso oponible ante terceros. La captura de pantalla no
              sustituye este enlace.
            </Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: "100%",
    backgroundColor: hig.grouped,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    paddingBottom: 28,
    overflow: "visible",
    zIndex: 1,
  },
  logo: {
    width: 160,
    height: 48,
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: 12,
  },
  kicker: {
    ...type.footnote,
    textAlign: "center",
    color: hig.navy,
  },
  amount: {
    ...type.largeTitle,
    textAlign: "center",
    marginVertical: 12,
  },
  line: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: hig.separator,
  },
  key: type.footnote,
  val: type.headline,
  seal: { alignItems: "center", justifyContent: "center", marginTop: 24, overflow: "visible" },
  foot: {
    ...type.caption,
    textAlign: "center",
    marginTop: 16,
    lineHeight: 16,
    color: hig.secondary,
  },
  error: { ...type.footnote, color: hig.red, textAlign: "center" },
});

export class PickCanceled extends Error {
  constructor() {
    super("Selección cancelada.");
    this.name = "PickCanceled";
  }
}

export type PickedImage = {
  base64: string;
  mimeType: string;
  uri: string;
};

export function pickImageFile(capture: boolean): Promise<PickedImage> {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  if (capture) input.setAttribute("capture", "environment");
  input.style.position = "fixed";
  input.style.opacity = "0";
  input.style.width = "44px";
  input.style.height = "44px";
  document.body.appendChild(input);

  return new Promise((resolve, reject) => {
    const finish = () => {
      input.remove();
    };
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) {
        finish();
        reject(new PickCanceled());
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        finish();
        reject(new Error("No se pudo leer la imagen."));
      };
      reader.onload = () => {
        const result = reader.result;
        if (typeof result !== "string") {
          finish();
          reject(new Error("No se pudo leer la imagen."));
          return;
        }
        const base64 = result.slice(result.indexOf(",") + 1);
        finish();
        resolve({
          base64,
          mimeType: file.type || "image/jpeg",
          uri: URL.createObjectURL(file),
        });
      };
      reader.readAsDataURL(file);
    });
    input.addEventListener("cancel", () => {
      finish();
      reject(new PickCanceled());
    });
    input.click();
  });
}

export function openReceiptPrint(html: string): void {
  const popup = window.open("", "_blank");
  if (!popup) {
    throw new Error("Safari bloqueó el comprobante. Permite ventanas emergentes para este sitio.");
  }
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
}

export function configureIosWebDocument(): void {
  document.title = "HNL XPRESS";
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) {
    meta.setAttribute(
      "content",
      // resizes-content: Chrome Android achica la página encima del teclado.
      // Safari iOS lo ignora; ahí lo resuelve useWebKeyboard.
      "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content",
    );
  }
  const style = document.createElement("style");
  style.setAttribute("data-hnl-ios", "true");
  style.textContent = `
    html, body, #root {
      height: 100%;
      height: 100dvh;
      overflow: hidden;
      overscroll-behavior: none;
    }
    @media (max-width: 719px) {
      body {
        position: fixed;
        inset: 0;
        width: 100%;
      }
    }
    #hnl-brand-copy {
      transition: opacity 180ms ease, transform 180ms ease;
    }
    #hnl-brand-logo {
      transition: transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 200ms ease;
      will-change: transform;
    }
    /* Autocompletado: dispara animationstart para que Field copie el valor.
       El texto lo dibuja GlyphStrip, así que se oculta el del navegador y su
       fondo de color. */
    @keyframes hnl-autofill { from { opacity: 1; } to { opacity: 1; } }
    input:-webkit-autofill {
      animation-name: hnl-autofill;
      animation-duration: 1ms;
      -webkit-box-shadow: 0 0 0 1000px #ffffff inset;
      box-shadow: 0 0 0 1000px #ffffff inset;
      caret-color: #1B2744;
    }
    input:-webkit-autofill[data-hnl-synced="1"] {
      -webkit-text-fill-color: transparent;
    }
    @keyframes hnl-fade-in {
      from { opacity: 0; transform: translateY(4px); }
      to { opacity: 1; transform: none; }
    }
    #hnl-sheet-brand {
      animation: hnl-fade-in 220ms ease both;
    }
    #hnl-brand-row {
      transition: opacity 220ms ease 80ms, transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    @media (prefers-reduced-motion: reduce) {
      #hnl-brand-copy, #hnl-brand-logo, #hnl-brand-row, #hnl-sheet-brand {
        animation: none;
        transition: none;
      }
    }
  `;
  document.head.appendChild(style);
}

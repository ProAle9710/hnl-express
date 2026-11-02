import { createWorker } from "tesseract.js";

import { parseReceiptTexts } from "./receiptParse.mjs";

const MAX_CHARS = 8_000_000;

function incomplete(row) {
  return !row.destinationAccount || !row.amount || !row.transactionId;
}

export async function extractReceiptImage(imageBase64, mimeType) {
  if (typeof imageBase64 !== "string" || imageBase64.length < 32) {
    throw new Error("Imagen vacía.");
  }
  if (imageBase64.length > MAX_CHARS) {
    throw new Error("La imagen es demasiado grande.");
  }
  const mime = typeof mimeType === "string" && mimeType.startsWith("image/") ? mimeType : "image/jpeg";
  const source = `data:${mime};base64,${imageBase64}`;
  const worker = await createWorker("spa+eng");
  const texts = [];
  try {
    const first = await worker.recognize(source);
    texts.push(first.data.text ?? "");
    let row = parseReceiptTexts(texts);
    if (incomplete(row)) {
      await worker.setParameters({ tessedit_pageseg_mode: "6" });
      const second = await worker.recognize(source);
      texts.push(second.data.text ?? "");
      row = parseReceiptTexts(texts);
    }
    if (incomplete(row)) {
      await worker.setParameters({ tessedit_pageseg_mode: "4" });
      const third = await worker.recognize(source);
      texts.push(third.data.text ?? "");
      row = parseReceiptTexts(texts);
    }
    return row;
  } finally {
    await worker.terminate();
  }
}

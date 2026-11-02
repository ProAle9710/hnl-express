import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createWorker } from "tesseract.js";
import { parseReceiptText } from "./receiptParse.mjs";

const dir = fileURLToPath(new URL("../assets/image-test/", import.meta.url));
const files = readdirSync(dir).filter((name) => name.endsWith(".jpeg"));
const worker = await createWorker("spa+eng");
for (const file of files) {
  const b64 = readFileSync(join(dir, file)).toString("base64");
  const result = await worker.recognize(`data:image/jpeg;base64,${b64}`);
  console.log("\n====", file, "====");
  console.log(result.data.text);
  console.log("PARSED", parseReceiptText(result.data.text ?? ""));
}
await worker.terminate();

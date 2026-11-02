function digits(value) {
  return value.replace(/\D/g, "");
}

function cleanId(value) {
  return value.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 64);
}

function parseMoneyToken(raw) {
  const compact = raw.trim().replace(/\s/g, "");
  if (!compact) return "";
  const lastDot = compact.lastIndexOf(".");
  const lastComma = compact.lastIndexOf(",");
  const decimalAt = lastDot >= lastComma ? lastDot : lastComma;
  let intPart;
  let decPart = "";
  if (decimalAt >= 0 && compact.length - decimalAt - 1 <= 2) {
    intPart = compact.slice(0, decimalAt).replace(/\D/g, "");
    decPart = compact.slice(decimalAt + 1).replace(/\D/g, "").slice(0, 2);
  } else {
    intPart = compact.replace(/\D/g, "");
  }
  intPart = intPart.replace(/^0+(?=\d)/, "");
  if (!intPart) return "";
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart ? `${grouped}.${decPart}` : grouped;
}

function creditedAccount(text) {
  const after = text.split(/Acreditad\w*/i)[1] ?? "";
  const afterRun = after.match(/\d{12,16}/);
  if (afterRun) return afterRun[0];
  const longs = [...text.matchAll(/\d{12,16}/g)].map((row) => row[0]);
  if (/Debitad|Acreditad/i.test(text) && longs.length >= 2) return longs[longs.length - 1] ?? "";
  if (/Acreditad/i.test(text) && longs[0]) return longs[0];
  return "";
}

function cardAccount(text) {
  const match = text.match(/\b(\d{4}[\s-]+\d{4}[\s-]+(?:\d{4}|X{4})[\s-]+\d{4})\b/i);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function operationId(text) {
  const br = text.match(/\bBR[0-9A-Z]{8,}\b/i);
  if (br) return cleanId(br[0]);
  const op = text.match(/No\.?\s*Operaci\S*\s+([A-Za-z0-9._-]{6,})/i);
  if (op) return cleanId(op[1]);
  const ref = text.match(/Referencia[\s\S]{0,40}?(BR[0-9A-Z]{8,})/i);
  return ref ? cleanId(ref[1]) : "";
}

function amountAndCurrency(text) {
  const hits = [...text.matchAll(/-?\s*(\d{1,3}(?:[.\s]\d{3})*(?:[.,]\d{2})|\d+[.,]\d{2}|\d+)\s*(CUP|USD|EUR|COP)\b/gi)];
  if (hits.length > 0) {
    const last = hits[hits.length - 1];
    return { amount: parseMoneyToken(last[1] ?? ""), currency: (last[2] ?? "").toUpperCase() };
  }
  const spaced = text.match(/(?<![A-Za-z0-9])(\d{1,3}(?:\s\d{3})+[.,]\d{2})(?!\d)/);
  if (spaced) {
    return { amount: parseMoneyToken(spaced[1] ?? ""), currency: "CUP" };
  }
  const importe = text.match(/Importe\s+([\d.\s,]+)/i);
  if (importe) {
    return { amount: parseMoneyToken(importe[1] ?? ""), currency: "CUP" };
  }
  return { amount: "", currency: "" };
}

function merge(a, b) {
  return {
    destinationAccount: a.destinationAccount || b.destinationAccount,
    amount: a.amount || b.amount,
    currency: a.currency || b.currency,
    transactionId: a.transactionId || b.transactionId,
  };
}

export function parseReceiptText(text) {
  const { amount, currency } = amountAndCurrency(text);
  return {
    destinationAccount: creditedAccount(text) || cardAccount(text),
    amount,
    currency,
    transactionId: operationId(text),
  };
}

export function parseReceiptTexts(texts) {
  return texts.map(parseReceiptText).reduce(merge, {
    destinationAccount: "",
    amount: "",
    currency: "",
    transactionId: "",
  });
}

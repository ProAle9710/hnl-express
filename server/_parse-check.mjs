import { parseReceiptText } from "./receiptParse.mjs";

const t = `Fecha Contable 30/10/2026
i 9212129971391 (ITI 9205129978152
Cuenta Debitada i$
182 Acreditada [LK
Referencia
5 BR601F8AOL997 [1] m8 102 500.00
Corriente`;
console.log(parseReceiptText(t));

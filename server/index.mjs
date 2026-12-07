import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { getAuth, getFirestore, initAdmin } from "./admin.mjs";
import { publishIndexes, publishRules } from "./bootstrap.mjs";
import { loadEnv } from "./env.mjs";
import { extractReceiptImage } from "./receiptExtract.mjs";
import { permsForRole, parsePerms, seedRoles } from "./perms.mjs";
import { seedInitialAdmin } from "./seed.mjs";

loadEnv();
initAdmin();
await publishRules();
await publishIndexes();
const db = getFirestore();
try {
  await seedRoles(db);
  await seedInitialAdmin();
} catch (error) {
  const message = error instanceof Error ? error.message : "semilla";
  console.error(`Semilla omitida: ${message}`);
}
const webRoot = resolve(process.env.WEB_ROOT ?? fileURLToPath(new URL("../dist", import.meta.url)));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function cacheControl(file) {
  const name = file.replaceAll("\\", "/");
  const ext = extname(file);
  if (ext === ".html" || name.endsWith("/index.html")) return "no-cache";
  if (/\.[0-9a-f]{8,}\./i.test(name) || name.includes("/_expo/static/") || name.includes("/assets/")) {
    return "public, max-age=31536000, immutable";
  }
  if (ext === ".png" || ext === ".ico" || ext === ".ttf" || ext === ".woff2" || ext === ".js" || ext === ".css") {
    return "public, max-age=86400";
  }
  return "no-cache";
}

const blockedExt = new Set([".map", ".mjs", ".pem", ".key", ".env", ".p8", ".p12"]);

function insideWebRoot(file) {
  const root = webRoot.endsWith(sep) ? webRoot : webRoot + sep;
  return file === webRoot || file.startsWith(root);
}

function securityHeaders() {
  const domain = process.env.DEPLOY_DOMAIN?.trim();
  const connect = [
    "'self'",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://www.googleapis.com",
  ];
  if (domain) connect.push(`https://${domain}`);
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://flagcdn.com",
      "font-src 'self' data: blob:",
      `connect-src ${connect.join(" ")}`,
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join("; "),
  };
}

function serveWeb(request, response, pathname) {
  const relative = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
  if (relative.split("/").some((part) => part === ".." || part === ".git" || part === ".env" || part.startsWith(".env"))) return false;
  let file = resolve(webRoot, relative);
  const ext = extname(file).toLowerCase();
  if (!insideWebRoot(file) || blockedExt.has(ext) || !existsSync(file) || !statSync(file).isFile()) {
    file = join(webRoot, "index.html");
  }
  if (!existsSync(file) || !insideWebRoot(file)) return false;
  response.writeHead(200, {
    ...securityHeaders(),
    "Content-Type": types[extname(file)] ?? "application/octet-stream",
    "Cache-Control": cacheControl(file),
  });
  if (request.method === "HEAD") {
    response.end();
    return true;
  }
  createReadStream(file).pipe(response);
  return true;
}
function allowOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") return true;
    const domain = process.env.DEPLOY_DOMAIN?.trim().toLowerCase();
    if (domain && hostname === domain) return true;
  } catch {
    return false;
  }
  return false;
}

function send(response, status, body, origin) {
  const headers = { "Content-Type": "application/json", ...securityHeaders() };
  if (origin && allowOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
    headers.Vary = "Origin";
  }
  response.writeHead(status, headers);
  response.end(body == null ? "" : JSON.stringify(body));
}

const hits = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, row] of hits) if (row.reset < now) hits.delete(key);
}, 60_000).unref();

function clientIp(request) {
  const remote = request.socket.remoteAddress ?? "local";
  const loopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  const forwarded = request.headers["x-forwarded-for"];
  if (loopback && typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return remote;
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function pathId(raw) {
  let value;
  try {
    value = decodeURIComponent(raw);
  } catch {
    throw new HttpError(400, "Identificador inválido.");
  }
  if (!value || value.includes("/") || value === "." || value === "..") {
    throw new HttpError(400, "Identificador inválido.");
  }
  return value;
}

function limited(ip, bucket, max) {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const row = hits.get(key);
  if (!row || row.reset < now) {
    hits.set(key, { count: 1, reset: now + 60_000 });
    return false;
  }
  row.count += 1;
  return row.count > max;
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8 * 1024 * 1024) throw new HttpError(413, "Solicitud demasiado grande.");
    chunks.push(chunk);
  }
  if (chunks.length === 0) return {};
  let parsed;
  try {
    parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError(400, "JSON inválido.");
  }
  return parsed;
}

function textField(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function numberField(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function clientFields(body) {
  return {
    name: textField(body.name, 120),
    phone: textField(body.phone, 40),
    note: textField(body.note, 500),
    tag: textField(body.tag, 40),
    vip: body.vip === true,
  };
}

function txFields(body) {
  return {
    destinationAccount: textField(body.destinationAccount, 120),
    amount: textField(body.amount, 40),
    currency: textField(body.currency, 12),
    transactionId: textField(body.transactionId, 80),
    charged: numberField(body.charged),
    cost: numberField(body.cost),
    usdRate: numberField(body.usdRate),
    profitUsd: numberField(body.profitUsd),
    payMethod: textField(body.payMethod, 24),
    unitCost: numberField(body.unitCost),
    unitCostCurrency: textField(body.unitCostCurrency, 8),
    volumeBand: textField(body.volumeBand, 24),
    tag: textField(body.tag, 40),
    operaciones: operacionesField(body.operaciones),
  };
}

function operacionesField(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).map((row) => ({
    montoCliente: numberField(row?.montoCliente),
    valorCop: numberField(row?.valorCop),
    pagoCliente: numberField(row?.pagoCliente),
    costoReal: numberField(row?.costoReal),
    payMethod: textField(row?.payMethod, 40),
    tasa: textField(row?.tasa, 16),
    nombre: textField(row?.nombre, 40),
    monedaMontoCliente: textField(row?.monedaMontoCliente, 8).toUpperCase(),
    monedaValorCop: textField(row?.monedaValorCop, 8).toUpperCase(),
    monedaPagoCliente: textField(row?.monedaPagoCliente, 8).toUpperCase(),
    monedaCostoReal: textField(row?.monedaCostoReal, 8).toUpperCase(),
  }));
}

const DEFAULT_CURRENCIES = [
  { code: "USD", name: "Dólar" },
  { code: "COP", name: "Peso colombiano" },
];

const DEFAULT_PAY_METHODS = [
  { name: "Tarjeta CUP", flag: "CU" },
  { name: "Tarjeta USD", flag: "CU" },
  { name: "Efectivo (USD o CUP)", flag: "CU" },
  { name: "Zelle", flag: "US" },
  { name: "Real", flag: "BR" },
  { name: "Mixto", flag: "MIX" },
  { name: "Recarga celular", flag: "CU" },
];
const LEGACY_PAY_METHODS = new Set(["Zelle", "USD Efectivo", "USD Tarjeta", "COP Transferencia"]);

async function ensurePayMethods() {
  const snap = await db.collection("payMethods").get();
  const names = snap.docs.map((item) => String(item.data()?.name ?? ""));
  const replace = snap.empty || names.every((name) => LEGACY_PAY_METHODS.has(name));
  if (!replace) return;
  const batch = db.batch();
  for (const item of snap.docs) batch.delete(item.ref);
  DEFAULT_PAY_METHODS.forEach((item, index) => {
    batch.set(db.doc(`payMethods/${encodeURIComponent(item.name)}`), { name: item.name, flag: item.flag, order: index });
  });
  await batch.commit();
}

async function ensureCurrencies() {
  const snap = await db.collection("currencies").limit(1).get();
  if (!snap.empty) return;
  const batch = db.batch();
  for (const item of DEFAULT_CURRENCIES) {
    batch.set(db.doc(`currencies/${item.code}`), { code: item.code, name: item.name, active: true });
  }
  await batch.commit();
}

async function staffOf(request) {
  const header = request.headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  let decoded;
  try {
    decoded = await getAuth().verifyIdToken(token);
  } catch {
    return null;
  }
  const snap = await db.doc(`staff/${decoded.uid}`).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (!data || data.active !== true) return null;
  const role = String(data.role ?? "");
  const perms = await permsForRole(db, role);
  if (!perms) return null;
  return { uid: decoded.uid, email: String(data.email ?? decoded.email ?? ""), role, perms };
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  if (request.method === "OPTIONS") {
    send(response, 204, null, typeof origin === "string" ? origin : undefined);
    return;
  }
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  const cors = typeof origin === "string" ? origin : undefined;
  const ip = clientIp(request);
  try {
    if (url.pathname.startsWith("/api") && limited(ip, "api", 180)) {
      send(response, 429, { error: "Demasiadas solicitudes." }, cors);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/health") {
      send(response, 200, { ok: true }, cors);
      return;
    }
    const shareMatch = url.pathname.match(/^\/api\/share\/([a-f0-9]{32})$/i);
    if (request.method === "GET" && shareMatch) {
      const key = shareMatch[1].toLowerCase();
      const snap = await db.collection("transactions").where("shareKey", "==", key).limit(1).get();
      if (snap.empty) {
        send(response, 404, { error: "Comprobante no encontrado." }, cors);
        return;
      }
      const data = snap.docs[0]?.data() ?? {};
      if (data.kind !== "receipt" || data.active === false) {
        send(response, 404, { error: "Comprobante no encontrado." }, cors);
        return;
      }
      send(
        response,
        200,
        {
          destinationAccount: String(data.destinationAccount ?? ""),
          amount: String(data.amount ?? ""),
          currency: String(data.currency ?? ""),
          transactionId: String(data.transactionId ?? ""),
          createdAt: String(data.createdAt ?? ""),
          shareKey: key,
        },
        cors,
      );
      return;
    }
    if (!url.pathname.startsWith("/api") && (request.method === "GET" || request.method === "HEAD") && serveWeb(request, response, url.pathname)) {
      return;
    }
    const staff = await staffOf(request);
    if (!staff) {
      send(response, 401, { error: "No autorizado." }, cors);
      return;
    }
    if (url.pathname === "/api/currencies" || url.pathname.startsWith("/api/currencies/")) {
      const canWrite = staff.perms.roles === "manage" || staff.perms.staff === "manage";
      if (request.method === "GET" && url.pathname === "/api/currencies") {
        await ensureCurrencies();
        const snap = await db.collection("currencies").get();
        send(
          response,
          200,
          snap.docs
            .map((item) => {
              const data = item.data() ?? {};
              return {
                id: item.id,
                code: String(data.code ?? item.id).toUpperCase(),
                name: String(data.name ?? ""),
                active: data.active !== false,
              };
            })
            .filter((item) => item.active)
            .sort((a, b) => a.code.localeCompare(b.code)),
          cors,
        );
        return;
      }
      const currencyMatch = url.pathname.match(/^\/api\/currencies\/([^/]+)$/);
      if (!canWrite) {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      if (request.method === "POST" && url.pathname === "/api/currencies") {
        const body = await readJson(request);
        const code = textField(body.code, 8).toUpperCase();
        const name = textField(body.name, 40);
        if (!/^[A-Z]{3,8}$/.test(code) || name.length < 2) {
          send(response, 400, { error: "Código y nombre requeridos." }, cors);
          return;
        }
        await db.doc(`currencies/${code}`).set({ code, name, active: true });
        send(response, 201, { id: code }, cors);
        return;
      }
      if (currencyMatch && request.method === "PATCH") {
        const body = await readJson(request);
        const name = textField(body.name, 40);
        if (name.length < 2) {
          send(response, 400, { error: "Nombre requerido." }, cors);
          return;
        }
        await db.doc(`currencies/${pathId(currencyMatch[1])}`).update({ name });
        send(response, 204, null, cors);
        return;
      }
      if (currencyMatch && request.method === "DELETE") {
        await db.doc(`currencies/${pathId(currencyMatch[1])}`).delete();
        send(response, 204, null, cors);
        return;
      }
    }
    if (url.pathname === "/api/pay-methods" || url.pathname.startsWith("/api/pay-methods/")) {
      const canWrite = staff.perms.roles === "manage" || staff.perms.staff === "manage";
      if (request.method === "GET" && url.pathname === "/api/pay-methods") {
        await ensurePayMethods();
        const snap = await db.collection("payMethods").get();
        send(
          response,
          200,
          snap.docs
            .map((item) => {
              const data = item.data() ?? {};
              return {
                id: item.id,
                name: String(data.name ?? item.id),
                flag: String(data.flag ?? ""),
                order: Number(data.order ?? 1000),
              };
            })
            .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
          cors,
        );
        return;
      }
      const payMatch = url.pathname.match(/^\/api\/pay-methods\/([^/]+)$/);
      if (!canWrite) {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      if (request.method === "POST" && url.pathname === "/api/pay-methods") {
        const body = await readJson(request);
        const name = textField(body.name, 40);
        if (name.length < 2) {
          send(response, 400, { error: "Nombre requerido." }, cors);
          return;
        }
        const id = encodeURIComponent(name);
        await db.doc(`payMethods/${id}`).set({ name });
        send(response, 201, { id }, cors);
        return;
      }
      if (payMatch && request.method === "PATCH") {
        const body = await readJson(request);
        const name = textField(body.name, 40);
        if (name.length < 2) {
          send(response, 400, { error: "Nombre requerido." }, cors);
          return;
        }
        await db.doc(`payMethods/${pathId(payMatch[1])}`).update({ name });
        send(response, 204, null, cors);
        return;
      }
      if (payMatch && request.method === "DELETE") {
        await db.doc(`payMethods/${pathId(payMatch[1])}`).delete();
        send(response, 204, null, cors);
        return;
      }
    }
    if (request.method === "GET" && url.pathname === "/api/me") {
      send(response, 200, { email: staff.email, role: staff.role, active: true, perms: staff.perms }, cors);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/roles") {
      if (staff.perms.roles === "off") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const snap = await db.collection("roles").get();
      send(
        response,
        200,
        snap.docs
          .filter((item) => item.data()?.active !== false)
          .map((item) => {
            const data = item.data() ?? {};
            return {
              id: item.id,
              name: String(data.name ?? item.id),
              locked: data.locked === true,
              perms: parsePerms(data.perms),
            };
          }),
        cors,
      );
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/roles") {
      if (staff.perms.roles !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const name = textField(body.name, 80);
      if (name.length < 2) {
        send(response, 400, { error: "Nombre del rol requerido." }, cors);
        return;
      }
      const id = `r${randomBytes(4).toString("hex")}`;
      await db.doc(`roles/${id}`).set({
        name,
        locked: false,
        active: true,
        perms: parsePerms(body.perms),
        createdAt: new Date().toISOString(),
        createdBy: staff.uid,
      });
      send(response, 201, { id }, cors);
      return;
    }
    const roleMatch = url.pathname.match(/^\/api\/roles\/([^/]+)$/);
    const roleId = roleMatch ? pathId(roleMatch[1]) : "";
    if (roleMatch && request.method === "PATCH") {
      if (staff.perms.roles !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const ref = db.doc(`roles/${roleId}`);
      const snap = await ref.get();
      if (!snap.exists) {
        send(response, 404, { error: "Rol no encontrado." }, cors);
        return;
      }
      const current = snap.data() ?? {};
      const name = textField(body.name, 80) || String(current.name ?? "");
      const perms = parsePerms(body.perms ?? current.perms);
      if (roleId === "admin") {
        send(response, 400, { error: "El rol administrador no se edita." }, cors);
        return;
      }
      await ref.update({
        name,
        perms,
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 204, null, cors);
      return;
    }
    if (roleMatch && request.method === "DELETE") {
      if (staff.perms.roles !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      if (roleId === "admin" || roleId === "operator") {
        send(response, 400, { error: "Ese rol no se desactiva." }, cors);
        return;
      }
      const used = await db.collection("staff").where("role", "==", roleId).limit(1).get();
      if (!used.empty) {
        send(response, 400, { error: "Hay usuarios con este rol." }, cors);
        return;
      }
      await db.doc(`roles/${roleId}`).update({
        active: false,
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 204, null, cors);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/staff") {
      if (staff.perms.staff === "off") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const snap = await db.collection("staff").get();
      send(
        response,
        200,
        snap.docs.map((item) => {
          const data = item.data() ?? {};
          return {
            uid: item.id,
            email: String(data.email ?? ""),
            role: String(data.role ?? "operator"),
            active: data.active === true,
          };
        }),
        cors,
      );
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/staff") {
      if (staff.perms.staff !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const email = textField(body.email, 120).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const role = textField(body.role, 40);
      if (!(await permsForRole(db, role))) {
        send(response, 400, { error: "Rol inválido." }, cors);
        return;
      }
      if (!email || password.length < 6 || !role) {
        send(response, 400, { error: "Correo, contraseña (mínimo 6) y rol." }, cors);
        return;
      }
      try {
        const user = await getAuth().createUser({ email, password });
        await db.doc(`staff/${user.uid}`).set({
          email,
          role,
          active: true,
          createdAt: new Date().toISOString(),
          createdBy: staff.uid,
        });
        send(response, 201, { uid: user.uid }, cors);
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
        send(response, code === "auth/email-already-exists" ? 409 : 400, { error: "No se pudo crear el usuario." }, cors);
      }
      return;
    }
    const staffMatch = url.pathname.match(/^\/api\/staff\/([^/]+)$/);
    if (staffMatch && request.method === "PATCH") {
      if (staff.perms.staff !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const target = pathId(staffMatch[1]);
      const nextRole = typeof body.role === "string" ? textField(body.role, 40) : undefined;
      if (nextRole && !(await permsForRole(db, nextRole))) {
        send(response, 400, { error: "Rol inválido." }, cors);
        return;
      }
      const nextActive = typeof body.active === "boolean" ? body.active : undefined;
      if (nextRole == null && nextActive == null) {
        send(response, 400, { error: "Nada que actualizar." }, cors);
        return;
      }
      const all = await db.collection("staff").get();
      const liveAdmins = all.docs.filter((item) => {
        const data = item.data() ?? {};
        return data.role === "admin" && data.active === true;
      });
      const current = all.docs.find((item) => item.id === target);
      if (!current) {
        send(response, 404, { error: "Usuario no encontrado." }, cors);
        return;
      }
      const data = current.data() ?? {};
      const willBeAdmin = (nextRole ?? data.role) === "admin" && (nextActive ?? data.active === true) === true;
      if (liveAdmins.length <= 1 && current.id === liveAdmins[0]?.id && !willBeAdmin) {
        send(response, 400, { error: "Debe quedar un administrador activo." }, cors);
        return;
      }
      if (target === staff.uid && nextActive === false) {
        send(response, 400, { error: "No puedes desactivarte." }, cors);
        return;
      }
      const patch = {
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      };
      if (nextRole) patch.role = nextRole;
      if (nextActive != null) patch.active = nextActive;
      await db.doc(`staff/${target}`).update(patch);
      send(response, 204, null, cors);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/clients") {
      if (staff.perms.clients === "off") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const snap = await db.collection("clients").orderBy("name").get();
      let rows = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
      if (staff.perms.clients !== "manage") {
        rows = rows.filter((item) => item.active !== false);
      }
      send(response, 200, rows, cors);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/clients") {
      if (staff.perms.clients !== "edit" && staff.perms.clients !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const fields = clientFields(body);
      if (!fields.phone) {
        send(response, 400, { error: "Celular requerido." }, cors);
        return;
      }
      const ref = await db.collection("clients").add({
        ...fields,
        active: true,
        createdAt: new Date().toISOString(),
      });
      send(response, 201, { id: ref.id }, cors);
      return;
    }
    const clientMatch = url.pathname.match(/^\/api\/clients\/([^/]+)$/);
    if (clientMatch && request.method === "PATCH") {
      const body = await readJson(request);
      if (typeof body.active === "boolean" && !textField(body.name, 120)) {
        if (staff.perms.clients !== "manage") {
          send(response, 403, { error: "Sin permiso." }, cors);
          return;
        }
        await db.doc(`clients/${pathId(clientMatch[1])}`).update({
          active: body.active,
          updatedAt: new Date().toISOString(),
          updatedBy: staff.uid,
        });
        send(response, 204, null, cors);
        return;
      }
      if (staff.perms.clients !== "edit" && staff.perms.clients !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const fields = clientFields(body);
      if (!fields.phone) {
        send(response, 400, { error: "Celular requerido." }, cors);
        return;
      }
      await db.doc(`clients/${pathId(clientMatch[1])}`).update(fields);
      send(response, 204, null, cors);
      return;
    }
    if (clientMatch && request.method === "DELETE") {
      if (staff.perms.clients !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      await db.doc(`clients/${pathId(clientMatch[1])}`).update({
        active: false,
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 204, null, cors);
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/receipts/extract") {
      if (staff.perms.receipts !== "create") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const body = await readJson(request);
      const draft = await extractReceiptImage(body.imageBase64, body.mimeType);
      send(response, 200, draft, cors);
      return;
    }
    if (request.method === "GET" && url.pathname === "/api/transactions") {
      const clientId = url.searchParams.get("clientId");
      if (staff.perms.panel === "off" && (!clientId || staff.perms.clients === "off")) {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const query = clientId
        ? db.collection("transactions").where("clientId", "==", clientId).orderBy("createdAt", "desc")
        : db.collection("transactions").orderBy("createdAt", "desc");
      const snap = await query.limit(clientId ? 1000 : 300).get();
      const clientsSnap = await db.collection("clients").get();
      const alive = new Set(
        clientsSnap.docs.filter((item) => item.data()?.active !== false).map((item) => item.id),
      );
      send(
        response,
        200,
        snap.docs
          .filter((item) => {
            const data = item.data() ?? {};
            return data.active !== false && alive.has(String(data.clientId ?? ""));
          })
          .map((item) => ({ id: item.id, ...item.data() })),
        cors,
      );
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/transactions") {
      const body = await readJson(request);
      const clientId = textField(body.clientId, 128);
      if (!clientId || (body.kind !== "receipt" && body.kind !== "profit")) {
        send(response, 400, { error: "Transacción inválida." }, cors);
        return;
      }
      if (body.kind === "receipt" && staff.perms.receipts !== "create") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      if (body.kind === "profit" && staff.perms.profit !== "edit") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const shareKey = randomBytes(16).toString("hex");
      const ref = await db.collection("transactions").add({
        clientId,
        kind: body.kind,
        createdAt: new Date().toISOString(),
        ...txFields(body),
        shareKey,
        active: true,
        createdBy: staff.uid,
      });
      send(response, 201, { id: ref.id, shareKey }, cors);
      return;
    }
    const shareRefresh = url.pathname.match(/^\/api\/transactions\/([^/]+)\/share$/);
    if (shareRefresh && request.method === "POST") {
      if (staff.perms.receipts !== "create") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      const ref = db.doc(`transactions/${pathId(shareRefresh[1])}`);
      const snap = await ref.get();
      if (!snap.exists) {
        send(response, 404, { error: "Comprobante no encontrado." }, cors);
        return;
      }
      const data = snap.data() ?? {};
      if (data.kind !== "receipt" || data.active === false) {
        send(response, 400, { error: "Solo se comparte un comprobante." }, cors);
        return;
      }
      const shareKey = randomBytes(16).toString("hex");
      await ref.update({
        shareKey,
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 200, { shareKey }, cors);
      return;
    }
    const txMatch = url.pathname.match(/^\/api\/transactions\/([^/]+)$/);
    if (txMatch && request.method === "PATCH") {
      const body = await readJson(request);
      const clientId = textField(body.clientId, 128);
      if (!clientId || (body.kind !== "receipt" && body.kind !== "profit")) {
        send(response, 400, { error: "Transacción inválida." }, cors);
        return;
      }
      const ref = db.doc(`transactions/${pathId(txMatch[1])}`);
      const snap = await ref.get();
      if (!snap.exists || snap.data()?.active === false) {
        send(response, 404, { error: "Transacción no encontrada." }, cors);
        return;
      }
      const canKind = (kind) =>
        kind === "receipt" ? staff.perms.receipts === "create" : staff.perms.profit === "edit";
      if (!canKind(body.kind) || !canKind(snap.data()?.kind)) {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      await ref.update({
        clientId,
        kind: body.kind,
        ...txFields(body),
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 204, null, cors);
      return;
    }
    if (txMatch && request.method === "DELETE") {
      if (staff.perms.clients !== "manage") {
        send(response, 403, { error: "Sin permiso." }, cors);
        return;
      }
      await db.doc(`transactions/${pathId(txMatch[1])}`).update({
        active: false,
        updatedAt: new Date().toISOString(),
        updatedBy: staff.uid,
      });
      send(response, 204, null, cors);
      return;
    }
    send(response, 404, { error: "No encontrado." }, cors);
  } catch (error) {
    if (error instanceof HttpError) {
      send(response, error.status, { error: error.message }, cors);
      return;
    }
    if (error && typeof error === "object" && "code" in error && (error.code === 5 || error.code === "not-found")) {
      send(response, 404, { error: "No encontrado." }, cors);
      return;
    }
    const message = error instanceof Error ? error.message : "Error interno.";
    const quota = message.includes("RESOURCE_EXHAUSTED") || message.includes("Quota exceeded");
    const safe = quota
      ? "Firestore agotó la cuota. Espera a que se restablezca."
      : message === "Solicitud demasiado grande." || message === "JSON inválido."
        ? message
        : "Error interno.";
    if (safe === "Error interno." || quota) console.error("BFF", message);
    send(response, safe === "Error interno." || quota ? 500 : 400, { error: safe }, cors);
  }
});

const port = Number(process.env.PORT ?? 8787);
server.listen(port, "127.0.0.1", () => {
  console.log(`BFF en http://127.0.0.1:${port} sirviendo ${webRoot}`);
});

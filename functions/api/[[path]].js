// Cloudflare Pages Function: reenvía /api/* al BFF (server/index.mjs).
// Sin esto, en Cloudflare Pages /api/* devuelve el index.html del SPA
// y la app muestra "El servidor no respondió JSON." después del login.
//
// Configurable en Cloudflare: Workers & Pages → hnl-express → Settings →
// Variables and secrets → API_ORIGIN (por ejemplo https://asdf-883-qwez.duckdns.org).

const DEFAULT_API_ORIGIN = "https://asdf-883-qwez.duckdns.org";

export async function onRequest(context) {
  const { request, env } = context;
  const origin = (env.API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/$/, "");
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, origin);

  const headers = new Headers(request.headers);
  // El BFF solo acepta CORS de su propio dominio; al ir por el proxy la
  // petición es same-origin para el navegador, así que no se reenvía Origin.
  headers.delete("Origin");
  headers.delete("Host");
  const clientIp = request.headers.get("CF-Connecting-IP");
  if (clientIp) headers.set("X-Forwarded-For", clientIp);

  const init = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  try {
    return await fetch(target.toString(), init);
  } catch {
    return new Response(JSON.stringify({ error: "No hay conexión con el servidor." }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}

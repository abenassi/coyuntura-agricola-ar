/**
 * Registra este sitio como cliente OAuth público de Argentina Data MCP y guarda su client_id en
 * src/config.ts.
 *
 * Se corre una vez por despliegue, con la URL donde va a quedar publicado el sitio (es también la
 * de vuelta del login). La de desarrollo local, http://localhost:5173/, se suma sola:
 *
 *   npm run registrar-cliente -- --redirect https://usuario.github.io/mi-informe/ --nombre "Mi informe"
 *
 * El nombre es el que lee el visitante en la pantalla de autorización.
 *
 * El client_id no es un secreto y va commiteado: el MCP sólo vuelve a las URLs registradas acá, así
 * que nadie puede usarlo para mandar visitantes a otro sitio. Usa el registro dinámico de clientes
 * de OAuth (RFC 7591); no hace falta cuenta ni key.
 */

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { MCP_BASE } from "../src/config";
import { conClientId, urlsDeVuelta } from "./config-cliente";

const RUTA_CONFIG = fileURLToPath(new URL("../src/config.ts", import.meta.url));

const redirects: string[] = [];
let nombre = "Coyuntura agrícola";
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--redirect" && args[i + 1]) redirects.push(args[++i]!);
  else if (args[i] === "--nombre" && args[i + 1]) nombre = args[++i]!;
}

if (!redirects.length) {
  console.error("Falta al menos un --redirect, por ejemplo: --redirect https://usuario.github.io/mi-informe/");
  process.exit(1);
}

let urls: string[];
try {
  urls = urlsDeVuelta(redirects);
} catch (e: unknown) {
  console.error((e as Error).message);
  process.exit(1);
}

const respuesta = await fetch(`${MCP_BASE}/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_name: nombre,
    redirect_uris: urls,
    token_endpoint_auth_method: "none",
    grant_types: ["authorization_code"],
    response_types: ["code"],
  }),
  signal: AbortSignal.timeout(30_000),
});

const cuerpo = (await respuesta.json().catch(() => ({}))) as { client_id?: string; error_description?: string };
if (!respuesta.ok || !cuerpo.client_id) {
  console.error(`El MCP rechazó el registro (HTTP ${respuesta.status}): ${cuerpo.error_description ?? "sin detalle"}`);
  process.exit(1);
}

console.log(`client_id: ${cuerpo.client_id}`);
console.log(`URLs de vuelta: ${urls.join(", ")}`);
await writeFile(RUTA_CONFIG, conClientId(await readFile(RUTA_CONFIG, "utf8"), cuerpo.client_id));
console.log("Guardado en CLIENT_ID de src/config.ts. Commitealo: no es un secreto.");

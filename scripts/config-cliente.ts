/**
 * Lo que `registrar-cliente` hace sin red: preparar las URLs de vuelta y guardar el `client_id`.
 * Está aparte para poder testearlo sin registrar nada en el MCP.
 */

/** `npm run dev`. Va siempre, para que el ingreso también ande en tu máquina. */
export const REDIRECT_LOCAL = "http://localhost:5173/";

/**
 * El MCP compara la URL de vuelta carácter por carácter, y el sitio manda la de la página misma:
 * en GitHub Pages termina en "/" (`/mi-repo` redirige a `/mi-repo/`). Sin la barra, el registro
 * sale bien y el que falla después es el visitante al ingresar.
 */
export function urlsDeVuelta(pedidas: string[]): string[] {
  const normalizadas = pedidas.map((pedida) => {
    if (!/^https?:\/\//.test(pedida) || !URL.canParse(pedida)) {
      throw new Error(`"${pedida}" no es una URL completa: tiene que empezar con https://`);
    }
    const url = new URL(pedida);
    if (!url.pathname.endsWith("/") && !url.pathname.endsWith(".html")) url.pathname += "/";
    return url.toString();
  });
  return [...new Set([...normalizadas, REDIRECT_LOCAL])];
}

/** Devuelve el texto de `src/config.ts` con el `client_id` reemplazado. */
export function conClientId(config: string, clientId: string): string {
  const linea = /^export const CLIENT_ID = "[^"]*";$/m;
  if (!linea.test(config)) throw new Error("No encontré la línea de CLIENT_ID en src/config.ts");
  return config.replace(linea, () => `export const CLIENT_ID = ${JSON.stringify(clientId)};`);
}

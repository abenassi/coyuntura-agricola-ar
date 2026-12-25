# Coyuntura agrícola

Informe de la campaña agrícola argentina para soja, maíz, trigo y girasol: producción, superficie y
rendimiento contra la campaña anterior, provincias líderes, evolución del rendimiento en los últimos
diez años, un mapa por departamento y la historia de cualquier departamento desde 1969, comparable
con otro departamento y con su provincia.

**En vivo: [agro.mymcps.dev](https://agro.mymcps.dev)**

![El informe: mapa por departamento con el detalle del departamento elegido y los cinco de mayor rinde](docs/captura.png)

Es también un **ejemplo de cómo construir una aplicación sobre [Argentina Data MCP](https://argentinadata.mymcps.dev/?ref=coyuntura-agricola)**,
un servidor MCP con datos públicos argentinos. Esta app no tiene backend propio ni guarda datos: cada
número de la página es una consulta en vivo a las tools del MCP, hecha con la cuenta del visitante.

## Qué tools del MCP usa

Los datos son las [estimaciones agrícolas del MAGyP](https://datos.magyp.gob.ar/dataset/estimaciones-agricolas)
(Sistema Integrado de Información Agropecuaria, SIIA), que el MCP sirve en cinco tools:

| Tool | Para qué la usa el informe | Llamadas |
|---|---|---|
| `siia_cultivos_disponibles` | Qué campañas hay, para el selector | 1 por visita |
| `siia_balance_campania` | Balance nacional de la campaña elegida y de la de comparación | 2 |
| `siia_ranking_provincias` | Provincias por producción, superficie o rendimiento, con su participación | 1 por cultivo y métrica |
| `siia_evolucion_rendimiento` | Rendimiento de las últimas 10 campañas, país o provincia; y 30 campañas de la provincia como referencia en "Tu departamento" | 1 por cultivo y zona |
| `siia_estimaciones_cultivo` | Todos los departamentos de una campaña, para el mapa; y toda la historia de un departamento, en "Tu departamento" | 1 por cultivo y campaña, o por cultivo y departamento |
| `consultar_cuota` | Cuántas consultas le quedan al visitante (no consume cuota) | — |

Todas se llaman igual: un `POST` JSON-RPC al endpoint del MCP con el token del visitante.

```http
POST https://argentinadata.mymcps.dev/mcp
Authorization: Bearer <token del visitante>
Content-Type: application/json
Accept: application/json, text/event-stream

{"jsonrpc":"2.0","id":1,"method":"tools/call",
 "params":{"name":"siia_ranking_provincias",
           "arguments":{"cultivo":"soja total","campania":"2024/2025","metrica":"produccion","top_n":24}}}
```

La respuesta llega como un evento SSE, y el dato está en `result.content[0].text`, serializado como JSON:

```json
{"cultivo":"soja total","campania":"2024/2025","metrica":"produccion",
 "ranking":[{"posicion":1,"provincia":"Buenos Aires","valor":15533596,"share_pct":30.39},
            {"posicion":2,"provincia":"Córdoba","valor":14628596,"share_pct":28.62}, "…"],
 "unidad":"toneladas","fuente":"MAGyP — Sistema Integrado de Información Agropecuaria (SIIA)"}
```

El cliente completo, con reintentos y manejo de errores, está en [`src/mcp/cliente.ts`](src/mcp/cliente.ts).
Las cinco llamadas, con sus argumentos, están en [`src/datos/consultas.ts`](src/datos/consultas.ts):
si querés armar otra cosa con el MCP, empezá por ahí.

### Tu departamento

Pensada para quien sigue un campo en un departamento: se elige con un buscador predictivo (o desde
el mapa, con "Ver su evolución") y muestra su historia para el cultivo elegido en rinde, producción
o superficie, en las últimas 10 o 20 campañas o desde 1969. Se puede comparar con otro departamento,
y para el rinde suma la línea de la provincia. Una consulta trae toda la historia de un departamento:
cambiar de período no consulta nada, y cambiar de variable tampoco, salvo la primera vez que se pasa
al rinde (que suma la consulta de la provincia). El link guarda el departamento
(`?depto=82042&vs_depto=82014`, con códigos INDEC), así que se puede volver directo.

El filtro por departamento de `siia_estimaciones_cultivo` es una búsqueda parcial que distingue
tildes: el sitio le pide cada departamento con el nombre exacto del SIIA
([`src/geo/nombres-siia.json`](src/geo/nombres-siia.json) tiene los cuatro que difieren del INDEC)
y se queda sólo con las filas de ese nombre.

## Por qué no hace falta ninguna API key

Un sitio estático no puede guardar un secreto. Una key metida en el JavaScript la ve cualquiera
con F12, y una restringida por dominio se usa igual desde `curl` falsificando el `Origin`. Un proxy
la esconde, pero queda como una URL pública que cualquiera puede usar para gastar la cuota del dueño.

Por eso **se autentica el visitante, no el sitio**. El botón "Ver el informe completo" usa OAuth
2.1 con PKCE, el flujo pensado para apps que corren en el navegador sin backend:

1. El sitio genera un secreto de un solo uso (`code_verifier`) y manda al visitante a la página de
   autorización del MCP con su hash.
2. El visitante entra con Google (si no tiene cuenta, se crea en ese momento; es gratis).
3. El MCP vuelve al sitio con un código, que el sitio canjea por el token presentando el secreto original.
4. El token queda en `sessionStorage` y se borra al cerrar la pestaña.

Cada consulta sale de la cuota del visitante. El plan gratuito trae 20 consultas por día: abrir el
informe usa 3 y cada pestaña que se mira, una más. El sitio no repite una consulta que ya hizo en la
misma visita y muestra cuántas quedan. El detalle está en [`src/mcp/oauth.ts`](src/mcp/oauth.ts) y en
[docs/decisiones/0001](docs/decisiones/0001-acceso-oauth-en-vivo.md).

### El otro modelo: que pague el autor

Este informe es uno de los dos patrones de acceso que muestran los ejemplos de Argentina Data. El
otro es la **[calculadora de inflación](https://github.com/abenassi/calculadora-inflacion-ar)**
([inflacion.mymcps.dev](https://inflacion.mymcps.dev)): un GitHub Action baja los datos una vez por
día con la key del autor, que sostiene todas las consultas, y el visitante no necesita cuenta.

| | Calculadora de inflación | Coyuntura agrícola |
|---|---|---|
| Quién paga las consultas | El autor del sitio, con su key | Cada visitante, con su cuenta |
| Cuándo se consulta el MCP | Una vez por día, en un GitHub Action | En vivo, en cada visita |
| Secreto | La key, en GitHub Secrets | Ninguno |
| El visitante necesita cuenta | No | Sí (se crea con Google en un clic) |
| Sirve para | Datos que cambian poco y lectura sin fricción | Consultas que dependen de lo que elige cada uno |

## Correrlo en tu máquina

```bash
git clone https://github.com/abenassi/coyuntura-agricola-ar
cd coyuntura-agricola-ar
npm install
npm run dev        # http://localhost:5173
```

El `client_id` de este repo ya acepta volver a `http://localhost`, así que podés ingresar con tu
cuenta y usar el informe completo en local.

```bash
npm test           # tests unitarios (vitest)
npm run e2e        # el informe en un navegador, con el MCP simulado desde respuestas reales
npm run verificar  # tipos + tests + build
```

## Hacé la tuya

**Este repo es una plantilla.** No hay que cargar ninguna clave ni configurar ningún secreto: cada
visitante entra con su cuenta.

1. En GitHub, apretá **Use this template → Create a new repository**. Dejalo público: con el plan
   gratuito, GitHub Pages sólo publica repos públicos.
2. En tu repo, en *Settings → Pages → Source*, elegí **GitHub Actions**. Si la primera corrida del
   workflow quedó en rojo, es porque faltaba esto.
3. Cloná tu repo y registrá tu sitio en Argentina Data. Es un solo comando, con la URL donde va a
   quedar publicado:
   ```bash
   npm install
   npm run registrar-cliente -- --redirect https://<tu-usuario>.github.io/<tu-repo>/ --nombre "<nombre de tu sitio>"
   ```
   Registra la dirección de tu sitio (y `http://localhost:5173/`, para probarlo en tu máquina) y
   guarda el `client_id` en `src/config.ts`. El nombre es el que va a leer el visitante cuando autorice
   el ingreso. No pide cuenta. Sin este paso el ingreso no funciona:
   el `client_id` que viene en el repo sólo vuelve a `agro.mymcps.dev` y a `localhost`.
4. Borrá `public/CNAME`, que es el dominio de este sitio, y en `src/config.ts` cambiá `URL_REPO` por
   la dirección de tu repo.
5. Commiteá y hacé push a `main`: el workflow testea, compila y publica en
   `https://<tu-usuario>.github.io/<tu-repo>/`.

Si después le ponés un dominio propio, configuralo en *Settings → Pages → Custom domain* (cuando
Pages publica desde Actions, el archivo `CNAME` no alcanza) y volvé a correr `registrar-cliente` con
esa URL y el mismo `--nombre`. Commiteá y pusheá el `src/config.ts` que cambia: hasta entonces, el ingreso no funciona en el
dominio nuevo.

El `client_id` **no es una clave**: dice a qué sitio volver después del ingreso y no da acceso a
nada, por eso va commiteado. Tu API key de Argentina Data, en cambio, no va en ningún archivo de este
repo ni en el navegador, y este sitio no la necesita. Si querés un sitio que use tu propia clave sin
exponerla, partí de la [calculadora de inflación](#el-otro-modelo-que-pague-el-autor).

La pantalla de autorización va a mostrar un aviso con tu dominio («Vas a conectar Argentina Data con
`<tu-usuario>.github.io`…»): es la protección contra phishing para apps que Argentina Data no conoce,
y está bien que aparezca.

## Cómo está organizado

```
src/
  config.ts              lo único que cambia entre despliegues (client_id, dominio)
  mcp/cliente.ts         llamadas JSON-RPC al MCP: memo por visita, reintentos, errores tipados
  mcp/oauth.ts           ingreso del visitante con OAuth 2.1 + PKCE
  datos/consultas.ts     una función por tool del MCP
  datos/calculos.ts      variaciones, campañas, cortes del mapa (funciones puras)
  geo/cruce.ts           cruce de los departamentos del SIIA con los polígonos del INDEC
  ui/secciones/          balance, ranking, evolución, mapa y departamento; cada pestaña carga cuando se mira
  analytics.ts           métricas de uso
public/geo/              polígonos de departamentos (INDEC), simplificados
scripts/                 registrar el cliente OAuth, preparar la geometría
tests/                   unitarios, fixtures con respuestas reales del MCP y e2e con Playwright
docs/decisiones/         por qué está hecho así
```

Stack: TypeScript y Vite sin framework, [Chart.js](https://www.chartjs.org/) para la evolución,
[Leaflet](https://leafletjs.com/) para el mapa. Nada se carga desde un CDN, y la página tiene una
política de contenido estricta: la única excepción es el script de Cloudflare Web Analytics.

### El mapa por departamento

El SIIA trae los datos por departamento pero sin geometría ni código INDEC: sólo provincia y nombre.
Los polígonos son los límites oficiales del Marco Geoestadístico Nacional del INDEC
([capa de departamentos](https://geonode.indec.gob.ar/layers/geonode_data:geonode:departamentos)),
que encajan sin huecos ni superposiciones. `npm run geometria` los baja, los simplifica respetando
los bordes compartidos y los guarda en `public/geo/` (371 KB). El cruce es por provincia y nombre
normalizados, y un test exige que todos los departamentos con datos de la última campaña encuentren
su polígono. La misma capa, a resolución completa, está en la tabla `departamentos` de Argentina Data.
Ver [docs/decisiones/0003](docs/decisiones/0003-geometria-de-departamentos.md).

## Qué mide

El sitio cuenta qué secciones se abren, qué cultivos, campañas y filtros se eligen, en qué
departamentos del mapa se hace clic y cuándo alguien se queda sin consultas. Los eventos van al
mismo MCP, sin cookies y sin guardar la IP: el visitante se cuenta con un hash que rota cada 30 días.
Una copia no manda nada: sólo emite desde `agro.mymcps.dev`. Ver [`src/analytics.ts`](src/analytics.ts).

Además, el sitio publicado pasa por el proxy de Cloudflare, que agrega su Web Analytics (visitas,
páginas, países, rendimiento; sin cookies). Es la única excepción a "sólo scripts propios" en la
política de contenido. En una copia servida desde GitHub Pages no aparece.

## Límites del dato

El SIIA publica **campañas cerradas**: hoy la más reciente es 2024/25. La campaña en curso y las
estimaciones semanales no están en el MCP. Los números son estimaciones oficiales del MAGyP y pueden
revisarse.

## Licencia

MIT. Los datos son del Ministerio de Agricultura, Ganadería y Pesca de la Nación, y los límites
departamentales del INDEC.

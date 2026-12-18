# Pipeline de renderizado y traducción

Estado: 2026-12-18 · `v0.4.1` + `Unreleased` · pin de Vencord `6955774`. Mapa del flujo
actual, ítems resueltos y backlog priorizado. No cambia contratos; si hay duda mandan
`docs/architecture.md` y el código.

## Mapa actual

### Renderizado

1. `plugin/src/smartTranslate/index.tsx:41-99` registra las cinco entradas Vencord. El
   accesorio se monta en `renderMessageAccessory` (`:70-73`); el botón del chat abre el modal
   de opciones y el menú rápido (`:88-91`).
2. `ui/TranslationAccessory.tsx:37-62` lee los ajustes con `settings.use` y se suscribe al
   store **por mensaje** con `subscribeTranslations(message.id, ...)`.
3. `ui/TranslationAccessory.tsx:67-77` renderiza `Parser.parse(translation, true, {...})`
   memoizado por traducción y `channelId`. El wrapper `.vc-st-translation` compone las clases
   nativas `markup` y `messageContent` resueltas con `findCssClassesLazy` (`:34-35`), con CSS
   de respaldo para listas, encabezados y código inline (`styles.css`).
4. `ui/TranslationAccessory.tsx:130-181` renderiza los estados loading/ready/error sin botón
   Original, con Dismiss, Retry, metadatos de idioma, aviso de placeholders faltantes y
   atributos accesibles (`role="status"`/`role="alert"`, `aria-live`, `aria-busy`); los iconos
   decorativos son `aria-hidden`.
5. `utils.ts:132-137` mantiene los stores de estado, descartes, intentados y el tracker de
   mensajes entrantes; `utils.ts:140-154` sincroniza el tracker; `utils.ts:191-224` guarda
   preferencias y lanza el lote histórico acotado; `utils.ts:249-302` orquesta traducciones de
   mensaje, salida y selección.
6. `core/store.ts:29-57` guarda un estado por `messageId`, lo oculta si cambia el contenido o
   el idioma destino y notifica solo a los suscriptores de ese mensaje. `core/autoTranslate.ts`
   concentra las guardas puras.

Puntos frágiles observados:

- La auto-traducción entrante depende del montaje del accesorio; si Discord no monta el
  accesorio de un mensaje visible, no hay disparo.
- La UI no crea `AbortController` ni tiene timeout propio en web; el helper nativo conserva su
  timeout de 30 s.

### Traducción

1. `utils.ts:68-101` resuelve la configuración del proveedor activo y adapta `fetch`/helper
   nativo; `utils.ts:103-104` reutiliza clientes y catálogo de modelos.
2. `utils.ts:116-137` llama al motor solo con el mensaje objetivo y el idioma destino; no se
   envían mensajes previos del canal ni existe ya el bloque `[CONTEXT]`.
3. `core/engine.ts:44-112`:
   - valida texto y límite de 4 000 caracteres;
   - busca en caché con clave `hash(namespace, targetLanguage, text)` (`:56`);
   - deduplica peticiones concurrentes idénticas (`:100-111`);
   - sanitiza placeholders con nonce por petición (`core/sanitizer.ts:60-80`), construye el
     prompt (`core/prompt.ts:20-45`), llama al proveedor vía scheduler y parsea la respuesta
     (`core/prompt.ts:84-102`);
   - restaura placeholders y guarda en caché solo si no faltan tokens (`:82-97`).
4. `core/prompt.ts:20-45` declara el mensaje objetivo como dato no confiable, pide JSON estricto
   y exige conservar placeholders, saltos de línea y Markdown exacto (el prompt queda en 549
   caracteres para un destino inglés). `core/sanitizer.ts:60-100` protege código, menciones,
   timestamps, URLs, emojis, `@everyone` y `@here`.
5. `core/scheduler.ts:36-97` limita a 2 peticiones concurrentes con cola FIFO y solo reintenta
   `rate-limit` (máximo 2 veces, `Retry-After` acotado a 30 s, backoff desde 500 ms).
6. `providers/openaiCompatible.ts:146-190` llama al endpoint OpenAI-compatible, mide `usage` y
   convierte errores HTTP/red en `TranslationError`; `openaiCompatible.ts:165-178` acepta
   `signal`, pero la UI nunca lo crea y en web no hay timeout propio.
7. `utils.ts:249-272` publica loading/ready/error por mensaje; `utils.ts:279-290` traduce la
   salida antes de enviar (`index.tsx:93-99`); `utils.ts:292-302` traduce selecciones.

Puntos frágiles observados:

- La salida ignora `missingPlaceholders`: si el modelo pierde una mención, URL o código, el
  mensaje se envía corrupto sin aviso (`utils.ts:279-290`).
- Si el usuario edita el mensaje mientras la traducción de salida está en vuelo,
  `onBeforeMessageSend` sobrescribe el contenido nuevo sin comprobar que siga siendo el texto
  traducido (`index.tsx:93-99`).
- Dos traducciones solapadas del mismo mensaje pueden publicar fuera de orden: el store solo
  filtra por contenido e idioma, no por versión de petición (`utils.ts:249-272`,
  `core/store.ts:40-44`).
- `restore` detecta tokens desconocidos inventados por el modelo (`core/sanitizer.ts:83-100`),
  pero `TranslationValue` solo expone `missingPlaceholders` (`core/types.ts:51-59`); la UI no
  los muestra.
- `TranslationError.retryable` incluye `server`, `network` y `timeout` (`core/errors.ts:33-38`),
  mientras el scheduler solo reintenta `rate-limit` (`core/scheduler.ts:88`).
- La clave de caché no incluye `messageId`, endpoint ni API key. Además
  `docs/architecture.md:173-176` promete `messageId` cuando es estable; código y doc no
  coinciden.
- La cola es única y FIFO: una traducción manual puede esperar detrás de un lote histórico de
  hasta 20 mensajes (`utils.ts:191-224`, `core/scheduler.ts:36-97`).
- La auto-traducción entrante espera al montaje del accesorio y no cancela trabajo obsoleto o
  descartado.

## Backlog priorizado

Cada ítem se implementa en su propia sesión/PR con test que falle primero y verificación local
+ `.vencord` cuando aplique. Los ejemplos de texto real deben anonimizarse; nunca se registran
mensajes, prompts ni `Authorization`.

### Correctitud

- **P1-C1 Salida segura.** Si hay `missingPlaceholders`, `translateOutgoing` no envía el texto
  parcial: devuelve `null`, conserva el original y muestra aviso. `onBeforeMessageSend` solo
  sustituye `message.content` si sigue siendo el texto traducido. Archivos: `utils.ts:279-290`,
  `index.tsx:93-99`. Aceptación: tests con placeholder faltante y edición durante el envío.
- **P1-C2 Respuestas tardías.** Añadir generación/versión por mensaje y descartar la respuesta
  de una petición que ya fue reemplazada; publicar solo si coincide contenido, idioma y
  configuración vigentes. Archivos: `utils.ts:249-272`, `core/store.ts:40-44`. Aceptación:
  test de dos peticiones solapadas y de cambio de idioma/ajustes durante la espera.
- **P1-C3 Timeout y cancelación.** Crear `AbortController`/timeout también en web y propagar
  la señal al fetch/helper; mapear timeout a `TranslationError("timeout")` y cancelar al
  descartar, editar o cambiar de idioma si es seguro. Archivos: `providers/openaiCompatible.ts`,
  `native.ts`, `utils.ts`. Aceptación: tests con reloj/abort inyectados y sin peticiones
  colgadas; el helper nativo conserva su timeout de 30 s.
- **P1-C4 Placeholders desconocidos y reintentos.** Exponer `unknown` en `TranslationValue` o
  tratarlo como fallo visible; alinear `retryable` con lo que realmente reintenta el scheduler
  (decidir: añadir `server`, `network`, `timeout` con tope, o dejar solo `429` y corregir la
  taxonomía). Archivos: `core/sanitizer.ts`, `core/engine.ts`, `core/errors.ts`,
  `core/scheduler.ts`. Aceptación: tests de tokens inventados y política de reintentos.
- **P1-C5 Contrato de caché.** Decidir e implementar si la clave incluye `messageId` y
  endpoint/key (sin guardar secretos en claro), o corregir la promesa de
  `docs/architecture.md:173-176`. Archivos: `core/engine.ts:56`, `docs/architecture.md`,
  `tests/unit/engine.test.ts`. Aceptación: test de invalidación y doc actualizado.

### Renderizado

- **P1-R1 Suscripción por mensaje, memoización y accesibilidad — Hecho (2026-12-18).**
  `core/store.ts` notifica solo a los suscriptores del mensaje afectado; `ui/TranslationAccessory.tsx`
  usa `subscribeTranslations(message.id, ...)` y memoiza `Parser.parse` por traducción y
  `channelId`; el wrapper usa las clases nativas `markup`/`messageContent` con CSS de respaldo;
  los estados exponen `role="status"`/`role="alert"`, `aria-live` y `aria-busy`, y los iconos
  decorativos son `aria-hidden`. Evidencia: PR #23 (`20fb5c0`), tests
  `tests/unit/styles.test.ts`, `tests/unit/store.test.ts` y `tests/unit/prompt.test.ts`,
  `pnpm verify`, cobertura y matriz `.vencord` verdes; prueba manual en Discord confirmada.

### Velocidad de llamadas y traducciones

- **P1-L1 Medir y acelerar el envío y la recepción.** El envío espera la traducción completa
  (`index.tsx:93-99`) y la recepción comparte una cola FIFO con el lote histórico
  (`core/scheduler.ts:36-97`). Plan:
  1. instrumentar tiempos por etapa (espera en cola, proveedor, parseo/restauración, total)
     con reloj inyectable y solo métricas agregadas; nunca contenido, prompts ni cabeceras;
  2. priorizar peticiones interactivas (botón, envío, selección) sobre automáticas/históricas
     y saltar o cancelar trabajo de mensajes descartados/obsoletos;
  3. medir p50/p95 y tokens sobre un conjunto fijo de fixtures antes/después; evaluar coste de
     tamaño de prompt, `max_tokens`, reintentos y modelo/proveedor;
  4. considerar streaming solo si no rompe el contrato JSON ni la restauración exacta.
  Aceptación: benchmark reproducible sin datos sensibles y mejora de latencia sin regresión
  de calidad; presupuesto de prompt y concurrencia siguen cubiertos por tests.

### Calidad de traducción

- **P1-Q1 Preservar alargamientos, risas e interjecciones.** El prompt debe conservar la
  forma expresiva y adaptar solo lo necesario: `xdddddddd` debe quedarse como `xdddddddd`
  (no `LMAO`) y `yesssss` debe pasar a `siiiii` conservando la elongación, nunca colapsar a
  `sí` ni cambiar por un acrónimo. Archivos: `core/prompt.ts:20-45` (mantener presupuesto del
  prompt: `tests/unit/prompt.test.ts:22-36`), `evals/cases.json`, `tests/evals/quality.test.ts`,
  `docs/testing.md`, skill `translation-quality`. Aceptación: regla compacta + fixtures con
  etiquetas nuevas (`elongated-laughter`, `elongated-affirmation`) y salida prohibida
  (`LMAO`, `sí` sin elongación); eval live manual antes/después.
- **P1-Q2 Vocativos y slang sensible al contexto.** Palabras como `babe` suelen quedar mal
  como `nena` cuando el equivalente natural es `cariño` (u otro según tono/contexto); reunir
  un corpus anonimizado de errores reportados por el usuario y convertirlo en fixtures y
  criterios de evaluación. No meter un diccionario fijo que infle el prompt: la regla debe
  pedir equivalencia natural según contexto y el eval debe cubrir varios vocativos/slang.
  Archivos: `core/prompt.ts`, `evals/cases.json`, `docs/prompts.md`, skill `translation-quality`.
  Aceptación: fixtures nuevos (`vocative`, `slang-mismatch`) y mejora medida en live eval; sin
  superar el presupuesto de prompt.

## Orden sugerido para las próximas sesiones

1. P1-C1, P1-C2, P1-C3 y P1-C4 (correctitud y seguridad del envío).
2. P1-L1 (latencia con medición antes/después).
3. P1-Q1 y P1-Q2 (prompt, fixtures y eval live manual).
4. P1-C5 (decisión de caché y actualización de contrato).

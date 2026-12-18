# Roadmap

Seguimiento de correcciones y mejoras acordadas. Regla: marca `- [x]` solo con
evidencia de la misma sesión (test que falla sin el cambio y comando ejecutado).
Una opción por sesión/PR, en el orden listado.

Decisiones tomadas (2026-12-16, actualizadas 2026-12-17):

- El icono del chat abre un **modal** con auto-traducción de salida y de entrada; el clic
  derecho abre un menú rápido con ambas opciones marcables.
- Avatar del autor: ID de Discord `151008460304023562` (Vencord solo resuelve avatares
  de Discord en `authors`).
- Proveedor: API key, modelo y endpoint se almacenan **por proveedor**.
- Límites: contador local diario + ventana de contexto/máx. salida del modelo, más
  cuota de cabeceras si el proveedor la expone; no se promete cuota diaria del proveedor.

Bloque visual (6.1, 6.2, 6.3, 6.4 y 4): **cerrado** en el PR #15 (`feat/ui-polish`),
probado en Discord y con `pnpm verify` + matriz de `.vencord` verdes. El ítem 7 quedó cerrado
el 2026-12-16. Los ítems 1a, 1b, 2, 3, 5 y 1c se cerraron el 2026-12-17 en la rama
`feat/roadmap-next` con la matriz de verificación local.

## Pipeline de renderizado y traducción

Detalle, mapa de código y criterios de aceptación: [`docs/pipeline.md`](pipeline.md). P1-R1 se
implementó en el PR #23; el resto se trabajará en sesiones nuevas, un ítem por PR.

| # | Ítem | Estado | Depende de |
| --- | --- | --- | --- |
| P1-C1 | Salida segura con placeholders y guarda de edición | Hecho | - |
| P1-C2 | Descartar respuestas tardías por generación | Pendiente | - |
| P1-C3 | Timeout y cancelación en web/helper | Pendiente | - |
| P1-C4 | Placeholders desconocidos y política de reintentos | Pendiente | - |
| P1-C5 | Contrato de caché (messageId/endpoint/key) | Pendiente | - |
| P1-C6 | Fuga de delimitadores con nonce en la respuesta | Hecho | - |
| P1-R1 | Suscripción por mensaje, memoización, accesibilidad y Markdown nativo | Hecho | - |
| P1-L1 | Medir y acelerar llamadas y traducciones enviadas/recibidas | Pendiente | - |
| P1-Q1 | Preservar alargamientos/risas (`xdddddddd`, `yesssss`→`siiiii`) | Pendiente | - |
| P1-Q2 | Vocativos/slang por contexto (`babe`→`cariño`) y corpus anonimizado | Pendiente | - |
| P1-Q3 | Eco de palabras ambiguas (`yo`→`I`) y fixtures de voz fuente | Parcial | - |

## Estado

| # | Ítem | Estado | Depende de |
| --- | --- | --- | --- |
| 6.1 | `.vc-st-accessory` con superficie y borde nativos de Discord (`8px`) | Hecho | — |
| 6.2 | Botones "descartar" y "reintentar" uniformes y neutros (Original eliminado en 2026-12-18) | Hecho | — |
| 6.4 | Bandera del idioma traducido | Hecho | — |
| 6.3 | Aura rainbow en el botón del chat | Hecho | — |
| 7 | API key, modelo y endpoint por proveedor + migración | Hecho | — |
| 1a | Deduplicar peticiones en vuelo y reutilizar cliente | Hecho | — |
| 3 | Catálogo de modelos por proveedor y key | Hecho | 7 |
| 1b | Cola de concurrencia y reintento en 429 | Hecho | — |
| 2 | Auto-traducción de mensajes entrantes + icono del chat | Hecho | 1b |
| 5 | Contador diario de tokens y límites por modelo | Hecho | 3 |
| 1c | Recorte de prompt/`max_tokens` y caché DNS | Hecho | Medir |
| 4 | Avatar del autor en Discord | Hecho | — |

## Detalle

### 6.1 — Superficie de la tarjeta

- Aceptación: `.vc-st-accessory` usa solo tokens semánticos (`--background-base-low`,
  `--border-subtle`, `--text-default`) con `border: 1px solid var(--border-subtle)` y
  `border-radius: 8px`; sin acento lateral ni tintes azulados fijos.
- Evidencia (2026-12-16): `styles.css`, tests
  `renders the translation card with native Discord surfaces` y
  `keeps the accessory free of hardcoded indigo tints`, `pnpm verify` verde. Se sustituyó
  el radio asimétrico `4px 8px 8px 4px` y la barra `--brand-500` por un borde neutro
  uniforme en los cuatro lados.

### 6.2 — Acciones de la tarjeta

- Aceptación: "descartar" y "reintentar" comparten métricas (padding, `font-size`, radio) y
  estilo: fondo `--button-secondary-background` desde reposo, borde `--border-subtle`, texto
  `--interactive-active`, hover `--button-secondary-background-hover` con
  `transition: background-color 0.15s ease`; la etiqueta de idioma usa
  `--background-tertiary` con `--text-muted`. El botón "Original" se eliminó el 2026-12-18
  junto con su estado, su CSS y sus claves i18n.
- Evidencia (2026-12-16): `.vc-st-badge` / `-muted` / `-interactive` en `styles.css`,
  `ui/TranslationAccessory.tsx` (reintentar pasó de `link-button` a badge), test
  `styles accessory actions as quiet native buttons`, `pnpm verify` verde. Evidencia
  2026-12-18: `tests/unit/styles.test.ts` ("removes the Original toggle and its stylesheet")
  y `tests/unit/i18n.test.ts`.

### 6.4 — Bandera del idioma

- Aceptación: el idioma de origen muestra una bandera derivada del código, con
  alternativa para códigos sin bandera.
- Evidencia (2026-12-16): `languageFlag()` en `core/languages.ts`, render en
  `ui/TranslationAccessory.tsx`, test en `tests/unit/languages.test.ts`, `pnpm verify` verde.

### 6.3 — Aura rainbow

- Aceptación: solo los botones de SmartTranslate (`.vc-chatbar-button:has(.vc-st-icon)`)
  muestran el aura; respeta `prefers-reduced-motion`; sin clases hash de Discord.
- Evidencia (2026-12-16): réplica propia en 4 capas en `styles.css` (aura exterior con
  `@property --vc-st-aura-angle`, superficie con hover translúcido, foco radial que sigue
  al cursor con variables CSS, icono blanco encima) y seguimiento del puntero en
  `ui/ChatBarButton.tsx`; tests en `tests/unit/styles.test.ts` (incluye "sin clases
  hash"), `pnpm verify` verde. Se descartó usar el botón `expressive` interno de Discord
  por fragilidad entre builds.

### 7 — Credenciales por proveedor

- Aceptación: cambiar de proveedor conserva y restaura su API key, modelo y endpoint;
  la `apiKey` heredada se migra al proveedor activo y se vacía.
- Evidencia (2026-12-16): `providers/credentials.ts` (`credentialSettingKey`,
  `activeProviderSettings`, `legacyCredentialPatch`, `migrateLegacyCredentials`), ajustes
  planos por proveedor en `settings.tsx` visibles solo para el proveedor activo, campos
  heredados ocultos y migrados en `start()` de `index.tsx`, consumo desde `utils.ts` y
  `ui/ChatBarButton.tsx`. Tests en `tests/unit/credentials.test.ts` (incluye wiring de
  ajustes e idempotencia), `pnpm verify` verde y matriz de `.vencord/` verde.

### 1a, 1b, 1c — Rendimiento

- 1a: dos traducciones idénticas concurrentes comparten una sola petición.
- 1b: cola con concurrencia limitada y reintento ante 429 usando `retryAfterMs`.
- 1c: medir antes/después; reducir `max_tokens` y entradas del prompt; caché DNS en
  `native.ts` con TTL corto manteniendo la validación de direcciones.
- Evidencia 1a (2026-12-17): `core/engine.ts` deduplica por clave de caché con promesa
  compartida y `finally`, clona resultados y no deduplica llamadas con `AbortSignal`;
  `providers/clientCache.ts` reutiliza el cliente por proveedor/endpoint/modelo/key sin
  copiar API keys a las claves. Tests en `tests/unit/engine.test.ts` (concurrentes, error,
  señal) y `tests/unit/clientCache.test.ts`.
- Evidencia 1b (2026-12-17): `core/scheduler.ts` limita a 2 peticiones FIFO, reintenta solo
  `rate-limit` (máx. 2 veces) con `Retry-After` limitado a 30 s y backoff exponencial desde
  500 ms, con `sleep` inyectado; `utils.ts` comparte el scheduler. Tests en
  `tests/unit/scheduler.test.ts` y ruteo en `engine.test.ts`.
- Evidencia 1c (2026-12-17): medición sobre los 12 casos de `evals/cases.json` (estimación
  chars/4): prompt medio 892 → 795 caracteres (223 → 199 tokens aprox.), máximo 1 104 → 1 007,
  contexto vacío 801 → 704; prompt de sistema 653 → 556 caracteres y 7 → 5 reglas. `max_tokens`
  fijo 1 024 → adaptativo `clamp(ceil((system + user) / 2), 256, 1024)`: ~398 tokens de media
  en los casos medidos (–61 %), techo 1 024 para mensajes largos; overrides explícitos siguen
  ganando. `native.ts` cachea solo resoluciones públicas validadas durante 30 s, revalida en
  cada acierto y nunca cachea fallos ni direcciones privadas (`DNS_CACHE_TTL_MS`,
  `createDnsCache`). Tests en `tests/unit/prompt.test.ts`, `providers.test.ts` y
  `native.test.ts`; medición registrada en este documento. `pnpm verify` + matriz `.vencord`
  verdes.

### 2 — Auto-traducción entrante

- Aceptación: con la opción activa, solo se traducen automáticamente los mensajes
  **nuevos** recibidos tras activarla; no traduce el historial cargado, mensajes propios,
  ya traducidos/en error, descartados ni ya intentados; respeta la cola de concurrencia.
  El límite de mensajes recientes existentes es explícito (`0–20`, `0` por defecto), se
  aplica una sola vez al guardar el modal en el canal actual y nunca al hacer scroll o
  cambiar de canal. El icono del chat abre el modal; el clic derecho ofrece un menú rápido
  para alternar salida y entrada sin abrirlo.
- Evidencia (2026-12-17): `core/autoTranslate.ts` (`shouldAutoTranslate`, `isOwnMessage`,
  `createDismissalStore`, `createAttemptedStore`, `createIncomingTracker`,
  `selectHistoryBatch`, `clampHistoryLimit`), ajuste `autoTranslateIncoming` por defecto
  `false` con `onChange` que sincroniza la línea base, `incomingHistoryLimit` (slider
  `0/5/10/15/20`); `ui/TranslationAccessory.tsx` observa el canal, comprueba mensaje nuevo e
  intentado y dispara con `silent: true`; `ui/ChatBarButton.tsx` abre
  `ui/AutoTranslateModal.tsx` con `Switch` para salida/entrada y `Select` del límite;
  `ui/AutoTranslateMenu.tsx` usa `ContextMenuApi.openContextMenu` +
  `Menu.MenuCheckboxItem` para alternar ambas opciones y abrir el modal; `utils.ts` guarda
  resultados intentados y ejecuta el lote histórico acotado una sola vez. Tests en
  `tests/unit/autoTranslate.test.ts` (guardas, tracker, intentados, selección histórica,
  límite y wiring); `pnpm verify` + matriz `.vencord` verdes. Probado en Discord por el
  usuario el 2026-12-17: modal, clic derecho, solo mensajes nuevos, historial acotado una vez
  y sin retraducción automática confirmados.

### 3 — Catálogo de modelos

- Aceptación: "Detectar modelos" lista los modelos de chat del proveedor con la key
  configurada y permite elegir uno; la lista se cachea en memoria; nunca viaja la key
  en la URL.
- Evidencia (2026-12-17): `providers/models.ts` deriva `GET /models` del endpoint, exige
  HTTPS sin credenciales, borra query/hash, envía la key solo en `Authorization`, filtra
  modelos no-chat, lee ventana de contexto/máx. salida y cachea éxitos en memoria por
  proveedor/endpoint/key (fallos no se cachean); `ui/ModelCatalog.tsx` + ajuste
  `modelCatalog` con botón "Detectar modelos" y `Select`; i18n EN/ES. Tests en
  `tests/unit/models.test.ts`; `pnpm verify` + matriz `.vencord` verdes.

### 5 — Tokens y límites

- Aceptación: el cliente devuelve `usage`; los ajustes muestran tokens del día y
  ventana de contexto/máx. salida del modelo; el contador se reinicia al cambiar de día.
- Evidencia (2026-12-17): `ChatCompletionClient` devuelve `{ content, usage? }`
  (`core/types.ts`), `providers/openaiCompatible.ts` normaliza `prompt_tokens`/
  `completion_tokens`/`total_tokens` y alias `input_tokens`/`output_tokens`; `core/engine.ts`
  llama `onUsage` una vez por respuesta real (caché = 0, deduplicadas = 1); `core/usage.ts`
  guarda solo contadores y día local en ajustes ocultos y reinicia a medianoche local;
  `ui/UsageSummary.tsx` muestra tokens del día y límites del modelo detectado; i18n EN/ES.
  Tests en `tests/unit/usage.test.ts`, `providers.test.ts` y `engine.test.ts`; `pnpm verify`
  + matriz `.vencord` verdes.

### 4 - Avatar del autor

- Aceptación: `authors` usa el ID `151008460304023562`.
- Evidencia (2026-12-16): `index.tsx`, test en `tests/unit/repo.test.ts`,
  `pnpm verify` verde.

### P1-R1 - Renderizado, accesibilidad y Markdown nativo

- Aceptación: `TranslationAccessory` se suscribe por mensaje, memoiza `Parser.parse`, compone
  las clases nativas `markup`/`messageContent` con CSS de respaldo para listas, encabezados y
  código inline, elimina el botón Original y expone estados accesibles con iconos decorativos
  ocultos.
- Evidencia (2026-12-18): PR #23 (`20fb5c0`), cambios en `ui/TranslationAccessory.tsx`,
  `core/store.ts`, `styles.css` y `ui/ChatBarButton.tsx`; tests en `tests/unit/styles.test.ts`,
  `tests/unit/store.test.ts` y `tests/unit/prompt.test.ts`; `pnpm verify`, cobertura y matriz
  `.vencord` verdes; prueba manual en Discord confirmada.

### P1-C1 - Salida segura con placeholders y guarda de edición

- Aceptación: si `missingPlaceholders` no está vacío, `translateOutgoing` devuelve `null`,
  conserva el original y muestra aviso; `onBeforeMessageSend` solo sustituye
  `message.content` si sigue siendo el texto capturado antes de esperar la traducción.
- Evidencia (2026-12-18): `core/outgoing.ts` (`resolveOutgoingTranslation`,
  `applyOutgoingTranslation`), `utils.ts` con aviso `toast.outgoingMissingPlaceholders`
  (EN/ES), `index.tsx` delega en la guarda de edición; test nuevo
  `tests/unit/outgoing.test.ts` (falló primero por módulo ausente y cubre placeholders,
  edición en vuelo, `null`, contenido vacío y wiring); `pnpm verify`, `pnpm test:coverage` y
  matriz `.vencord` verdes (`test:ts`, `lint`, `buildStandalone --dev`).

### P1-C6 - Fuga de delimitadores con nonce en la respuesta

- Aceptación: si el modelo devuelve toda la traducción envuelta en `<<<nonce` / `nonce>>>`,
  se quita solo el par externo y sus saltos de línea separadores; cualquier otro delimitador
  con ese nonce, uno desbalanceado o un resultado vacío falla como `bad-response` antes de
  restaurar o cachear; `<<<`/`>>>` sin nonce y los tokens `[[ST_...]]` quedan intactos.
- Evidencia (2026-12-18): `core/framing.ts` (`stripResponseFraming`), aplicado en
  `core/engine.ts` tras `parseResponse` y antes de `restore`; `createSafeNonce` rechaza
  cualquier aparición del nonce en el texto fuente; tests nuevos en
  `tests/unit/framing.test.ts` y casos en `tests/unit/engine.test.ts` y `sanitizer.test.ts`
  (fallaron primero por módulo ausente y por aceptar la fuga); `pnpm verify`,
  `pnpm test:coverage` y matriz `.vencord` verdes (`test:ts`, `lint`,
  `buildStandalone --dev`).

### P1-Q3 - Eco de palabras ambiguas (`yo` → `I`)

- Aceptación: fixtures `ambiguous-short-word` (`yo` es→en) y `cognate-trap` (`red` en→es)
  marcados con `mustDifferFromSource`; el harness detecta eco exacto normalizando mayúsculas
  y espacios; el prompt prohíbe copiar palabras fuente válidas en destino sin superar el
  presupuesto (6 reglas, 557 caracteres); eval live manual antes/después.
- Evidencia parcial (2026-12-18): `core/prompt.ts` regla 2 reescrita y prompt compactado a
  557 caracteres; `evals/cases.json` con 14 casos; `tests/evals/quality.test.ts`,
  `tests/evals/live.test.ts` y `tests/evals/echo.ts`; test rojo inicial en
  `tests/unit/prompt.test.ts`; `pnpm verify` verde. **Pendiente:** eval live manual
  antes/después; no hay `EVAL_ENDPOINT`, `EVAL_MODEL` ni `EVAL_API_KEY` en el entorno de esta
  sesión, por eso el ítem queda Parcial y no Hecho.

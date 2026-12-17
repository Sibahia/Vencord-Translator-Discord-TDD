# Roadmap

Seguimiento de correcciones y mejoras acordadas. Regla: marca `- [x]` solo con
evidencia de la misma sesión (test que falla sin el cambio y comando ejecutado).
Una opción por sesión/PR, en el orden listado.

Decisiones tomadas (2026-12-16):

- El icono del chat alterna la auto-traducción de mensajes **entrantes**; la salida
  sigue en ajustes.
- Avatar del autor: ID de Discord `151008460304023562` (Vencord solo resuelve avatares
  de Discord en `authors`).
- Proveedor: API key, modelo y endpoint se almacenan **por proveedor**.
- Límites: contador local diario + ventana de contexto/máx. salida del modelo, más
  cuota de cabeceras si el proveedor la expone; no se promete cuota diaria del proveedor.

Bloque visual (6.1, 6.2, 6.3, 6.4 y 4): **cerrado** en el PR #15 (`feat/ui-polish`),
probado en Discord y con `pnpm verify` + matriz de `.vencord` verdes. El ítem 7 quedó cerrado
el 2026-12-16. Los ítems 1a, 1b, 1c, 3, 2 y 5 siguen pendientes en el orden de la tabla.

## Estado

| # | Ítem | Estado | Depende de |
| --- | --- | --- | --- |
| 6.1 | `.vc-st-accessory` con superficie y borde nativos de Discord (`8px`) | Hecho | — |
| 6.2 | Botones "original", "descartar" y "reintentar" uniformes y neutros | Hecho | — |
| 6.4 | Bandera del idioma traducido | Hecho | — |
| 6.3 | Aura rainbow en el botón del chat | Hecho | — |
| 7 | API key, modelo y endpoint por proveedor + migración | Hecho | — |
| 1a | Deduplicar peticiones en vuelo y reutilizar cliente | Pendiente | — |
| 3 | Catálogo de modelos por proveedor y key | Pendiente | 7 |
| 1b | Cola de concurrencia y reintento en 429 | Pendiente | — |
| 2 | Auto-traducción de mensajes entrantes + icono del chat | Pendiente | 1b |
| 5 | Contador diario de tokens y límites por modelo | Pendiente | 3 |
| 1c | Recorte de prompt/`max_tokens` y caché DNS | Pendiente | Medir |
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

- Aceptación: "original", "descartar" y "reintentar" comparten métricas (padding,
  `font-size`, radio) y estilo: fondo `--button-secondary-background` desde reposo,
  borde `--border-subtle`, texto `--interactive-active`, hover
  `--button-secondary-background-hover` con `transition: background-color 0.15s ease`;
  la etiqueta de idioma usa `--background-tertiary` con `--text-muted`.
- Evidencia (2026-12-16): `.vc-st-badge` / `-muted` / `-interactive` en `styles.css`,
  `ui/TranslationAccessory.tsx` (reintentar pasó de `link-button` a badge),
  test `styles accessory actions as quiet native buttons`, `pnpm verify` verde.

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

### 2 — Auto-traducción entrante

- Aceptación: con la opción activa, los mensajes visibles se traducen solos; el icono
  del chat la activa/desactiva; no traduce mensajes propios, ya traducidos o en error;
  respeta la cola de concurrencia.

### 3 — Catálogo de modelos

- Aceptación: "Detectar modelos" lista los modelos de chat del proveedor con la key
  configurada y permite elegir uno; la lista se cachea en memoria; nunca viaja la key
  en la URL.

### 5 — Tokens y límites

- Aceptación: el cliente devuelve `usage`; los ajustes muestran tokens del día y
  ventana de contexto/máx. salida del modelo; el contador se reinicia al cambiar de día.

### 4 — Avatar del autor

- Aceptación: `authors` usa el ID `151008460304023562`.
- Evidencia (2026-12-16): `index.tsx`, test en `tests/unit/repo.test.ts`,
  `pnpm verify` verde.

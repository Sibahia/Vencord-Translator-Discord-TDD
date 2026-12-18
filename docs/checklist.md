# Checklist

Estado verificado: 2026-12-18 · versión `0.4.2` · pin de Vencord `6955774`.

Regla: marca `- [x]` solo con evidencia de la misma sesión (comando ejecutado o
`path:line`). Porcentaje de bloque = ítems marcados / ítems totales; global = suma
ponderada. Los ítems sin marcar se consolidan en **Deuda abierta**, así el checklist mide
alcance cumplido y la deuda queda como trabajo explícito.

Correcciones y mejoras en curso: ver `docs/roadmap.md`.

## Progreso

| # | Bloque | Peso | % | Aporte |
| --- | --- | --- | --- | --- |
| 1 | Núcleo puro `core/` + `providers/` | 20 % | 100 % | 20,0 |
| 2 | Entradas Vencord, settings y helper nativo | 20 % | 100 % | 20,0 |
| 3 | P3 — feedback y recuperación | 10 % | 100 % | 10,0 |
| 4 | P4 — evals de calidad | 10 % | 100 % | 10,0 |
| 5 | Pruebas y cobertura | 15 % | 100 % | 15,0 |
| 6 | CI/CD y release | 10 % | 100 % | 10,0 |
| 7 | Seguridad | 5 % | 100 % | 5,0 |
| 8 | Documentación y skills | 5 % | 100 % | 5,0 |
| 9 | Verificación local contra Vencord | 5 % | 100 % | 5,0 |
| | **Global** | **100 %** | | **100,0 %** |

## 1. Núcleo puro — 20 %

- [x] Sanitizer con nonce por petición y restauración exacta (`core/sanitizer.ts`).
- [x] Prompt con el mensaje objetivo delimitado como no confiable y JSON estricto (`core/prompt.ts`).
- [x] Caché LRU/TTL, taxonomía de errores e idiomas (sin contexto de canal).
- [x] Motor `sanitize → request → restore → cache` con `TranslationError` tipado.
- [x] Estado por mensaje (`core/store.ts`) y sonda de configuración (`providers/probe.ts`).

## 2. Entradas Vencord — 20 %

- [x] `messagePopoverButton`, `contextMenus["message"]`, `renderMessageAccessory`,
      `chatBarButton` y `onBeforeMessageSend` registrados (`index.tsx:41-81`).
- [x] Traducción de la selección de texto desde el menú contextual (`index.tsx:19-39`).
- [x] Ajustes: proveedor, API key, endpoint/modelo, idioma destino, auto-traducción entrante/saliente, límite de historial reciente, catálogo de modelos y consumo diario (sin ajustes de contexto de canal).
- [x] Botón de la barra de chat: clic izquierdo abre el modal de auto-traducción (salida/entrada y límite 0–20) y clic derecho un menú rápido con ambas opciones marcables.
- [x] Botón **Test connection** (`settings.tsx:41-48`).
- [x] Helper nativo HTTPS-only, sin redirects, sin hosts privados y con timeout (`native.ts`).
- [x] Accesorio con estados loading/ready/error, sin botón Original, descartar, Retry, texto renderizado con `Parser.parse` y clases nativas `markup`/`messageContent`, CSS de respaldo para listas/encabezados/código inline y layout en columna.
- [x] Protección de `@everyone`/`@here`, saltos de línea y Markdown; suscripciones por mensaje y accesibilidad (`role="status"`, `aria-live`, `aria-busy`, iconos decorativos ocultos).

## 3. P3 — feedback y recuperación — 10 %

- [x] Retry inline que reejecuta con la configuración vigente (`utils.ts:122-125`).
- [x] Prueba de conexión de un solo viaje, sin traducir un mensaje real.
- [x] `tests/unit/store.test.ts` cubre transiciones, invalidación y unsubscribe.
- [x] `tests/unit/probe.test.ts` cubre una petición, recorte y propagación de errores.

## 4. P4 — evals de calidad — 10 %

- [x] `evals/cases.json` con doce casos etiquetados y cobertura de etiquetas requeridas.
- [x] Invariantes offline: placeholders, un par de delimitadores alrededor del mensaje objetivo, idioma y presupuesto de 4 000 caracteres.
- [x] `tests/evals/live.test.ts` opt-in, `skipped` sin claves, nunca imprime contenido.
- [x] `docs/testing.md` y la skill `translation-quality` documentan ambos modos.

## 5. Pruebas y cobertura — 15 %

- [x] Suite única verde sin red: 363 pasados, 12 skipped (live).
- [x] `pnpm typecheck` sin errores.
- [x] `pnpm lint:repo` sin warnings.
- [x] Tests adversariales de fixtures y `native.ts` sin Electron.
- [x] Guards de eficiencia: payload, número de mensajes, truncado y "cache hit no llama".
- [x] Umbrales 85 % líneas/funciones y 80 % ramas configurados.
- [x] Cobertura medida: 98,64 % líneas, 92,15 % ramas, 95,55 % funciones, 96,78 % sentencias.
- [x] Evals offline dentro de `pnpm test`; live fuera de PRs.
- [x] Invariantes de repositorio (AGENTS.md, pin, cero dependencias, pureza de `core/`).
- [x] Sin dependencias de runtime ni inferencia local.
- [x] Cobertura ejecutada en CI: el job `test` corre `pnpm test:coverage`.

## 6. CI/CD y release — 10 %

- [x] Jobs `test`, `typecheck`, `lint` y `build` verdes contra el pin.
- [x] `gitleaks` en CI y `.env*` ignorado.
- [x] Acciones fijadas por SHA y `permissions` mínimos.
- [x] Lockfiles de pnpm y de Vencord versionados.
- [x] Ruleset de tags `v*` sin bypass (deletion + update prohibidos).
- [x] Release `v0.4.2` con `vencord-dist.zip`, `smartTranslate.zip`, `SmartTranslate-Setup.zip` y `SHA256SUMS`.
- [x] Atestación de procedencia del artefacto.
- [x] Workflow de release reproducible desde el tag.
- [x] Verificación de `index.tsx` antes de empaquetar.
- [x] El workflow de release publica `vencord-dist.zip` (Vencord compilado con el plugin).

## 7. Seguridad — 5 %

- [x] Nunca se registran prompts, contenido, cuerpos ni `Authorization`.
- [x] Sin secretos en el repositorio; `gitleaks` bloquea hallazgos.
- [x] El helper nativo exige `https:`, rechaza credenciales, loopback y rangos privados.
- [x] El helper resuelve el hostname y rechaza direcciones privadas, CGNAT y reservadas.
- [x] La API key no aparece en mensajes de error.
- [x] Los docs de seguridad coinciden con los controles implementados, con el riesgo residual.

## 8. Documentación y skills — 5 %

- [x] `docs/architecture.md`, `docs/testing.md`, `docs/security.md`, `docs/workflow.md`,
      `docs/upstream.md`, `docs/checklist.md`.
- [x] `README.md` y `README.es.md`.
- [x] `CHANGELOG.md` con `0.4.2` y `Unreleased`.
- [x] Seis skills de proyecto documentadas en `docs/workflow.md` (test de invariantes).
- [x] Agentes y comandos en `.opencode/`.
- [x] Sin deriva doc ↔ código en seguridad, testing, instalación y presets.

## 9. Verificación local contra Vencord — 5 %

- [x] `pnpm test:ts` verde en `.vencord/` (2026-12-18).
- [x] `pnpm lint` verde en `.vencord/` (2026-12-18).
- [x] Checkout en el commit pin `6955774` (`pnpm sync`).
- [x] Copia sincronizada igual a `plugin/src/smartTranslate`.
- [x] `pnpm buildStandalone --dev` verde con el plugin dentro (2026-12-18).
- [x] Prueba manual en Discord (2026-12-17): modal de opciones, menú rápido con clic derecho, auto-traducción solo de mensajes nuevos, historial acotado una vez y sin retraducción automática.
- [x] Prueba manual en Discord (2026-12-18): renderizado nativo de encabezados, listas anidadas, negrita y código inline, sin botón Original.

## Deuda abierta

Sin deuda del alcance `0.4.2`: D1-D8 cerradas el 2026-12-14.

Trabajo nuevo pendiente para próximas sesiones en `docs/roadmap.md` y `docs/pipeline.md`:
pipeline de renderizado/traducción (P1-C2..C5), velocidad de envío/recepción (P1-L1) y
calidad de traducción (P1-Q1, P1-Q2 y la eval live manual pendiente de P1-Q3). P1-C1, P1-C6
y P1-R1 quedaron hechos el 2026-12-18; P1-Q3 está implementado en código con `pnpm verify`
verde. No altera el porcentaje del alcance actual.

## Definición de "listo para usuarios"

- [x] D1, D2 y D3 cerradas (pin reproducible, cobertura bloqueante, artefacto instalable).
- [x] D4-D8 cerradas: los docs describen lo que el código hace.
- [x] `pnpm verify` y la matriz de `.vencord` verdes en el mismo commit del tag.

## Cómo actualizar

1. Ejecuta la comprobación que respalda el ítem; no marques de memoria.
2. Marca el ítem y recalcula su bloque: `marcados / totales`.
3. Recalcula el global: `Σ (peso × % del bloque)`.
4. Si un ítem deja de cumplirse, desmárcalo y abre la deuda correspondiente.

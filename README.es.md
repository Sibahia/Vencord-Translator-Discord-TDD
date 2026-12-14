# SmartTranslate

Traductor contextual de Discord para [Vencord](https://github.com/Vendicated/Vencord).

En lugar de traducir palabra por palabra, SmartTranslate envía los mensajes recientes del
canal como *contexto de tono* al modelo y traduce solo el mensaje objetivo. La jerga, el
sarcasmo, los memes, las groserías y la intención sobreviven a la traducción. Los bloques de
código, menciones, emojis personalizados y URLs se reemplazan por tokens opacos antes de la
petición y se restauran después.

> Estado: `0.2.0`. El plugin apunta a Vencord `main` en el commit fijado en
> [`vencord.lock.json`](vencord.lock.json); las versiones empaquetadas están en
> [Releases](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases).

## Características

- Traducción contextual con cualquier endpoint compatible con OpenAI (presets Groq, Gemini
  y OpenRouter, más endpoint personalizado).
- Cinco puntos de entrada: popover del mensaje, menú contextual, accesorio inline, botón de
  la barra de chat y auto-traducción antes de enviar.
- Preservación de sintaxis de Discord: bloques de código, código inline, menciones, emojis
  personalizados y URLs.
- Contexto acotado (cantidad de mensajes y truncado configurables) con caché LRU en memoria;
  editar un mensaje invalida su entrada.
- Sin dependencias nuevas en Vencord, sin inferencia local, sin telemetría.

## Instalación

### Desde un release (sin compilar)

1. Descarga `vencord-dist.zip` del [último release](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases)
   y el [Vencord Installer CLI](https://github.com/Vencord/Installer/releases) para tu sistema.
2. Extrae `vencord-dist.zip`; contiene la carpeta `dist/` ya compilada.
3. Instala ese build en Discord apuntando el instalador a la carpeta extraída:

```powershell
# Windows (PowerShell)
$env:VENCORD_USER_DATA_DIR = "<carpeta extraída>"
$env:VENCORD_DEV_INSTALL = "1"
.\VencordInstallerCli.exe --install
```

```bash
# macOS / Linux
VENCORD_USER_DATA_DIR="<carpeta extraída>" VENCORD_DEV_INSTALL=1 ./VencordInstallerCli --install
```

4. Activa **SmartTranslate** en los ajustes de Vencord y añade tu API key.

### Desde el código

Requiere Node 22+ y pnpm.

```bash
corepack enable
pnpm install
node scripts/sync-to-vencord.mjs --install   # checkout fijado de Vencord + copia del plugin
cd .vencord
pnpm build
pnpm inject                                  # instala este build en Discord
```

`src/userplugins` está en el `.gitignore` de Vencord, así que este repositorio sigue siendo
la fuente canónica.

## Configuración

| Ajuste | Por defecto | Notas |
| --- | --- | --- |
| Proveedor | Groq | Groq, Gemini, OpenRouter o endpoint compatible personalizado |
| Endpoint | `https://api.groq.com/openai/v1/chat/completions` | Debe ser HTTPS |
| Modelo | `llama-3.3-70b-versatile` | Cualquier modelo de chat del endpoint |
| API key | vacía | Vencord la guarda en texto plano en tu equipo |
| Incluir contexto | sí | Mensajes recientes como contexto de tono |
| Mensajes de contexto | 4 | 1–8 |
| Auto-traducir al enviar | no | Añade latencia a cada envío |

Si el endpoint no es uno de los hosts de los presets, los ajustes muestran el host exacto que
recibirá tu API key. La key solo se envía al endpoint configurado; cambiarlo la envía allí, así
que usa solo endpoints de confianza. Ver [docs/security.md](docs/security.md).

## Desarrollo

```bash
corepack enable
pnpm install
pnpm test          # unitarios + integración, sin red
pnpm typecheck
pnpm verify        # test + typecheck + lint + sync con upstream
```

La verificación contra Vencord está en [docs/testing.md](docs/testing.md).

## Privacidad

- El contenido de los mensajes solo se envía al endpoint de traducción configurado.
- Sin analíticas, sin telemetría, sin logs remotos.
- La caché vive en memoria y se descarta al reiniciar Discord.
- El plugin nunca registra prompts, contenido de mensajes ni API keys.

## Licencia

GPL-3.0-or-later. Derivado del plugin `translate` de Vencord; ver [NOTICE](NOTICE).

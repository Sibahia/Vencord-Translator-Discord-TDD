# SmartTranslate

Traductor contextual de Discord para [Vencord](https://github.com/Vendicated/Vencord).

En lugar de traducir palabra por palabra, SmartTranslate envía los mensajes recientes del
canal como *contexto de tono* al modelo y traduce solo el mensaje objetivo. La jerga, el
sarcasmo, los memes, las groserías y la intención sobreviven a la traducción. Los bloques de
código, menciones, emojis personalizados y URLs se reemplazan por tokens opacos antes de la
petición y se restauran después.

> Estado: `0.3.0`. El plugin apunta a Vencord `main` en el commit fijado en
> [`vencord.lock.json`](vencord.lock.json); las versiones empaquetadas están en
> [Releases](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases).

## Características

- Traducción contextual con cualquier endpoint compatible con OpenAI (presets Groq, Gemini
  y OpenRouter, más endpoint personalizado).
- Cinco puntos de entrada: popover del mensaje, menú contextual, accesorio inline, botón de
  la barra de chat y auto-traducción antes de enviar.
- Auto-traducción entrante opcional: el clic izquierdo en el botón de la barra de chat abre un
  modal de opciones para auto-traducción saliente/entrante y un límite acotado de historial
  reciente, mientras que el clic derecho ofrece alternancias rápidas marcables. Solo se
  traducen automáticamente los mensajes nuevos recibidos tras activarla; se omiten mensajes
  propios, historial cargado, ya traducidos/en error/ya intentados y descartados, y los fallos
  automáticos se muestran solo en el accesorio sin avalancha de avisos. El lote opcional de
  mensajes recientes (0–20, 0 por defecto) se ejecuta una sola vez al guardar el modal en el
  canal actual.
- Detección de modelos en ajustes: consulta los modelos de chat del proveedor activo con su
  API key (solo en la cabecera `Authorization`), cachea la lista en memoria y permite elegir
  uno; contador diario local de tokens y límites de contexto/máx. salida del modelo elegido.
- Las traducciones idénticas concurrentes comparten una petición; una cola FIFO acotada
  (2 simultáneas) reintenta 429 con backoff, y la caché DNS de resultados validados dura 30 s.
- Preservación de sintaxis de Discord: bloques de código, código inline, menciones, emojis
  personalizados y URLs.
- Contexto acotado (cantidad de mensajes y truncado configurables) con caché LRU en memoria;
  editar un mensaje invalida su entrada.
- Sin dependencias nuevas en Vencord, sin inferencia local, sin telemetría.

## Instalación

### Instalador de Windows (recomendado, sin compilar)

1. Descarga `SmartTranslate-Setup.zip` del [último release](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases)
   y extrae el zip completo en una carpeta que vayas a conservar.
2. Cierra Discord si está abierto y haz doble clic en `Install.cmd`. Copia el `dist/` incluido a
   `%LOCALAPPDATA%\SmartTranslate`, descarga el Vencord Installer CLI oficial v1.5.2 de
   [Vencord/Installer](https://github.com/Vencord/Installer/releases) comprobando su SHA-256
   fijado y parchea Discord con esa instalación de desarrollo. No pide permisos de
   administrador para la instalación normal por usuario de Discord; solo necesita internet para
   descargar ese CLI.
3. Abre Discord → Ajustes → Vencord → Plugins, activa **SmartTranslate**, pega tu API key y
   pulsa **Test connection**.

Opciones: `Install.cmd -DryRun`, `Install.cmd -Uninstall`, `Install.cmd -Branch stable`,
`Install.cmd -InstallerPath <exe>`, `Install.cmd -Force`. `-Branch` acepta `auto` (por defecto,
elige la primera rama instalada sin preguntar), `stable`, `ptb` o `canary`; si tienes varias
ramas de Discord instaladas, indica la misma rama al instalar y al desinstalar. `INSTALL.txt`
dentro del zip tiene el detalle. No muevas ni borres `%LOCALAPPDATA%\SmartTranslate`: el parche
de Vencord apunta ahí. Para actualizar, extrae el nuevo `SmartTranslate-Setup.zip` y vuelve a
ejecutar `Install.cmd`.

La variante offline que incluye `VencordInstallerCli.exe` dentro del zip queda pendiente como
trabajo futuro. Mientras tanto, `-InstallerPath` acepta un CLI que hayas descargado aparte.

### Desde un release (manual)

1. Descarga `vencord-dist.zip` del [último release](https://github.com/Sibahia/Vencord-Translator-Discord-TDD/releases)
   y el [Vencord Installer CLI](https://github.com/Vencord/Installer/releases) para tu sistema.
2. Extrae `vencord-dist.zip`; contiene la carpeta `dist/` ya compilada.
3. Instala ese build en Discord apuntando `VENCORD_USER_DATA_DIR` a la carpeta extraída (la que
   contiene `dist/`, no `dist/` en sí):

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

## Traducción automática

El icono de SmartTranslate en la barra de chat controla ambos modos automáticos:

- **Clic izquierdo**: abre el modal de opciones. Activa o desactiva la traducción automática de
  mensajes enviados y recibidos, y elige cuántos mensajes recientes existentes traducir
  (0, 5, 10, 15 o 20; por defecto 0). Pulsa **Guardar** para aplicar.
- **Clic derecho**: abre un menú rápido con opciones marcables para la traducción automática de
  salida y de entrada, más **Más opciones…** para abrir el modal. Las alternancias rápidas se
  aplican al instante y no lanzan el lote de historial reciente.

La traducción automática de mensajes recibidos solo cubre los mensajes recibidos después de
activar el modo. Se omiten los mensajes ya cargados en el canal (también al hacer scroll o
cambiar de canal), los mensajes propios, los vacíos y los que ya tienen traducción, error,
fueron descartados o ya se intentaron. El lote histórico se ejecuta solo al guardar
explícitamente el modal con un límite mayor que 0: traduce una sola vez hasta esa cantidad de
mensajes elegibles del canal actual. Los intentos automáticos fallidos o descartados no se
reintentan solos; usa **Reintentar** o traduce el mensaje manualmente. El icono se ilumina
mientras cualquiera de los modos automáticos está activo, y activar un modo sin API key muestra
un aviso.

## Configuración

| Ajuste | Por defecto | Notas |
| --- | --- | --- |
| Proveedor | Groq | Groq, Gemini, OpenRouter o endpoint compatible personalizado |
| Endpoint | `https://api.groq.com/openai/v1/chat/completions` | Debe ser HTTPS |
| Modelo | `llama-3.3-70b-versatile` | Cualquier modelo de chat del endpoint |
| API key | vacía | Vencord la guarda en texto plano en tu equipo; usa el botón del ojo para mostrarla u ocultarla |
| Idioma de la interfaz | Español | Español o English para ajustes, menús, avisos y errores |
| Traducir mensajes recibidos a | Español | Idioma de lectura para el accesorio, menú y selección |
| Traducir mis mensajes enviados a | Inglés | Idioma de salida al enviar |
| Incluir contexto | sí | Mensajes recientes como contexto de tono |
| Mensajes de contexto | 4 | 1–8 |
| Auto-traducir al enviar | no | Usa el idioma de salida; añade latencia a cada envío |
| Auto-traducir mensajes recibidos | no | Usa el idioma de lectura; solo mensajes nuevos tras activarlo. Clic en el botón de la barra de chat para opciones, clic derecho para alternar rápido |
| Mensajes recientes al activar | 0 | 0–20; al guardar el modal de la barra de chat, traduce una sola vez hasta esta cantidad de mensajes existentes del canal actual |
| Modelos detectados | — | “Detectar modelos” lista los modelos de chat del proveedor activo; elegir uno fija su modelo |
| Consumo diario | 0 | Contador local de tokens de hoy (se reinicia a medianoche local) y límites de contexto/máx. salida del modelo elegido |

La API key, el endpoint y el modelo se guardan por separado para cada proveedor; al cambiar
de proveedor se restauran sus valores. Los ajustes de versiones anteriores se migran al
proveedor activo en el primer inicio. Si el endpoint no es uno de los hosts de los presets,
los ajustes muestran el host exacto que recibirá tu API key. La key solo se envía al endpoint configurado; cambiarlo la envía allí, así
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
- La caché de traducciones, las listas de modelos detectados y la caché DNS viven en memoria y
  se descartan al reiniciar Discord. El contador diario de tokens guarda solo día + contadores
  en los ajustes del plugin, nunca contenido de mensajes.
- El plugin nunca registra prompts, contenido de mensajes ni API keys.

## Licencia

GPL-3.0-or-later. Derivado del plugin `translate` de Vencord; ver [NOTICE](NOTICE).

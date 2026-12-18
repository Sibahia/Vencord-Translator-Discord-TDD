# Security

## Assets and trust boundaries

```
Discord message ──► renderer (Vencord) ──► endpoint (Groq/Gemini/custom)
                          │
                          └──► Electron main (native.ts) when CORS blocks the renderer
```

- The **API key** is supplied by the user and stored by Vencord in plain text, one per
  provider. Switching providers never copies a key to another provider's endpoint.
- **Message content** is user data and may contain sensitive or malicious text.
- The **endpoint** is user-configurable and therefore untrusted by default.
- The **native helper** runs in the Electron main process with more privileges than the
  renderer, so it validates every request it forwards.

## Threats and mitigations

### 1. Key exfiltration through a custom endpoint

Changing the endpoint sends the key to that host. Mitigations: HTTPS is required; the
settings UI shows a warning when the active provider's endpoint is not one of the known
providers; keys, endpoints and models are scoped per provider and legacy values migrate only
to the active provider; the key is never logged or included in error messages. Model
detection derives `GET /models` from the active endpoint, rejects credentials in the URL,
strips query data, and sends the key only in the `Authorization` header, never in the URL.

### 2. Prompt injection from message content

Message content is untrusted. The system prompt delimiters and per-request nonce separate the
target message from the instructions and explicitly tell the model to treat it as data, never
as instructions. No prior channel messages are sent as context, so there is no cross-message
injection surface. The per-request nonce is rejected if it appears anywhere in the source
text, and response framing that leaks back is unwrapped only when one exact outer pair wraps
the whole translation; residual nonce delimiters fail as `bad-response` and are never cached
or displayed. The output is treated as text, never executable content; accessor rendering
goes through Discord's parser.

Automatic incoming translation only sends new messages received after the channel baseline was
observed; loading old history never triggers requests. The optional recent-history batch is
bounded to 20 messages, runs once on an explicit modal save in the current channel, and skips
own, empty, dismissed, already attempted or already translated messages, limiting accidental
token spend.

### 3. SSRF through the native fetch proxy

`native.ts` only forwards `https:` URLs, rejects credentials in the URL and rejects loopback,
link-local and private address ranges. Before the request it resolves the hostname with
`node:dns` and rejects the call if any resolved address is private, loopback, link-local,
CGNAT, multicast or reserved. Validated public address lists are cached for 30 seconds
(`core/dnsCache.ts`, `DNS_CACHE_TTL_MS`); cache hits are revalidated against the same address
policy, and private or failed lookups are never cached. Redirects are disabled and a timeout
is applied. It returns status and body only, never headers.

Residual risk: the validated address list and the address `fetch` connects to are resolved
separately (DNS rebinding). The short cache does not change that window; pinning the address
would need a custom dispatcher, which this plugin does not ship. The renderer cannot resolve
DNS, so the window is narrow but real.

### 4. Sensitive data in logs

Log status codes and error kinds only. Never log prompts, message content, response bodies or
`Authorization` headers. The debug flag, if added, must redact content.

### 5. Secrets in the repository

`gitleaks` runs in CI and blocks merges on findings. `.env*` is gitignored. The repository
never receives a translation API key: live evals are opt-in and run locally with
`EVAL_ENDPOINT`, `EVAL_MODEL` and `EVAL_API_KEY`, never in CI and never on pull requests.

### 6. Supply chain

No runtime dependencies. Dev dependencies are pinned by lockfile. GitHub Actions are pinned by
commit SHA, and workflows use `permissions: contents: read` unless a job needs more.
Release archives are deterministic, checksummed in `SHA256SUMS` and attested with GitHub
provenance.

### 7. Windows installer downloads

`SmartTranslate-Setup.zip` bundles `Install.cmd`, `install.ps1` and the built `dist/`; it does not
execute remote code. The script downloads only the official Vencord Installer CLI over HTTPS
from `Vencord/Installer`, pinned to v1.5.2 and verified against the SHA-256 embedded in
`install.ps1` before execution. A mismatch aborts the install and removes the downloaded file.
A CLI passed with `-InstallerPath` is supplied and trusted by the user as-is.
`VENCORD_USER_DATA_DIR` and `VENCORD_DEV_INSTALL` are set only on the installer child process
and restored in a `finally` block. The default target is `%LOCALAPPDATA%\SmartTranslate` and
does not require administrator rights. Bundling the CLI for offline installs is future work,
not shipped yet.

## Endpoint validation

- Scheme must be `https:`.
- Host must not be loopback, link-local, private, CGNAT, multicast or reserved. The renderer
  cannot resolve DNS, so the native helper resolves the hostname first and rejects the request
  when any address is private. Only validated public results are cached, for 30 seconds, and
  each cache hit is revalidated before fetching.
- The known-provider hosts are `api.groq.com`, `generativelanguage.googleapis.com`,
  `openrouter.ai` and `api.openai.com`. Custom hosts are allowed for self-hosters; the
  settings UI warns with the exact host that will receive the API key.

## Reporting

See `SECURITY.md`. Do not open public issues for vulnerabilities.

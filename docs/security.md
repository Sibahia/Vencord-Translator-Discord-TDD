# Security

## Assets and trust boundaries

```
Discord message ──► renderer (Vencord) ──► endpoint (Groq/Gemini/custom)
                          │
                          └──► Electron main (native.ts) when CORS blocks the renderer
```

- The **API key** is supplied by the user and stored by Vencord in plain text.
- **Message content** is user data and may contain sensitive or malicious text.
- The **endpoint** is user-configurable and therefore untrusted by default.
- The **native helper** runs in the Electron main process with more privileges than the
  renderer, so it validates every request it forwards.

## Threats and mitigations

### 1. Key exfiltration through a custom endpoint

Changing the endpoint sends the key to that host. Mitigations: HTTPS is required; the
settings UI shows a warning when the endpoint is not one of the known providers; the key is
never logged or included in error messages.

### 2. Prompt injection from channel context

Context messages are untrusted. The system prompt delimiters separate context from the target
message and explicitly instruct the model to treat context as data. Only the target message is
translated, and the output is treated as text, never as executable content.

### 3. SSRF through the native fetch proxy

`native.ts` only forwards `https:` URLs, rejects credentials in the URL and rejects loopback,
link-local and private address ranges. Before the request it resolves the hostname with
`node:dns` and rejects the call if any resolved address is private, loopback, link-local,
CGNAT, multicast or reserved. Redirects are disabled and a timeout is applied. It returns
status and body only, never headers.

Residual risk: the validated address list and the address `fetch` connects to are resolved
separately (DNS rebinding). Pinning the address would need a custom dispatcher, which this
plugin does not ship; the renderer cannot resolve DNS, so the window is narrow but real.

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

## Endpoint validation

- Scheme must be `https:`.
- Host must not be loopback, link-local, private, CGNAT, multicast or reserved. The renderer
  cannot resolve DNS, so the native helper resolves the hostname first and rejects the request
  when any address is private.
- The known-provider hosts are `api.groq.com`, `generativelanguage.googleapis.com`,
  `openrouter.ai` and `api.openai.com`. Custom hosts are allowed for self-hosters; the
  settings UI warns with the exact host that will receive the API key.

## Reporting

See `SECURITY.md`. Do not open public issues for vulnerabilities.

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

`native.ts` only forwards `https:` URLs, rejects credentials in the URL, rejects loopback,
link-local and private address ranges, disables redirects to private hosts, and applies a
timeout. It returns status and body only, never headers.

### 4. Sensitive data in logs

Log status codes and error kinds only. Never log prompts, message content, response bodies or
`Authorization` headers. The debug flag, if added, must redact content.

### 5. Secrets in the repository

`gitleaks` runs in CI and blocks merges on findings. `.env*` is gitignored. CI never receives
a translation API key except in the opt-in eval workflow, which uses an environment with
required reviewers and never runs on `pull_request` from forks.

### 6. Supply chain

No runtime dependencies. Dev dependencies are pinned by lockfile. GitHub Actions are pinned by
commit SHA, and workflows use `permissions: contents: read` unless a job needs more.

## Endpoint validation

- Scheme must be `https:`.
- Host must not resolve to loopback or private ranges. Because the renderer cannot resolve DNS,
  the native helper validates the resolved address before the request and rejects redirects
  that leave the allowlisted scheme.
- The known-provider hosts are `api.groq.com`, `generativelanguage.googleapis.com`,
  `openrouter.ai` and `api.openai.com`. Custom hosts are allowed for self-hosters, with a
  warning in the UI.

## Reporting

See `SECURITY.md`. Do not open public issues for vulnerabilities.

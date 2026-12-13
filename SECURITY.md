# Security policy

## Reporting a vulnerability

Do not open a public issue for security problems. Use GitHub's private vulnerability
reporting ("Security" tab → "Report a vulnerability") or contact the maintainers listed in
`CODEOWNERS`. Include the affected version, reproduction steps and impact. We aim to
acknowledge within 72 hours.

## Secrets

- Never commit API keys, tokens or session cookies. `gitleaks` runs in CI and on every PR.
- The plugin stores the API key in Vencord's settings file, which is plain text on disk.
  This is documented in the README; users must treat that file as sensitive.
- The key is sent only to the configured endpoint. Changing the endpoint sends the key to
  the new host, so the settings UI warns when the endpoint is not a known provider.
- Logs must never include prompts, message content, response bodies or `Authorization`
  headers. Errors are logged with status codes and error kinds only.

## Threat model (summary)

| Asset | Threat | Mitigation |
| --- | --- | --- |
| API key | Exfiltration through a malicious endpoint | HTTPS-only validation, known-provider warning, no key in logs |
| API key | Theft from the settings file | OS-level file permissions, documented risk, no sync of the file |
| Message content | Leak to third parties | Only the configured endpoint receives it; context is opt-out |
| Local machine | SSRF through the native fetch helper | HTTPS only, private/loopback hosts blocked, no redirects to private hosts |
| Prompt integrity | Prompt injection from channel messages | Context is delimited and declared as untrusted data; only the target message is translated |
| Supply chain | Compromised dependency or skill | No runtime dependencies, pinned dev deps, audited skills, CI pinned by SHA |

Full details and the abuse-path analysis live in `docs/security.md`.

## Supported versions

Only the latest tagged release receives security fixes.

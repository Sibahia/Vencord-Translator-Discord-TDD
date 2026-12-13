# Changelog

All notable changes to this project are documented here. Format based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Repository bootstrap: GPL-3.0 license, NOTICE, README (English and Spanish), security and
  contribution policies.
- Pure `core/` contracts: placeholder sanitizer with per-request nonce, prompt builder with
  nonce-delimited untrusted context, bounded context selection, LRU/TTL cache, language list,
  typed error taxonomy and orchestration engine.
- OpenAI-compatible provider adapter with injected `fetch`, endpoint validation and status
  mapping (401/403, 429 with `Retry-After`, 5xx, network, abort, timeout).
- Vitest suite (units, adversarial fixtures, mocked-fetch integration) with coverage thresholds
  over `core/` and `providers/`.
- Repository invariant tests: AGENTS.md size, pinned upstream lockfile, zero runtime
  dependencies, `core/` purity, documented skills.
- Scripts: `sync-to-vencord.mjs`, `check-upstream.mjs`, `verify.mjs`.
- CI (`test`, `typecheck`, `lint`, gated `build` against the pinned Vencord checkout), gitleaks,
  release workflow with artifact, checksum and provenance attestation.
- Branch protection rulesets for a solo maintainer and for two reviewers.
- OpenCode agents, commands and project skills.

[Unreleased]: https://github.com/Sibahia/Vencord-Translator-Discord-TDD/compare/main...HEAD

# Security notes

## Secrets

- No API keys or secrets in source. `VITE_*` variables are compiled into the
  public web bundle **and** the APK, so they must never hold secrets.
- Real `.env` files, keystores (`*.jks`, `*.keystore`, `keystore.properties`) and
  build outputs are git-ignored. Only `.env.example` is tracked.

## Known advisory: `tar` (via `@capacitor/cli`), reviewed 2026-12-10

| | |
|---|---|
| Package | `tar@7.5.24`, a transitive dependency of `@capacitor/cli@9.1.1` (devDependency) |
| `npm audit` | 1 high: a series of node-tar advisories (symlink/linkpath escapes during extraction, PAX header parsing, memory/CPU DoS). Fixed only in `tar >= 8.0.2`. |
| Why `npm audit fix` doesn't apply it | `@capacitor/cli@9.1.1` (latest stable) declares `tar: ^7.5.3`. The fix is a major version outside that range. The upstream fix is coming: the `9.1.2` nightly already depends on `tar: ^8.0.2`. |

**Exposure assessment: low.**

- Every advisory needs **tar to extract an attacker-controlled archive**. In
  `@capacitor/cli`, `tar.extract` is called only on archives that ship *inside the
  CLI package itself* (`assets/*-template.tar.gz`, from `cap add` and iOS
  SPM/migrate tasks). It never extracts downloaded or user-supplied archives.
- It's a **devDependency**. It isn't part of the web bundle (`dist/`) or the APK.
- It runs only on a developer's machine or CI, when invoked explicitly.

**Mitigation**

1. Don't force `tar@8` with npm `overrides`. That's a breaking major the CLI hasn't
   been tested against, and it could break `cap add` / `cap sync`.
2. Install with the committed `package-lock.json` (`npm ci` in CI) so the
   `@capacitor/cli` tarball comes from the npm registry with integrity checks.
3. Don't run `cap` commands on untrusted project directories or modified CLI installs.
4. Upgrade `@capacitor/cli` to the first **stable** release that depends on
   `tar >= 8.0.2` (expected 9.1.2), confirm `npm audit` is clean, then remove this
   entry. Don't use the nightly build for this project.

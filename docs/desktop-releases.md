# Windows releases

## One-time setup

Store the contents of the private updater key as the repository Actions secret
`TAURI_SIGNING_PRIVATE_KEY`. The current key has no password. Keep a secure backup
outside the repository. Installed clients verify updates with the public key in
`src-tauri/tauri.conf.json`. Replacing the pair without planning a migration will
prevent existing installations from accepting new releases.

With GitHub CLI authenticated as a repository administrator, run in PowerShell

```powershell
Get-Content -Raw "$HOME\.tauri\db-editor\updater.key" | gh secret set TAURI_SIGNING_PRIVATE_KEY --repo IUrreta/DatabaseEditor
```

Updater signatures authenticate the payload to Tauri. Windows Authenticode signing
is separate. Keep API credentials and daily quotas on the server.

## Publish a version

1. Increase the semantic version in `package.json` and update the npm lockfile.
2. Publish a GitHub release from that commit with the same tag, optionally prefixed
   with `v`. The **Desktop app** workflow builds the Windows installers, signs them
   and attaches them with `latest.json`. A manual workflow run only builds test artifacts.
3. Check that the stable [manifest](https://github.com/IUrreta/DatabaseEditor/releases/latest/download/latest.json)
   and [Windows installer](https://github.com/IUrreta/DatabaseEditor/releases/latest/download/DB-Editor-windows-x64-setup.exe)
   resolve before announcing the release. Publish the first signed stable release
   before deploying the web download card.
4. Open an earlier updater-enabled build, accept the prompt and check the version
   after installation. Builds predating the updater need a manual install once.

The desktop app checks at startup, on reconnect and every six hours. It defers
installation while a save has unsaved changes.

## Local signed build

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\db-editor\updater.key"
npm run desktop:build -- --config src-tauri/tauri.release.conf.json --ci
```

The bundles and detached signatures appear under `src-tauri/target/release/bundle/`.
Use `npm run desktop:build` for a local build without signing credentials.

## Test before publishing

On Windows x64, run `npm test` from the repository root after the signed build.
To select another signed installer for the current version, use
`npm test -- "path\to\setup.exe"` with its matching `.sig` alongside it.
The test serves a temporary manifest and the installer on loopback. A windowless
Tauri example simulates version 0.0.0, checks for the current version and verifies
the downloaded bytes with the production public key. It never runs the installer.
Only that example permits HTTP. The shipped app keeps its HTTPS GitHub endpoint.

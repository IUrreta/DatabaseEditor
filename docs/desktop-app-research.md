# Investigación: convertir DB Editor en una aplicación de escritorio instalable

> Estado: **investigación, sin código de producción todavía**.
> Objetivo: que cualquiera pueda instalarse el editor fácilmente, usarlo **sin conexión**, que **lea directamente las partidas** de la carpeta del juego y, si es posible, que **se actualice solo** cuando el juego guarda, y todo ello **sin que Windows muestre avisos de amenaza**.

---

## 1. Resumen y recomendación

| Pregunta | Respuesta corta |
|---|---|
| ¿Con qué empaquetarla? | **Tauri v2**. El editor ya es una web estática (webpack → `dist/`) que funciona entera en el navegador (sql.js + Web Worker), así que Tauri la envuelve casi tal cual. El instalador pesa unos pocos MB más los assets, en vez de los ~100 MB que añade Electron. |
| ¿Puede leer la carpeta del juego? | Sí. Las partidas de F1 Manager 24 están en `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\` (Steam y Epic usan la misma carpeta). Con el plugin `fs` de Tauri se puede listar, leer y escribir ahí sin que el usuario tenga que buscar nada. |
| ¿Puede actualizarse en vivo? | Sí. El plugin `fs` trae `watch()` (con *debounce*) basado en el crate `notify`. Cuando el juego reescribe un `.sav`, la app lo vuelve a cargar. Ver §5 para los matices: modo solo lectura con el juego abierto y no pisar cambios sin guardar. |
| ¿Funciona offline? | Casi. Hay que empaquetar el `.wasm` de sql.js (ahora viene de un CDN) y las banderas (ahora vienen de flagsapi/flagcdn). Patreon, las noticias con IA, las notas de versión y la analítica necesitan internet y deben degradar sin romper nada. Ver §7. |
| ¿Cómo evitar "Windows protegió su PC"? | El aviso de SmartScreen aparece si el instalador **no está firmado** o si la firma aún **no tiene reputación**. Para un desarrollador individual en España, la vía más limpia es la **Microsoft Store** (cuenta gratuita para individuos; si se publica como MSIX, Microsoft firma gratis y no hay aviso). Para la descarga directa desde GitHub: **SignPath Foundation** (gratis para open source, con dudas por los assets con marca) o un certificado **Certum Open Source** (~69 €). Ver §9. |
| ¿Actualizaciones de la app? | Plugin `updater` de Tauri contra GitHub Releases, con firma propia gratuita (minisign). Ver §10. |

**Propuesta:** hacer un prototipo en Tauri v2 en esta rama (fases 1 y 2 del §12), publicar una beta sin firmar para Discord/Patreon y, a la vez, tramitar la Microsoft Store y SignPath/Certum para la versión pública.

---

## 2. Punto de partida: cómo está hecha la app hoy

Lo que **facilita** el empaquetado:

- Es 100 % cliente: `src/index.js` → webpack → `dist/` (HTML + `bundle.js` + `styles.css` + `assets/images` + `data/`). No hay servidor salvo las funciones de `api/` (Vercel).
- Toda la lógica de partidas corre en un Web Worker (`src/js/backend/worker.js`) con **sql.js** (SQLite en WASM). El `.sav` se descomprime y vuelve a empaquetar en JS (`src/js/backend/UESaveHandler.js`, `UESaveTool/`). No hace falta Python ni ejecutables externos, que es justo lo que suele disparar los antivirus.
- Las fuentes y Bootstrap/Bootstrap Icons ya se empaquetan en local.

Lo que habrá que **adaptar**:

- **Entrada de partidas**: hoy es arrastrar y soltar (`src/js/frontend/dragFile.js`) y "recientes" con `FileSystemFileHandle` guardados en IndexedDB (`src/js/frontend/recentsManager.js`, `renderer.js:3034`). En escritorio conviene un **selector de partidas** que liste la carpeta del juego, manteniendo el arrastrar y soltar como alternativa.
- **Guardado**: hoy se **descarga** el `.sav` con `file-saver` (`renderer.js:2328`), y el usuario tiene que copiarlo a mano a la carpeta del juego. En escritorio se puede **escribir directamente** el archivo, haciendo antes una copia de seguridad (§6).
- **Dependencias online**, listadas en §7.
- **Peso de los assets**: `assets/images` ocupa **110 MB** (756 archivos). Es lo que más pesará en el instalador; conviene pasar las imágenes grandes a WebP/AVIF antes de empaquetar (ya existe el script `optimize:logos`).

---

## 3. Opciones de empaquetado

| | **Tauri v2** (recomendado) | Electron | PWA instalable | Neutralino / Wails |
|---|---|---|---|---|
| Motor | WebView2 del sistema (Chromium/Edge) | Chromium incluido | Navegador del usuario | WebView del sistema |
| Tamaño del instalador (sin assets) | ~3–10 MB | ~80–120 MB | 0 (no hay instalador) | ~2–10 MB |
| Acceso a `%LOCALAPPDATA%` | Sí (plugin `fs`, con *scopes*) | Sí (Node `fs`) | Solo si el usuario elige la carpeta. Chrome bloquea algunas carpetas de sistema en el selector (**hay que probar AppData**) | Sí |
| Vigilar cambios en archivos | Sí (`watch`, `notify`) | Sí (`chokidar`, `fs.watch`) | `FileSystemObserver` solo estuvo en *origin trial* (Chrome 129–134); no hay garantía de que sea estable | Parcial |
| Funciona offline | Sí | Sí | Sí, con service worker | Sí |
| Aviso de SmartScreen | Hay que firmar | Hay que firmar | **Nunca** (no hay `.exe`) | Hay que firmar |
| Autoactualización | Plugin `updater` | `electron-updater` | Automática al recargar | Manual |
| Cambios en el código | Mínimos + capa de plataforma | Mínimos + `main.js` / preload | Service worker + manifest | Mínimos (Wails exige Go) |
| Toolchain | Rust (solo en CI y para quien compile) | Node | Ninguno nuevo | C++/Go |

**Por qué Tauri y no Electron**: el editor no usa ninguna API de Node en el frontend, así que el Chromium incluido de Electron no aporta nada y multiplica el tamaño de la descarga y de cada actualización. WebView2 viene preinstalado en Windows 11 y en Windows 10 actualizado, y el instalador NSIS de Tauri puede incluir el *bootstrapper* para los equipos que no lo tengan. Además, un ejecutable pequeño y firmado suele dar menos falsos positivos heurísticos que los empaquetadores tipo PyInstaller.

**PWA como "plan B" gratis**: con un `manifest.json` y un service worker, la web actual se puede "instalar" desde Edge o Chrome, funciona offline y nunca muestra el aviso de SmartScreen. Lo que no consigue es abrir sola la carpeta del juego, y la vigilancia en vivo no es fiable. Merece la pena hacerla igualmente para la versión web, porque cuesta poco.

---

## 4. Dónde están las partidas

| Juego | Ruta | Notas |
|---|---|---|
| F1 Manager 2024 | `%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\` | Steam y Epic comparten carpeta. SteamDB registra el patrón `autosave.sav`. |
| F1 Manager 2023 | `%LOCALAPPDATA%\F1Manager23\Saved\SaveGames\` | **Por confirmar** en un equipo real. Se deduce por analogía. |
| F1 Manager 2022 | `%LOCALAPPDATA%\F1Manager22\Saved\SaveGames\` | **Por confirmar**. `UESaveHandler.js` reconoce la versión 2 del formato. |

En Tauri, `%LOCALAPPDATA%` es `localDataDir()` de `@tauri-apps/api/path`. Comportamiento propuesto:

1. Al arrancar, buscar las tres carpetas y listar los `.sav` con nombre, fecha de modificación y tamaño. Si se carga la cabecera GVAS (es barata), también fecha de juego y equipo.
2. Si no se encuentra ninguna carpeta (instalaciones raras, Steam Deck/Proton, carpeta movida), ofrecer **"Elegir carpeta…"** con `@tauri-apps/plugin-dialog` y recordarla con `@tauri-apps/plugin-store`.
3. Mantener el arrastrar y soltar: Tauri da la ruta del archivo soltado con el evento `onDragDropEvent`.

Permisos (capabilities de Tauri v2): limitar el plugin `fs` a esas carpetas y a la que elija el usuario, nunca acceso total al disco. Esquema orientativo, a validar con la documentación de *scopes* del plugin:

```jsonc
// src-tauri/capabilities/default.json (borrador)
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "dialog:default",
    "store:default",
    "fs:allow-read-file", "fs:allow-write-file", "fs:allow-read-dir",
    "fs:allow-copy-file", "fs:allow-stat", "fs:allow-watch", "fs:allow-unwatch",
    { "identifier": "fs:scope", "allow": [
        { "path": "$LOCALDATA/F1Manager2*/Saved/SaveGames/**" }
    ]}
  ]
}
```

---

## 5. Partidas "en vivo": recarga automática cuando el juego guarda

### Cómo funcionaría

```
Juego guarda autosave.sav
      │
      ▼
watch(SaveGames, { delayMs: 1500 })   ← plugin fs de Tauri, feature "watch"
      │  (filtrar: solo .sav, solo el archivo abierto o lista de partidas)
      ▼
¿El tamaño y la fecha llevan ~1 s sin cambiar?  ── no ──► esperar y reintentar
      │ sí
      ▼
readFile() → worker.postMessage({ command: 'loadDB', ... })
      │  si falla el parseo (archivo a medio escribir) → reintentar 2-3 veces con espera
      ▼
¿Hay cambios del editor sin guardar?
   no → recargar en silencio y refrescar la vista actual (manteniendo pestaña/piloto seleccionado)
   sí → aviso: "El juego ha actualizado la partida. ¿Recargar y descartar tus cambios?"
```

- La lista de partidas también se refresca sola: aparecen los nuevos guardados y se reordenan por fecha.
- El worker ya recibe un `File` en `loadDB`. En escritorio basta con construir `new File([bytes], name)` a partir de lo que devuelve `readFile`, sin tocar `UESaveHandler.js`.
- Para no reiniciar la UI en cada recarga hará falta un comando del worker del tipo "reload" que reemplace la BD y vuelva a lanzar las consultas de la vista activa. Hoy `processSaveFile` muestra la animación completa de carga.

### Matices importantes

1. **Editar con el juego abierto es peligroso.** El juego tiene la partida en memoria y la sobrescribe en el siguiente guardado. Además, los cambios que escribamos no se ven en el juego hasta que se recarga la partida. Propuesta:
   - **Modo "seguimiento"** (por defecto con el juego abierto): solo lectura, se refresca solo. Ideal para estadísticas, noticias, visor de temporada o H2H mientras se juega.
   - **Modo edición**: se permite guardar, pero con un aviso si el juego está en marcha. Se puede detectar el proceso desde Rust con el crate `sysinfo`; **el nombre exacto del `.exe` está por confirmar** (probablemente `F1Manager24.exe` o `F1Manager24-Win64-Shipping.exe`).
2. **Archivos a medio escribir.** Por eso el *debounce* + comprobar que el tamaño es estable + reintentos si el parseo GVAS/zlib falla.
3. **Rendimiento.** Una partida avanzada son decenas de MB de SQLite. Recargar cada autosave es asumible, pero se debe cancelar una recarga en curso si llega otra.
4. **Noticias/turning points** guardados en la propia partida: si el usuario genera noticias y el juego guarda encima, se pierden. Es otro motivo para avisar antes de recargar.

---

## 6. Guardar directamente en la carpeta del juego

Es la mejora más visible para el usuario: se acaba lo de "descargar y copiar a AppData".

1. `repack` ya devuelve `finalData` (`UESaveHandler.js`).
2. Antes de escribir, copiar el original a `SaveGames\DBEditorBackups\<nombre>-<fecha>.sav` (con rotación, por ejemplo las 10 últimas). **No** dejar los backups con extensión `.sav` dentro de `SaveGames`, para que el juego no los muestre como partidas.
3. Escribir en un archivo temporal y renombrarlo encima (escritura atómica), para no dejar un `.sav` corrupto si algo falla a mitad.
4. Mantener la opción "Exportar como…" (`plugin-dialog` `save()`) para quien quiera guardar en otra parte.

---

## 7. Funcionamiento offline: qué hay que cambiar

| Dependencia | Dónde | Qué hacer |
|---|---|---|
| `sql-wasm.wasm` desde cdnjs | `src/js/backend/worker.js:357` | **Imprescindible.** Copiar `node_modules/sql.js/dist/sql-wasm.wasm` a `dist/` con `CopyWebpackPlugin` y usar una ruta local en `locateFile`. Sin esto la app **no abre partidas** offline. Mejora también la web. |
| Banderas `flagsapi.com` | `renderer.js:1612`, `stats.js:72,86,1513,2415`, `seasonViewer.js:3682` | Empaquetar las banderas (por ejemplo, el paquete npm `flag-icons`, en SVG y licencia MIT) y centralizar en un helper `getFlagUrl(code)`. |
| Banderas `flagcdn.com` | `config.js:463` | Lo mismo, con el mismo helper. |
| Google Analytics (`gtag`) | `src/index.html:10-16` | Quitarlo en la build de escritorio o dejarlo fallar en silencio. Lo correcto es quitarlo, o preguntar el consentimiento, porque en una app de escritorio enviar telemetría sin avisar sienta peor. |
| `@vercel/analytics` | `newsUtils.js:12` | Desactivar en escritorio (no hay Vercel). |
| Notas de versión (GitHub API) | `renderer.js:223` | Opcional online. Ya está en `try/catch`. En escritorio se pueden incluir las del propio release o tomarlas del `updater`. |
| Comprobación de imágenes con `HEAD` | `news.js:1082` | Funciona con rutas locales. Revisar que no apunte a URLs externas. |
| Patreon (login, `/api/me`, `/api/check-cookie`…) | `renderer.js:277-395` | Requiere internet, ver §8. |
| Noticias con IA (`/api/ask-llm`, `/api/usage-today`) | `news.js:3239`, `renderer.js:2904` | Requiere internet, ver §8. Offline: desactivar el botón con un mensaje claro. |

Recomendación técnica: introducir una constante de build `IS_DESKTOP` en el `DefinePlugin` de `webpack.config.js`, un script `build:desktop`, y una pequeña **capa de plataforma** (`src/js/platform/web.js` y `src/js/platform/desktop.js`) con `listSaves`, `readSave`, `writeSave`, `watchSaves`, `pickFolder`, `getFlagUrl` y `apiBaseUrl`. Así web y escritorio comparten el 99 % del código y no hay dos ramas divergentes.

---

## 8. Funciones online (Patreon y noticias con IA) dentro de la app

- Las rutas relativas `/api/...` dejan de funcionar porque la app se sirve desde `http://tauri.localhost`. Hay que usar `apiBaseUrl` apuntando al dominio de Vercel y habilitar CORS para ese origen en las funciones de `api/`.
- **El login actual no funcionará tal cual**: se basa en una cookie `httpOnly` con `sameSite: "strict"` (`api/check-cookie.js`) y en un `redirect_uri` web. Desde otro origen esa cookie no se envía. Opciones:
  1. **Deep link** (`tauri-plugin-deep-link`, esquema `dbeditor://`). Se abre el navegador del sistema con el OAuth de Patreon, el backend redirige a `dbeditor://auth?token=…` y la app guarda el JWT en `plugin-store` (o en el llavero con `tauri-plugin-stronghold`). Las llamadas a `api/` pasan a usar `Authorization: Bearer`. Es el patrón estándar.
  2. Más simple pero peor: código de un solo uso que el usuario copia y pega en la app.
- Los endpoints de `api/` tendrán que aceptar **cookie o Bearer**. Es un cambio pequeño en `lib/getUserTierServer.js` y en `lib/accessControl.js`.
- **Nunca** meter claves de OpenAI/OpenRouter/Patreon en el binario. Siguen viviendo en Vercel.

---

## 9. Evitar "Windows protegió su PC" y los falsos positivos

### Dos problemas distintos

1. **SmartScreen** ("Windows protegió su PC" / "Editor desconocido"): aparece cuando un `.exe` descargado de internet **no está firmado** o su firma **todavía no tiene reputación** (pocas descargas). No es una detección de virus, pero asusta y mucha gente se para ahí.
2. **Defender u otros antivirus** que marcan el archivo como amenaza: son **heurísticas**. Afectan sobre todo a binarios sin firmar, empaquetadores tipo PyInstaller e instaladores NSIS poco conocidos. Se mitiga firmando, enviando el archivo a Microsoft como falso positivo y teniendo builds reproducibles en CI.

### Opciones (para un desarrollador individual en España)

| Opción | Coste | ¿Quita el aviso? | Notas |
|---|---|---|---|
| **Microsoft Store (MSIX)** | Gratis (desde septiembre de 2025 el registro es gratuito para individuos) | **Sí, desde el primer día.** La Store firma el MSIX | Instalación con un clic, actualizaciones gratis y nada de SmartScreen. Tauri no genera MSIX directamente: hay que empaquetarlo con `makeappx` / MSIX Packaging Tool (no es complicado porque WebView2 es del sistema). **A verificar**: los paquetes MSIX virtualizan la escritura en `AppData`. Leer y modificar `.sav` existentes debería funcionar, pero los archivos **nuevos** (backups) podrían ir a una carpeta privada invisible para el juego. Hay que probarlo o pedir la capacidad que desactiva esa virtualización. |
| **Microsoft Store (MSI/EXE de Win32)** | Gratis la cuenta | Hay que firmarlo tú antes (la Store no re-firma MSI/EXE) | No resuelve la firma. |
| **SignPath Foundation** | Gratis (proyectos OSS) | Firma OV. El aviso se va cuando la firma gana reputación | Requisitos: licencia OSI (LGPL-3.0 ✔), repo público ✔, build automatizada en CI (GitHub Actions), MFA para todo el equipo, mención "Free code signing provided by SignPath.io, certificate by SignPath Foundation". El editor aparece como "SignPath Foundation". **Riesgo**: piden que no haya componentes propietarios, y el repo incluye logos de equipos, fotos de pilotos y fuentes `Formula1-*.ttf` que no son libres. Hay que consultarles antes de contar con ello. |
| **Certum Open Source Code Signing** | ~69 € (versión en la nube, SimplySign) | Firma OV a tu nombre. Reputación progresiva | Válido para particulares en la UE. Desde el 27/02/2026 los certificados duran como máximo 459 días (renovación anual). |
| **Azure Artifact Signing** (antes Trusted Signing) | 9,99 $/mes | Igual que OV | **No disponible**: para individuos solo en EE. UU. y Canadá. Para organizaciones sí se admite la UE, pero haría falta una empresa. |
| Certificado OV/EV comercial | 150–400 €/año | OV: progresivo. EV: ya no da reputación inmediata | No compensa frente a Certum o SignPath. |
| Sin firmar | 0 € | No | Válido para una **beta** con la comunidad (Discord/Patreon), explicando "Más información → Ejecutar de todas formas". |

### Recomendación

1. **Beta**: sin firmar, distribuida por GitHub Releases con el hash SHA-256 publicado y el análisis de VirusTotal enlazado.
2. **Pública**:
   - **Microsoft Store (MSIX)** como canal principal "sin avisos". Para el usuario medio es lo más fácil: buscar "DB Editor" en la Store e instalar.
   - Y, para la descarga directa, solicitar **SignPath Foundation**. Si rechazan el proyecto por los assets, comprar **Certum Open Source**.
3. Siempre: compilar en **GitHub Actions** (builds reproducibles), no usar empaquetadores que descompriman ejecutables en `%TEMP%`, y si Defender marca una versión, enviarla como falso positivo en el portal de envíos de Microsoft Security Intelligence.
4. Opcional: publicar en **winget** (`winget install DBEditor`), algo que a la gente técnica le da confianza.

---

## 10. Actualizaciones de la app

- Plugin `@tauri-apps/plugin-updater`. Se genera un par de claves con `tauri signer generate` (gratis e independiente de la firma de Windows). Las claves privadas van en *secrets* de GitHub.
- `tauri-action` en GitHub Actions publica el instalador y el `latest.json` en GitHub Releases. La app lo consulta al arrancar y ofrece "Hay una versión nueva: actualizar".
- Encaja con lo que ya existe: versiones semánticas en `package.json` y notas de versión en GitHub Releases (`renderer.js:223`).
- El workflow `nightly.yml` (deploy a Vercel) no cambia. Se añadiría un `release-desktop.yml` que se dispara con tags `v*`.

---

## 11. Estructura propuesta en el repo

```
src-tauri/
  Cargo.toml          # tauri 2, tauri-plugin-fs (features=["watch"]), dialog, store, updater, (deep-link)
  tauri.conf.json     # frontendDist: "../dist", beforeBuildCommand: "npm run build:desktop"
  capabilities/default.json
  icons/
  src/main.rs         # registro de plugins (+ opcional: comando detectar proceso del juego)
src/js/platform/
  index.js            # exporta web.js o desktop.js según IS_DESKTOP
  web.js              # comportamiento actual (drag&drop, file-saver, recents con handles)
  desktop.js          # listSaves/readSave/writeSave/watchSaves con plugins de Tauri
.github/workflows/release-desktop.yml
```

`tauri.conf.json` (borrador):

```jsonc
{
  "productName": "DB Editor F1 Manager",
  "identifier": "com.iurreta.dbeditor",
  "build": {
    "frontendDist": "../dist",
    "beforeBuildCommand": "npm run build:desktop",
    "devUrl": "http://localhost:3000",
    "beforeDevCommand": "npm run dev"
  },
  "bundle": {
    "active": true,
    "targets": ["nsis", "msi"],
    "windows": {
      "webviewInstallMode": { "type": "embedBootstrapper" },
      "nsis": { "installMode": "currentUser" }   // sin pedir admin
    }
  },
  "plugins": { "updater": { "endpoints": ["https://github.com/IUrreta/DatabaseEditor/releases/latest/download/latest.json"], "pubkey": "..." } }
}
```

`installMode: currentUser` instala en `%LOCALAPPDATA%\Programs` sin pedir permisos de administrador. Eso evita el diálogo UAC y también reduce la desconfianza.

---

## 12. Plan por fases

1. **Offline en la web** (útil ya, sin Tauri): wasm de sql.js local y banderas empaquetadas.
2. **Esqueleto Tauri**: `src-tauri/`, `build:desktop`, `IS_DESKTOP`, capa `platform/`. La app arranca y se abren partidas arrastrándolas.
3. **Selector de partidas**: autodetectar `F1Manager2x\Saved\SaveGames`, lista de partidas, abrir con un clic, guardar en el sitio con backup.
4. **Modo en vivo**: `watch` + recarga + avisos + modo solo lectura con el juego abierto.
5. **Release en CI**: `tauri-action`, updater, beta sin firmar en GitHub Releases.
6. **Online en escritorio**: `apiBaseUrl`, CORS, login de Patreon por deep link.
7. **Firma y distribución**: SignPath/Certum + Microsoft Store (MSIX) + winget.

---

## 13. Riesgos y cosas a comprobar en un Windows real

- [ ] Rutas exactas de F1 Manager 22/23 y nombre del proceso del juego.
- [ ] Si el juego escribe el `.sav` de forma atómica o progresiva (para ajustar el *debounce*).
- [ ] Si el juego mantiene el `.sav` bloqueado mientras está abierto (afectaría a escribir con el juego en marcha).
- [ ] Virtualización de `AppData` en MSIX al crear backups.
- [ ] Respuesta de SignPath sobre los assets con marca (logos, caras, fuentes F1).
- [ ] Rendimiento de sql.js dentro de WebView2 con el límite actual `wasmMemory` (1024–2048 páginas = 64–128 MB).
- [ ] Tamaño final del instalador tras optimizar `assets/images` (110 MB hoy).

---

## Fuentes

- Ubicación de partidas F1 Manager 2024: [MiniTool](https://www.minitool.com/news/f1-manager-2024-save-file-location.html), [SteamDB (UFS de la app 2591280)](https://steamdb.info/app/2591280/ufs)
- Tauri v2: [Firma de código en Windows](https://v2.tauri.app/distribute/sign/windows/), [Referencia JS del plugin fs](https://v2.tauri.app/reference/javascript/fs/), [Features del crate tauri-plugin-fs](https://lib.rs/crates/tauri-plugin-fs/features), [Nota de release con `signCommand` personalizado](https://v2.tauri.app/release/tauri-bundler/v2.0.1-beta.15)
- Firma: [Microsoft – Opciones de firma de código](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), [Artifact Signing quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), [Artifact Signing GA](https://techcommunity.microsoft.com/blog/microsoft-security-blog/simplifying-code-signing-for-windows-apps-artifact-signing-ga/4482789), [SignPath Foundation](https://signpath.org/), [SignPath – condiciones](https://signpath.org/terms), [Certum Open Source Code Signing](https://shop.certum.eu/open-source-code-signing-code.html)
- Microsoft Store: [Registro gratuito para desarrolladores individuales (sept. 2025)](https://blogs.windows.com/windowsdeveloper/2025/09/10/free-developer-registration-for-individual-developers-on-microsoft-store/), [Primeros pasos en la Store](https://learn.microsoft.com/en-us/windows/apps/publish/faq/get-started-with-the-microsoft-store)
- PWA / File System Observer: [Chrome – origin trial de File System Observer](https://developer.chrome.com/blog/file-system-observer), [MDN – FileSystemObserver](https://developer.mozilla.org/docs/Web/API/FileSystemObserver)

## Implementado: APIs en la app de escritorio

- La app llama a las funciones de `api/` del sitio desplegado (`DESKTOP_API_BASE` en
  `webpack.config.js`; se puede cambiar con la variable `DBEDITOR_API_BASE` al compilar).
  En `npm run desktop:dev:api` usa el mismo origen que `vercel dev`.
- `lib/cors.js` permite los orígenes de la app (`http(s)://tauri.localhost`, `tauri://localhost`)
  y `lib/authToken.js` acepta la sesión como cookie (web) o como `Authorization: Bearer` (app).
- Login de Patreon: la app genera un `state` de un solo uso (`desktop_` + 32 hex) y abre
  `api/auth/patreon/login?state=…` en el navegador del sistema. Patreon devuelve el `state` a
  la web, que llama a `verify` con él; `verify` guarda el token en Redis 10 minutos en vez de
  poner la cookie, y la app lo recoge una sola vez en `api/auth/desktop/poll`. No hace falta
  deep link ni registrar otra URL de redirección en Patreon.
- El token se guarda en `localStorage` de la app; cerrar sesión lo borra.
- Pie de página (solo escritorio): indicador Connected/Offline que consulta `api/ping` cada
  30 s y al recuperar la red o el foco.

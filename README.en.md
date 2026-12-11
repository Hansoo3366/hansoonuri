<div align="center">

[한국어](./README.md) | **English**

```text
╔════════════════════════════════════════════════════════════════╗
║  ATDT 01443                                                    ║
║  CONNECT 14400/ARQ/V32bis                                      ║
║                                                                ║
║   _   _    _    _   _ ____   ___   ___  _   _ _   _ ____ ___   ║
║  | | | |  / \  | \ | / ___| / _ \ / _ \| \ | | | | |  _ \_ _|  ║
║  | |_| | / _ \ |  \| \___ \| | | | | | |  \| | | | | |_) | |   ║
║  |  _  |/ ___ \| |\  |___) | |_| | |_| | |\  | |_| |  _ <| |   ║
║  |_| |_/_/   \_\_| \_|____/ \___/ \___/|_| \_|\___/|_| \_\___| ║
║                                                                ║
║         HANSOONURI · 1990s Korean PC-Comm 3D Portfolio         ║
╚════════════════════════════════════════════════════════════════╝
```

**Dial into a late-night 1990s CRT desk, browse a blue Korean BBS terminal, and warp straight into a neon cyberspace corridor.**

`SvelteKit 3 (Svelte 5 Runes)` · `TypeScript` · `Three.js` · `pmndrs/postprocessing` · `Web Audio API` · `Blender 5` · `Neon Postgres` · `Vercel`

<br />

<img src="./static/og-image.png" alt="HANSOONURI 3D late-night CRT desk scene" width="840" />

</div>

---

## Three Layers of Experience

**HANSOONURI** (an homage to 1990s Korean dial-up BBS *Nownuri* and its dedicated `01443` access line) unfolds across three nested worlds:

```mermaid
flowchart LR
    A["1. The Desk (room · /)<br/>3D CRT · Real-time Clock · Seasonal Props"] -->|"Click Monitor / Enter<br/>1.4s Zoom + 01443 Modem"| B["2. BBS Terminal (screen · /bbs)<br/>Native HTML Inside Bezel · 3D Paused"]
    B -->|"Post # + Enter<br/>Warp + Lazy Dynamic Import"| C["3. Cyberspace (cyber · /work/*)<br/>Neon Grid · Data Rain · 3D Panels"]
    C -->|"P / Esc / Browser Back"| B
    B -->|"P / Esc / Browser Back"| A
```

| Layer | Routes | Highlights & Architecture |
| --- | --- | --- |
| **1. Desk (Reality)** | `/` | `desk.glb` (**1.89 MB**, Draco + WebP). Two-point complementary night lighting (warm desk lamp with 36 floating dust motes + cool blue CRT spill), custom GLSL CRT shader (barrel distortion, scanlines, RGB chromatic shift, power-on sweep), live alarm clock synced to the visitor's local time, and automatic December Christmas / January New Year seasonal desk props |
| **2. Screen (BBS)** | `/bbs`, `/about`, `/board/*` | **Hybrid Bezel Masking**: after zooming into the CRT glass, real selectable/accessible HTML BBS markup crossfades into the projected 4-corner screen rect while **completely stopping the 3D `requestAnimationFrame` loop** (zero idle GPU usage). Portrait viewports (`aspect < 0.85` or width `< 640px`) switch automatically to a full-screen BBS layout |
| **3. Cyberspace** | `/work/[slug]`, `/contact`, `/help` | Lazy-loaded via dynamic `import()` once inside the BBS (`cyber.glb` 1.9 MB). Synthwave sunset, wireframe ridges, 13 instanced night skyscrapers, **single-draw-call GPU `InstancedMesh` Hangul/Hex data rain**, `onBeforeCompile` cyan-to-magenta Fresnel hologram rims on characters, and selective HDR `mipmapBlur` bloom. Projects without screenshots render rich terminal metrics & tool-flow cards |

---

## Engineering Highlights

- **Zero External CDNs**: Pixel Korean/monospace fonts (`Galmuri11`, `Galmuri11-Bold`, `GalmuriMono11`, SIL OFL 1.1) and Google Draco WASM decoders are all self-hosted under `static/`.
- **Real-Byte BIOS POST Loader & Scan-Draw**: Hooks `GLTFLoader` XHR `onProgress` to display a 90s BIOS POST memory check (`640K OK`) → `ATDT 01443` → real byte counter (`RX desk.glb n/m KB`), followed by a crisp 0.3s 14.4kbps terminal scan-draw on entry (press any key to skip).
- **Hybrid Web Audio Engine (`src/lib/audio/synth.ts`)**: Real Freesound CC0 typewriter recordings (`static/sounds/`) paired with zero-KB Web Audio synthesis for DTMF `01443` + V.32bis modem handshake, CRT degauss thump, warp whoosh, 128 BPM 8-bar chiptune dance track, buckling-spring / PC-speaker key presets, and cyberspace ambience.
- **Zero Per-Frame GC Allocations & Full GPU Disposal**: Render loops in `engine.ts`, `cyber.ts`, and `roomEggs.ts` reuse scratch vectors to avoid GC stutter; `disposeScene()` explicitly releases geometries, materials, PMREM `scene.environment`, canvas textures, and shader uniforms (verified `textures 49 → 0`).
- **Progressive Fallback, Accessibility & GEO**: Environments without WebGL, with `prefers-reduced-motion`, or without JavaScript skip 3D entirely and start directly in prerendered HTML. A single `content/portfolio.json` drives the BBS, 3D panels, static HTML, JSON-LD, `sitemap.xml`, `robots.txt`, and an AI-agent-friendly **`/llms.txt`** endpoint.
- **Hardened Sysop Boards (`src/lib/server/`)**: Auto-bootstrapping Neon Postgres schema, constant-time SHA-256 password checks, HMAC-SHA256 signed cookies (`httpOnly`, `SameSite=Strict`), and atomic PostgreSQL `pg_advisory_xact_lock` IP (IPv4 / IPv6 `/64`) + global login rate limiting.

---

## Controls & Terminal Commands

### Core Navigation

| Input | Action |
| --- | --- |
| Click monitor · `⏻ 접속` · `Enter` | Dial into the BBS from the desk |
| `Number` + `Enter` | Open the corresponding portfolio post |
| `A` / `M` / `H` | About (profile tab) / Mail & Contact / Help & Credits |
| `go WORK` · `go ARTICLE` · `go MUSIC` · `go PROFILE` | Switch between Works, Articles, Music Room, and Profile |
| `N` / `F`·`B` | Next post / Next & Previous BBS page |
| `P` · `Esc` · Browser Back | Step back one layer |
| `↑` / `↓` · `Tab` | Command history (`sessionStorage`) · Tab autocomplete |
| Cyberspace `Mouse Wheel` · `←`/`→` · Click distant panel | Fly to previous/next or clicked panel |
| Any key | Instantly skip zoom, warp, or loading animations |

### URL Query Flags

| Query | Effect |
| --- | --- |
| `?text` / `?3d` | Switch to text-only mode (persisted per session) / return to 3D (matches the top-right cube toggle) |
| `?lite` | Force lightweight mode (Bloom off, shadows off, 1/3 data rain, DPR ≤ 1.5) |
| `?season=xmas` \| `newyear` \| `off` | Preview December Christmas (Santa hat + fairy lights) or January New Year (1997 Year of the Ox figurine, greeting card, Jan 1997 calendar) |

<details>
<summary><strong>Hidden CLI Commands · 3D Easter Eggs · DevTools Console API (Spoilers)</strong></summary>

#### Hidden Terminal Commands (on the BBS screen)
- `neofetch` (`sysinfo`): ASCII CRT monitor + profile/stack + live visitor GPU (WebGL renderer), resolution, DPR, FPS, and uptime
- `grep <keyword>` or `/<keyword>`: Live search across all 15 portfolio projects (title, tools, summary, results)
- `KEY [타자기|기계식|비프|1|2|3]`: Cycle or pick keystroke audio preset (Typewriter / Buckling-Spring Synth / PC Speaker Beep, persisted in `localStorage`)
- `GAME`: Classic 3-digit Bulls & Cows (`숫자야구`)
- `CHAT`: Interactive Nuribot chatroom (`go CHAT`)
- `whoami`, `ls`, `ping 01443`, `sudo`, `matrix` (brief green code rain overlay), `llms` (`/llms.txt` guide), `VER`, `TIME`, `DANCE`
- Classic Korean *Iyagi*-style live status bar: `VT100 │ 14400-8-N-1 │ ONLINE │ ₩bill │ fps` + blinking late-night (`심야`) badge between 23:00 and 05:00

#### 3D Desk & Cyberspace Easter Eggs
- **Desk**: Lamp (toggles light + dust motes) · PC Case (TURBO `66 ↔ 33`, slows LED & cursor clock) · Telephone (dial-up sound & PC LED blink) · Mug (lift, sip & steam) · Floppy (disk pop & spin) · Cassette Player (clicks into the Music Room) · **Keyboard (spawns a 3-character 128 BPM chiptune dance stage on the yellow notepad)**
- **Cyberspace**: Nuribot (speech bubbles & hints) · Neon Cat (meow + floating hearts) · Wandering Floppy · **Spinning CD beside the Help panel (warps to a secret floating panel in the sky)**

#### DevTools Console (`F12`)
- Prints a 16-color ANSI welcome banner on boot and exposes `window.hansoonuri` (`help()`, `stats()`, `goto(key)`, `turbo()`, `neofetch()`)

</details>

---

## Getting Started

Prerequisites: **Node.js 22+**, and optionally **Blender 5.x** + **Python 3** only if rebuilding 3D models from source.

```bash
npm install
npm run dev          # Local dev server (http://localhost:5173)
```

```bash
npm run check        # svelte-kit sync + svelte-check type checking
npm run lint         # ESLint
npm run build        # Production build (@sveltejs/adapter-vercel)
npm run preview      # Preview production build locally
```

---

## Environment Variables & Sysop Boards (Articles · Music Room)

The core portfolio (`/`, `/bbs`, `/work/*`) runs without a database. **Articles (`/board/article`)** and **Music Room (`/board/music`)** automatically activate when Neon Postgres is configured, creating their schema on first use.

```bash
# .env.local (wrap passwords in single quotes so '#' is not treated as a comment)
DATABASE_URL='postgresql://...'
ADMIN_PASSWORD='your-8plus-char-password'
```

- **Vercel Deployment**: Add `DATABASE_URL` (via Neon Marketplace) and `ADMIN_PASSWORD` to your Vercel environment variables.
- **Sysop Workflow**: Type `L` (or `LOGIN`) on a board → enter password (30-day signed cookie, `O`/`LOGOUT` to sign out) → `W` to write (`Ctrl+Enter`/`Ctrl+S` to save, `Esc` to cancel), `E` to edit, `D` → `Y` to delete.
- **Retro Media Player**: Makes zero requests to YouTube until clicked (`youtube-nocookie.com`), then plays a nostalgic connect → buffering sequence before revealing a low-res CRT-filtered stream (~3s total).

---

## Editing Content (`content/portfolio.json`)

Edit [`content/portfolio.json`](content/portfolio.json) without touching code — the BBS table, 3D panels (including metric cards), static HTML, `<title>` / OG tags, JSON-LD, `sitemap.xml`, `robots.txt`, and `/llms.txt` all update from this single source of truth.

| Key | Purpose |
| --- | --- |
| `site.url` | Production origin (e.g. `https://hansoonuri.kr`) for absolute canonical, OG, JSON-LD, and sitemap URLs |
| `site.sample` / `site.notice` | When `true`, blocks search indexing (`noindex`); keep `false` for live portfolio content |
| `site.pageSize` | Posts per BBS page (`F`/`B` pagination activates automatically when exceeded) |
| `profile` · `contact` | Profile (`/about`) and Contact (`/contact`) content |
| `posts[]` | Portfolio works (`no`, `slug`, `title`, `category`, `period`, `summary`, `role`, `tools`, `result`, `metrics`, `did`, `decisions`, `results`, `links`, `images`) |

---

## 3D Asset Pipeline

| Command | Description |
| --- | --- |
| `npm run assets` | Generate procedural/text textures (`make_textures.py`) → assemble `static/models/desk.glb` (1.89 MB) & `cyber.glb` (1.9 MB) headless in Blender 5 (Draco Lv.6 + WebP) |
| `npm run draco` | Copy Draco WASM decoders from the installed `three` package into `static/draco/` |
| `npm run og` | Generate `static/og-image.png` (1200×630) from `assets/previews/01_desk_hero.png` |

---

## Project Structure

<details>
<summary><strong>Expand directory tree</strong></summary>

```text
content/
  portfolio.json              # Single source of truth (15 works · profile · contact)
src/
  app.css                     # 16-color ANSI palette · CRT bezel mask · retro player styles
  env.ts                      # Private server env schema (DATABASE_URL, ADMIN_PASSWORD)
  lib/
    app.svelte.ts             # Shared Svelte 5 Runes state
    director.svelte.ts        # Route ↔ 3D/DOM scene transitions & command router
    content.ts · seo.ts       # Document model · JSON-LD · llms.txt generator
    term.svelte.ts · eggs.svelte.ts · telemetry.svelte.ts · history.ts
    audio/synth.ts            # Web Audio synthesizer + CC0 typewriter sample playback
    server/auth.ts · db.ts    # HMAC signed cookies · Neon Postgres · Advisory Lock rate limiter
    three/
      engine.ts               # WebGLRenderer · camera tweens · FPS guard · scratch vectors
      room.ts · crt.ts · roomEggs.ts   # Late-night desk · CRT GLSL shader · props & seasons
      cyber.ts · cyberModels.ts · dataRain.ts · neonRim.ts · postCard.ts · dispose.ts
    components/               # Board · BbsView · CommandLine · StatusLine · MatrixRain · Reader · Hud · Loader · Player · Seo
  routes/                     # / · /bbs · /work/[slug] · /about · /contact · /help · /board/* · /api/* · /llms.txt · /sitemap.xml
static/
  models/                     # desk.glb (1.89 MB) · cyber.glb (1.9 MB)
  fonts/                      # Galmuri11 · Galmuri11-Bold · GalmuriMono11 · OFL-Galmuri.txt
  draco/                      # Self-hosted Draco WASM decoders
  sounds/                     # 7 CC0 typewriter samples + CREDITS.md
scripts/
  build_scene.py · build_cyber.py · make_textures.py · make-og.mjs
docs/
  decisions.md · assets.md · references.md · asset-references.md
```

</details>

---

## Docs & Credits

- Architecture Decision Records: [`docs/decisions.md`](docs/decisions.md)
- Full Asset Attribution & Licenses: [`docs/assets.md`](docs/assets.md) (also rendered in-app under `H` Help)
- Open-Source & Public Assets: `Galmuri11` / `GalmuriMono11` (SIL OFL 1.1), `three.js` (MIT), `pmndrs/postprocessing` (Zlib), `Google Draco` (Apache-2.0), Poly Haven · ambientCG · Freesound (CC0), Sketchfab models (CC BY 4.0)

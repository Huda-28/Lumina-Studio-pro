# Lumina Studio Pro

**Lumina Studio Pro** is a full-stack photographic inspection, lighting restoration, and batch album enhancement web application. It analyzes single photos or multi-image albums from on-device files or Google Drive/Photos, applies a deterministic client-side spatial optical pipeline (optionally calibrated by a server-side Gemini Vision endpoint), and exports enhanced masters as individual files, a single client-side `.ZIP` archive, or back to Google Drive.

> **Important Scope & Processing Notice**
> - **Heuristic optical metrics:** The `Optical Score`, `Lens Flare Score`, `Dynamic Range`, and `Acutance` values displayed in the UI are deterministic pixel-buffer heuristics computed in `src/utils/imageEngine.ts`—they are not standardized perceptual benchmarks (such as SSIM, PSNR, or LPIPS).
> - **Output resolution caps:** The UI reports nominal `1x`, `2x`, and `4x` target dimensions via `calculateTargetDimensions()`. At render time, `src/utils/canvasProcessor.ts` applies progressive scaling factors of `1.0x`, `1.4x`, and `1.75x` capped at a `2200 px` maximum long edge to keep browser canvas processing responsive.
> - **Not a RAW demosaicing engine:** Sample titles ending in `.RAW` are display labels in `src/utils/sampleAlbum.ts` backed by JPEG assets. Camera RAW decoding is not performed.
> - **Cloud OAuth testing mode:** Google Photos/Drive access uses Firebase Authentication with a Google Cloud OAuth client. If the client is in **Testing** mode, unapproved accounts receive `Error 403: access_denied` until added as Test Users. On-device uploads work without OAuth configuration.

---

## Table of Contents

1. [Platform Overview & Core Modules](#1-platform-overview--core-modules)
2. [Built-in Sample Cases & Supported Inputs](#2-built-in-sample-cases--supported-inputs)
3. [Technology Stack](#3-technology-stack)
4. [Quick Start & Verification](#4-quick-start--verification)
5. [Repository Structure](#5-repository-structure)
6. [Methodology & Technical Choices](#6-methodology--technical-choices)
7. [Verified Academic, Official & Technical References](#7-verified-academic-official--technical-references)
8. [Citation & License](#8-citation--license)

---

## 1. Platform Overview & Core Modules

Lumina Studio Pro is organized into a single-page studio workspace backed by a lightweight Express server. Navigation links in the header jump smoothly between sections or open the export modal.

### Navigation Header (`src/components/TopBar.tsx`)
- **Workspace / Album Queue / Batch Audit / Export Gallery** links (desktop navigation bar).
- **Primary batch action button** (`Enhance Entire Album (N)` / `Re-Master Album (N)`) to inspect and process every frame sequentially.

### Optical Comparison & Enhancement Stage (`src/components/BeforeAfterViewport.tsx`)
- **Four comparison modes:**
  - `Split Curtain` — draggable divider line (plus an accessible range slider on `xl` screens) revealing `Before (Original)` vs `After (Enhanced)`.
  - `Side by Side` — synchronized dual-pane comparison showing input and target output resolutions.
  - `Original` — unenhanced source view.
  - `Enhanced Master` — processed output view.
- **Pixel loupe & pan:** Cycle between `Fit` (`1x`), `2x Loupe`, and `3x Loupe` zoom with click-and-drag panning (in non-split modes).
- **Keyboard navigation:** `ArrowLeft` and `ArrowRight` move between frames in the album queue (disabled while modals are open or inputs are focused).
- **Input triggers & drag-and-drop:** Toolbar buttons for **Upload Single Photo**, **Upload Device Album**, and **Google Photos & Drive**, plus full-viewport drag-and-drop accepting single photos or multiple files simultaneously.
- **Stage action bar:** Displays active filename, album label, EXIF summary, sync status (`Saved to Device` / `Synced to Google Gallery`), **1-Click Pro Enhance**, **Enhance Album (`done/total`)**, and **Save to Gallery**.

### Inspector Panel (`src/components/InspectorPanel.tsx`)
- **Live Luminance & RGB Histogram:** 32-bin luminance bar chart overlaid with red and blue channel distributions, average luminance, shadow clipping percentage, dynamic range score, and acutance score.
- **`Diagnostic Check` tab:**
  - **01. Per-Image Inspection Check:** Lists detected lighting, color cast, backlighting/glare, and sharpness findings alongside applied corrections and `Before → After` heuristic optical scores.
  - **AI Scene & Lighting Calibration:** Optional button invoking `POST /api/analyze-photo` on the Express backend to request scene classification, a 1-sentence lighting diagnosis, and recommended slider values from Gemini (`gemini-4-hydrogen`).
  - **02. One-Click Master Profiles (7 presets):**
    1. `Auto Studio Master` (`auto-pro`)
    2. `Pure White Studio Light (5600K)` (`white-studio-light`)
    3. `Lens Flare & Glare Fix` (`lens-flare-fix`)
    4. `Portrait & Skin` (`portrait-studio`)
    5. `Landscape HDR` (`landscape-hdr`)
    6. `Low-Light Recovery` (`low-light-recovery`)
    7. `4K Print Upscale` (`crisp-4k`)
- **`Fine-Tune Optics` tab:**
  - **Super-Resolution Upscale selector:** `1x Native`, `2x Super-Res`, or `4x Super-Res`.
  - **11 live tuning sliders:** `Pure White Studio Light (5600K)`, `Lens Flare & Glare Suppression`, `Exposure Balance`, `Shadow Recovery`, `Highlight Roll-Off`, `Dynamic Contrast`, `Color Temperature (WB)`, `Green / Magenta Tint`, `Natural Vibrance`, `Optical Micro-Clarity`, and `Shadow Chroma Denoise`, plus **Reset to Auto**.

### Album Inspection Queue (`src/components/AlbumQueueStrip.tsx`)
- Filterable grid/filmstrip with `All`, `Needs Enhance`, and `Enhanced` segmented controls.
- Each frame card shows thumbnail preview, enhancement status badge, target dimensions, primary detected finding, quality score delta, quick `1-Click Fix` / `Re-Enhance`, and remove button (when more than one photo is present).
- Includes a quick-add tile for **Add Device Photos / Album** and **Import from Google Photos**.

### Per-Image Album Diagnostic Audit (`src/components/BatchAuditSection.tsx`)
- Structured table summarizing every photo's title, album/source, detected lighting/color findings, top fixes, input resolution, target enhanced output dimensions/megapixels, optical score delta, and per-row enhance action.

### Cloud Import & Gallery Export Modals (`src/components/GooglePhotosModal.tsx`)
- **`GoogleLibraryModal`:** Firebase Google Sign-In flow offering full scopes (`drive.photos.readonly`, `drive.readonly`, `drive.file`) or minimal `drive.file` scope, folder/album browsing, individual multi-select or **Import Entire Album**, collapsible `Error 403: access_denied` troubleshooting instructions, and an on-device fallback trigger.
- **`SaveGalleryModal`:**
  - **Export Selection:** `Current Photo (1)` or `Entire Album (N Photos)` with preview filenames (`{base}_Enhanced_{scale}x.{ext}`).
  - **Mastering Format:** `JPEG (94% Studio)`, `PNG (Lossless)`, or `WebP (94% Modern)`.
  - **On-Device Export:** Single-file **Download Master**, batch **Save Individual (N)**, or zero-dependency **Download Album (.ZIP)** (`Lumina_Studio_Enhanced_Album_{N}_Photos.zip`).
  - **Google Drive / Photos Sync:** Choice of **Save as new enhanced copy** (`POST` multipart) or **Update existing Drive file** (`PATCH` multipart), gated behind a mandatory explicit confirmation dialog (`role="alertdialog"`) before executing any cloud write.

---

## 2. Built-in Sample Cases & Supported Inputs

### Built-in Sample Album (`src/utils/sampleAlbum.ts`)

On first load, four bundled sample photographs from `src/assets/images/` are automatically queued and inspected in the browser:

| Display Title | Asset Path | Declared Dimensions | File Size | Metadata Label (`exifSummary`) |
| :--- | :--- | :---: | :---: | :--- |
| `Ceramicist Window Portrait.RAW` | `src/assets/images/sample_portrait_studio_1795271980222.jpg` | `1600 × 1200` | `816 KB` | `35mm · f/2.0 · 1/160s · ISO 400` |
| `Kyoto Lantern Street Twilight.RAW` | `src/assets/images/sample_architecture_twilight_1795271979734.jpg` | `1920 × 1080` | `936 KB` | `24mm · f/2.8 · 1/60s · ISO 800` |
| `Glacier Lake Mist Sunrise.RAW` | `src/assets/images/sample_landscape_alpine_1795271980523.jpg` | `1920 × 1080` | `863 KB` | `16mm · f/8.0 · 1/125s · ISO 100` |
| `Emerald Fern Dewdrops Macro.RAW` | `src/assets/images/sample_macro_botanical_1795271979657.jpg` | `1600 × 1200` | `734 KB` | `90mm Macro · f/4.0 · 1/250s · ISO 200` |

> *Note:* Actual `nativeWidth` and `nativeHeight` are refreshed from each loaded image's `naturalWidth` / `naturalHeight` during inspection in `src/utils/canvasProcessor.ts`.

### Supported Inputs & Export Formats

| Channel | Implementation | Accepted Formats / Limits | Notes |
| :--- | :--- | :--- | :--- |
| **On-Device Single / Album Upload** | `<input type="file" accept="image/*" />` & Drag-and-Drop (`src/App.tsx`, `BeforeAfterViewport.tsx`) | Any browser-decodable `image/*` MIME type | Read locally via `FileReader.readAsDataURL()`; zero server upload required for enhancement. |
| **Google Photos & Drive Import** | Drive REST API v3 (`src/services/googleDriveService.ts`) | `mimeType contains 'image/'` (`trashed = false`) | Fetches up to 30 photos & 20 folders per query; tokens remain in memory only (`cachedAccessToken`). |
| **AI Scene Analysis API** | `POST /api/analyze-photo` (`server.ts`) | `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif` | JSON body parser limit `25mb`; `imageBase64.length` guarded at `30_000_000` chars (`413`). |
| **Export Formats** | HTML5 Canvas `toDataURL` & `zipBuilder.ts` | `image/jpeg` (`0.94`), `image/png` (lossless), `image/webp` (`0.94`), `.zip` (Store) | Cloud writeback uploads JPEG multipart (`POST` or `PATCH`). |

---

## 3. Technology Stack

| Layer | Technologies & Versions (from `package.json`) |
| :--- | :--- |
| **Frontend UI** | React `^19.0.1`, React DOM `^19.0.1`, TypeScript `^7.0.2`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), `lucide-react` `^0.546.0`, `motion` `^12.23.24` (installed; UI styling primarily uses CSS transitions) |
| **Build & Tooling** | Vite `^8.3.0` (`@vitejs/plugin-react`), `esbuild` `^0.25.0`, `autoprefixer` `^10.4.21`, `tsx` `^4.21.0` |
| **Typography** | Google Fonts (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`) loaded via `index.html` |
| **Backend & API** | Node.js (verified runtime `v22.24.0`, npm `10.9.9`), Express `^4.21.2`, `dotenv` `^17.2.3` |
| **AI / Vision Integration** | `@google/genai` `^3.6.1` calling model `gemini-4-hydrogen` via server-side `POST /api/analyze-photo` with structured JSON schema (`responseSchema`) |
| **Cloud Auth & Storage** | Firebase `^13.4.0` (Firebase Auth `GoogleAuthProvider` popup flow) + Google Drive REST API v3 |
| **Image Processing & Archiving** | Pure TypeScript pixel-buffer DSP (`src/utils/imageEngine.ts`), offscreen HTML5 Canvas 2D (`src/utils/canvasProcessor.ts`), zero-dependency PKZIP Store builder (`src/utils/zipBuilder.ts`) |
| **Testing** | Node.js built-in test runner (`node:test` + `node:assert/strict`) executed via `tsx --test src/utils/*.test.ts` |
| **CI/CD** | None configured in this repository (no `.github/workflows` or CI config files present) |

---

## 4. Quick Start & Verification

### Prerequisites
- **Node.js** `22.x` recommended (verified with `v22.24.0`; required for running `node server.ts` directly)
- **npm** `10.x` (verified with `10.9.9`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Variables defined in `.env.example`:

```env
# Required for server-side Gemini Vision scene calibration (/api/analyze-photo)
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# Public URL where the app is hosted
APP_URL="MY_APP_URL"
```

- All Gemini calls run strictly on the Express backend. Leaving `GEMINI_API_KEY` unset keeps the app fully functional offline; only the optional **AI Scene & Lighting Calibration** button returns HTTP `503`.
- Firebase web configuration for Google Sign-In is read from `firebase-applet-config.json`.

### 3. Run in Development

```bash
npm run dev
```

Runs `tsx server.ts`, mounts Vite in middleware mode, and serves the app at `http://localhost:3000`.

### 4. Backend Health Check

With the server running:

```bash
curl http://localhost:3000/api/health
```

Expected JSON shape:

```json
{
  "status": "ok",
  "service": "lumina-studio-pro",
  "geminiConfigured": true
}
```

### 5. Exact Repository Scripts (`package.json`)

| Command | Underlying Script | Purpose |
| :--- | :--- | :--- |
| `npm run dev` | `tsx server.ts` | Start Express + Vite dev server on port `3000` |
| `npm run lint` | `tsc --noEmit` | Run TypeScript type checking without emitting files |
| `npm test` | `tsx --test src/utils/*.test.ts` | Execute unit tests in `imageEngine.test.ts` and `zipBuilder.test.ts` (8 tests) |
| `npm run build` | `vite build` | Build production frontend into `dist/` and copy `src/assets/` via `copy-unbundled-src-assets` |
| `npm run start` | `node server.ts` | Run server entry point (expects `NODE_ENV=production` to serve `dist/`) |
| `npm run preview` | `vite preview` | Preview Vite static build output locally (without `/api/*` routes) |
| `npm run clean` | `rm -rf dist server.js` | Remove build artifacts |

### 6. Google OAuth Testing Note

When authenticating with a Google Cloud OAuth client in **Testing** mode, add authorized user email addresses in **Google Cloud Console → OAuth Audience / Consent Screen → Test Users** (or publish the app) to prevent `Error 403: access_denied`.

---

## 5. Repository Structure

```text
.
├── .env.example                           # Environment variable template (GEMINI_API_KEY, APP_URL)
├── .gitignore                             # Excludes node_modules, dist, .env*, local temp assets
├── bun.lock                               # Lockfile present in repository
├── firebase-applet-config.json            # Firebase Web SDK configuration
├── index.html                             # SPA entry point & Google Fonts links
├── metadata.json                          # App metadata & capabilities declaration
├── package.json                           # Scripts & dependencies
├── README.md                              # Project documentation
├── server.ts                              # Express backend, Vite middleware, /api/health & /api/analyze-photo
├── tsconfig.json                          # TypeScript compiler config (ES2022, bundler resolution)
├── vite.config.ts                         # Vite + React + Tailwind v4 + static asset copy plugin
├── public/
│   └── assets/                            # Public static asset folder (user private uploads gitignored)
└── src/
    ├── App.tsx                            # Root studio state, auto-inspection, batch queue, shortcuts, exports
    ├── index.css                          # Tailwind CSS v4 entry, font tokens, Google button styles
    ├── main.tsx                           # React root mount
    ├── assets/
    │   └── images/                        # Bundled sample album JPEGs (4 photos)
    │       ├── sample_architecture_twilight_1795271979734.jpg
    │       ├── sample_landscape_alpine_1795271980523.jpg
    │       ├── sample_macro_botanical_1795271979657.jpg
    │       └── sample_portrait_studio_1795271980222.jpg
    ├── components/
    │   ├── AlbumQueueStrip.tsx            # Filterable album filmstrip & quick actions
    │   ├── BatchAuditSection.tsx          # Per-image diagnostic audit table
    │   ├── BeforeAfterViewport.tsx        # Split/Side-by-Side/Zoom stage + Drag & Drop
    │   ├── GooglePhotosModal.tsx          # Cloud import picker & Device/ZIP/Drive save modal
    │   ├── InspectorPanel.tsx             # 32-bin histogram, diagnostics, 7 presets, 11 sliders
    │   └── TopBar.tsx                     # 3-zone sticky navigation header
    ├── services/
    │   └── googleDriveService.ts          # Firebase Auth popup & Google Drive v3 client
    ├── types/
    │   └── studio.ts                      # PhotoItem, DriveMediaItem, DriveFolderItem types
    └── utils/
        ├── canvasProcessor.ts             # Image loader, downsampled analyzer, 2-pass scaler & encoder
        ├── imageEngine.test.ts            # 6 node:test unit tests for imageEngine
        ├── imageEngine.ts                 # Spatial illuminant, cast removal, denoise & sharpening DSP
        ├── sampleAlbum.ts                 # Initial 4-photo sample album definition
        ├── zipBuilder.test.ts             # 2 node:test unit tests for CRC32 & PKZIP archive output
        └── zipBuilder.ts                  # Zero-dependency IEEE 802.3 CRC32 + PKZIP Store builder
```

---

## 6. Methodology & Technical Choices

### Data Standards & Color Representations
- **sRGB 8-bit RGBA buffers (`Uint8ClampedArray`):** All pixel analysis and enhancement runs deterministically on Canvas 2D RGBA image buffers in the browser (and identically under `node:test`).
- **Luminance weights:**
  - BT.709 coefficients (`0.2126 R + 0.7152 G + 0.0722 B`) are used for histogram luminance, exposure/shadow/highlight masks, clipping stats, glare detection, and spatial surround luma (`src/utils/imageEngine.ts`).
  - BT.601 coefficients (`0.299 R + 0.587 G + 0.114 B`) are used for edge-energy sharpness estimation, shadow chroma denoising (`Cr`/`Cb` differences relative to `Y`), vibrance weighting, and luminance-only sharpening.

### Preprocessing & Progressive Scaling (`src/utils/canvasProcessor.ts`)
- **Analysis downsampling:** `inspectPhotoUrl()` scales images so the longest edge is at most `640 px` and `analyzeImageStats()` strides sampling up to ~`120,000` pixels for fast real-time batch inspection.
- **2-pass progressive Canvas scaling:** When `targetW > baseW * 1.35 && targetH > baseH * 1.35`, `processEnhancedPhotoUrl()` renders through an intermediate midpoint canvas with `imageSmoothingEnabled = true` and `imageSmoothingQuality = 'high'` before applying pixel enhancement and capping the long edge at `2200 px`.

### Three-Stage Optical Restoration Pipeline (`src/utils/imageEngine.ts`)
1. **Stage 1 — Smoothed Regularized `10×10` Spatial Illuminant & Retinex Luminance Grid:**
   - Computes per-cell mean RGB (filtering out extreme blacks/whites outside luma `[18, 238]`), regularizes each cell toward the global mean (`52%` local / `48%` global), clamps gains (`R: [0.86, 1.18]`, `G: [0.84, 1.18]`, `B: [0.82, 1.22]`), and applies a weighted `3×3` box smoothing pass over the grid before bilinear upsampling per pixel.
   - Simultaneously builds a smoothed `cellLocalLuma` surround illumination map for Retinex-inspired backlit shadow fill.
2. **Stage 2 — Continuous Smooth Chromatic Adaptation, Glare Removal & Tone Mapping:**
   - **Symmetric cyan-green neutralization:** Smooth ramps pull cyan-flooded neutral fabrics toward luminance-matched white while protecting genuine botanical greens.
   - **Green-to-skin restoration:** Gently warms olive-green midtones without conflicting with already-neutralized cyan whites (`1 - wCyan * 0.88`).
   - **Purple-free blue-violet cast suppression:** Pulls excess blue toward green and caps red lift at `G × 0.98` so cool fabrics and shadows become neutral slate/white rather than purple.
   - **Exposure, highlight-guarded WB temperature & tint, veiling glare/purple halo suppression** (masked away from deep blacks and highlights).
   - **Retinex-aware shadow fill light** (`blackAnchor` preserves true blacks), **smooth filmic highlight roll-off** (`lumaNorm > 0.60`), **shadow chroma desaturation** (`lumaNorm < 0.32`), **S-curve contrast around `128`**, and **skin-dampened vibrance**.
3. **Stage 3 — Edge-Preserving Filtering:**
   - **Stage 3A — Bilateral Shadow Chroma Smoothing:** For pixels with `Y <= 92`, smooths `Cr`/`Cb` across a `3×3` window weighted by luminance similarity (`|diffY| < 18`) prior to sharpening, reducing low-light color speckles without blurring structural edges.
   - **Stage 3B — Dual-Scale Halo-Free Luminance Acutance:** Applies noise-gated (`|detailFine| > 2.4`, `Y > 24`), clamped fine (`3×3`) and coarse (`5×5`) luminance deltas identically to `R`, `G`, and `B`, falling back to `3×3` for tiny buffers (`3–4 px`).

### Server-Side Gemini Vision Calibration (`server.ts`)
- `POST /api/analyze-photo` validates MIME types against an explicit allowlist, checks base64 payload size, sanitizes `fileName`, strips data-URL prefixes, and calls `@google/genai` (`gemini-4-hydrogen`) with `responseMimeType: 'application/json'` and a strict `responseSchema` covering scene category, diagnosis, and 11 integer tuning parameters.
- All API keys remain server-side in `process.env.GEMINI_API_KEY`.

### Zero-Dependency Batch Archive Export (`src/utils/zipBuilder.ts`)
- Implements a standalone IEEE 802.3 CRC-32 checksum table (`0xEDB88320`) and PKZIP **Store** (method `0`) writer emitting Local File Headers (`0x04034B50`), Central Directory Headers (`0x02014B50`), UTF-8 filename flags (`0x0800`), sanitized filenames, DOS timestamps, and the End of Central Directory record (`0x06054B50`).
- Bundling already-compressed JPEG/WebP/PNG masters with Store avoids CPU overhead and prevents browser multi-download blockers.

### Diagnostic & Evaluation Metrics (`src/utils/imageEngine.ts`)
- **Automated detection rules:**
  - `shadowClippingPct`: % of sampled pixels with BT.709 `luma < 20`.
  - `highlightClippingPct`: % of sampled pixels with BT.709 `luma > 235`.
  - `lensFlareScore` (`12–96`): weighted combination of bright low-saturation bloom (`luma > 195, sat < 35`), veiling haze (`130 < luma <= 215, sat < 24`), highlight clipping, and lifted black floor.
  - `colorCastKelvinBias` & `greenMagentaTintBias`: midtone (`25 <= luma <= 220`) channel differences classifying `bluish`, `greenish`, `bluish-green`, `warm-tungsten`, or `neutral`, plus `mixedLightingDetected`.
  - `sharpnessScore` (`25–98`): scaled mean adjacent-pixel Manhattan gradient of BT.601 luminance.
  - `dynamicRangeScore` (`30–96`): scaled standard deviation of sampled luminance (`(stdDev / 72) * 85`).
  - `qualityScoreBefore` (`40–84`) & `qualityScoreAfter` (`92–99`): heuristic composite summarizing detected cast, flare, shadow clipping, dynamic range, and sharpness.
- **Automated unit test verification (`npm test`):**
  - `src/utils/imageEngine.test.ts` (6 tests): underexposed detection, bluish-cast neutralization, mixed-lighting spatial white balance, shadow chroma denoising on dark cloth, preset parameter tailoring, and `calculateTargetDimensions`.
  - `src/utils/zipBuilder.test.ts` (2 tests): standard IEEE 802.3 CRC-32 test vector (`'123456789' → 0xCBF43926`) and PKZIP binary header/EOCD verification.

### Design Rationale
- **Local-first DSP for privacy and latency:** Pixel processing runs entirely inside the user's browser so photos do not leave the device unless the user explicitly triggers Gemini calibration or Google Drive sync.
- **Decoupled pure utility modules:** Separating `imageEngine.ts` and `zipBuilder.ts` from DOM/Canvas APIs enables fast deterministic unit testing with `node:test`.
- **Explicit confirmation before cloud mutations:** `SaveGalleryModal` enforces an `alertdialog` confirmation step before calling Google Drive `POST`/`PATCH` uploads.

---

## 7. Verified Academic, Official & Technical References

1. Land, E. H., & McCann, J. J. (1971). *Lightness and Retinex Theory.* Journal of the Optical Society of America, 61(1), 1–11. DOI: [10.1364/JOSA.61.000001](https://doi.org/10.1364/JOSA.61.000001)
2. Buchsbaum, G. (1980). *A spatial processor model for object colour perception.* Journal of the Franklin Institute, 310(1), 1–26. DOI: [10.1016/0016-0032(80)90058-7](https://doi.org/10.1016/0016-0032(80)90058-7)
3. Jobson, D. J., Rahman, Z., & Woodell, G. A. (1997). *A multiscale retinex for bridging the gap between color images and the human observation of scenes.* IEEE Transactions on Image Processing, 6(7), 965–976. DOI: [10.1109/83.597272](https://doi.org/10.1109/83.597272)
4. Tomasi, C., & Manduchi, R. (1998). *Bilateral filtering for gray and color images.* Proceedings of the Sixth International Conference on Computer Vision (ICCV '98), 839–846. DOI: [10.1109/ICCV.1998.710815](https://doi.org/10.1109/ICCV.1998.710815)
5. International Telecommunication Union (2011). *Recommendation ITU-R BT.601-7: Studio encoding parameters of digital television for standard 4:3 and wide-screen 16:9 aspect ratios.* Official PDF: [itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.601-7-201103-I!!PDF-E.pdf](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.601-7-201103-I!!PDF-E.pdf)
6. International Telecommunication Union (2015). *Recommendation ITU-R BT.709-6: Parameter values for the HDTV standards for production and international programme exchange.* Official PDF: [itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.709-6-201506-I!!PDF-E.pdf](https://www.itu.int/dms_pubrec/itu-r/rec/bt/R-REC-BT.709-6-201506-I!!PDF-E.pdf)
7. PKWARE, Inc. *ZIP File Format Specification (`APPNOTE.TXT`).* Official Specification: [pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT)
8. Google. *Google Gen AI SDK for JavaScript and TypeScript (`@google/genai`).* Official Documentation: [googleapis.github.io/js-genai](https://googleapis.github.io/js-genai/)
9. Google for Developers. *Google Drive API v3 Reference.* Official Documentation: [developers.google.com/drive/api/v3/reference](https://developers.google.com/drive/api/v3/reference)
10. Firebase. *Authenticate Using Google with JavaScript (`GoogleAuthProvider`).* Official Documentation: [firebase.google.com/docs/auth/web/google-signin](https://firebase.google.com/docs/auth/web/google-signin)
11. Node.js Foundation. *Test Runner (`node:test`).* Official Documentation: [nodejs.org/api/test.html](https://nodejs.org/api/test.html)

---

## 8. Citation & License

### Citation
This repository does **not** currently include a `CITATION.cff` file. If you reference this software in technical documentation or notes, you can use:

```bibtex
@software{lumina_studio_pro,
  title   = {Lumina Studio Pro},
  version = {1.0.0},
  note    = {Web application for spatial mixed-lighting restoration, image inspection, and album export}
}
```

### License
This repository does **not** currently include a standalone `LICENSE` file. Source header metadata in `src/App.tsx` specifies:

```text
SPDX-License-Identifier: Apache-2.0
```

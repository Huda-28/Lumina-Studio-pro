# Lumina Studio Pro

A full-stack darkroom & photographic restoration studio for single photos and full albums. Imports from **on-device files (drag-and-drop or picker)** or **Google Photos & Google Drive**, automatically audits each image's lighting, mixed color casts, lens flare, and sharpness, applies one-click professional studio restoration + 2x/4x super-resolution upscaling, and exports improved masters back to your device (individual files or a single `.ZIP` album) or Google Gallery.

---

## Core Capabilities

- **Spatial Mixed-Lighting Studio Pipeline (`src/utils/imageEngine.ts`)**:
  - **10×10 Smoothed Spatial Illuminant + Retinex Field**: Separately balances cool blue/cyan foreground casts without overheating warm background lights, and lifts backlit subjects while keeping blacks rich.
  - **Cyan-Green & Blue-Violet Neutralization**: Restores fluorescent/LED-flooded white outfits to pure neutral white and olive-tinted skin to natural warm skin tones without purple shifts or color seams.
  - **Veiling Glare & Specular Halo Suppression**: Removes backlight fog in midtones while protecting deep shadows (`blackAnchor`) and highlights (`highlight roll-off`).
  - **Edge-Preserving Bilateral Shadow Chroma Denoise & Dual-Scale Luminance Acutance**: Cleans low-light color speckles prior to applying halo-free 3×3 + 5×5 luminance sharpening.
  - **Progressive Multi-Step Super-Resolution (`src/utils/canvasProcessor.ts`)**: 1x, 2x, and 4x target scaling with 2-pass high-quality interpolation.
- **Per-Image & Batch Album Inspection**:
  - Live RGB + Luminance histogram, shadow/highlight clipping telemetry, optical quality score (`Before → After`), and 7 one-click profiles including **Pure White Studio Light (5600K)** and **Lens Flare & Glare Fix**.
  - Interactive **Split Curtain**, **Side-by-Side**, **Original**, **Enhanced Master** views, plus **1x / 2x / 3x Pixel Loupe** zoom & drag-to-pan and `←`/`→` keyboard frame navigation.
- **Server-Side Gemini Vision Scene Colorist (`server.ts`)**:
  - `POST /api/analyze-photo` uses `@google/genai` (`gemini-4-hydrogen`) with structured JSON output to diagnose lighting and tune exposure, studio light, temperature, tint, flare suppression, clarity, and shadow denoising.
- **Google Photos & Drive Integration (`src/services/googleDriveService.ts`)**:
  - Client-side Firebase Auth Google OAuth popup flow (`drive.photos.readonly`, `drive.readonly`, `drive.file`) with in-memory token management and an explicit confirmation modal before writing back to Google Drive.
- **Single-Click Export (`src/utils/zipBuilder.ts`)**:
  - Zero-dependency PKZIP archive builder for downloading an entire enhanced album in one `.ZIP` file, plus individual **JPEG**, **PNG (Lossless)**, and **WebP** export.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express 4, `@google/genai` (`gemini-4-hydrogen`)
- **Cloud Auth & Storage**: Firebase Authentication + Google Drive REST API v3

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your Gemini API key:

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY="your_gemini_api_key_here"
APP_URL="http://localhost:3000"
```

> All Gemini API calls run exclusively on the Express backend (`/api/analyze-photo`). Never expose `GEMINI_API_KEY` in client code.

### 3. Run in Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Verify Tests, Types, and Production Build

```bash
npm test
npm run lint
npm run build
```

---

## Google Photos & Drive OAuth Note

Firebase web configuration lives in `firebase-applet-config.json`. When using a Google Cloud OAuth client in **Testing** mode, add authorized email addresses under **Google Cloud Console → OAuth Consent Screen → Test Users** (or publish the app) to avoid `Error 403: access_denied`. On-device single photo and album uploads work immediately with zero OAuth setup.

---

## Project Structure

```text
├── server.ts                        # Express server, Vite middleware, /api/health & /api/analyze-photo
├── firebase-applet-config.json        # Firebase web app & OAuth client config
├── src/
│   ├── App.tsx                        # Main studio state, batch queue, keyboard shortcuts, export flows
│   ├── components/
│   │   ├── TopBar.tsx                 # 3-zone studio navigation header
│   │   ├── BeforeAfterViewport.tsx    # Split/Side-by-Side/Loupe stage + Drag & Drop
│   │   ├── InspectorPanel.tsx         # Live histogram, optical audit, presets & manual sliders
│   │   ├── AlbumQueueStrip.tsx        # Filterable album filmstrip
│   │   ├── BatchAuditSection.tsx      # Per-image album audit table
│   │   └── GooglePhotosModal.tsx      # Cloud library picker & Device/ZIP/Drive save modal
│   ├── services/
│   │   └── googleDriveService.ts      # Firebase OAuth & Google Drive v3 read/write client
│   ├── types/
│   │   └── studio.ts                  # Shared studio TypeScript interfaces
│   └── utils/
│       ├── imageEngine.ts             # Pure spatial optical analysis & pixel restoration engine
│       ├── imageEngine.test.ts        # Unit tests for imageEngine
│       ├── canvasProcessor.ts         # Offscreen 2-pass canvas scaler & encoder
│       ├── zipBuilder.ts              # Zero-dependency PKZIP archive builder
│       ├── zipBuilder.test.ts         # Unit tests for zipBuilder
│       └── sampleAlbum.ts             # Initial curated sample frames
└── .env.example
```

## License

Apache-2.0

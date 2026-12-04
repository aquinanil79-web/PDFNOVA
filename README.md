<div align="center">

<br />

<h1>PDFNova</h1>

<p><strong>Every PDF Tool. One Powerful Workspace.</strong></p>

<p>
  Full-stack PDF processing, document intelligence, optical character recognition, and academic productivity workspace built with React 19, TypeScript, Express, Ghostscript, PostgreSQL, and the Gemini API.
</p>

<p>
  <a href="https://ais-pre-dqsv6c4yb4pj5uozhensza-524577821568.asia-southeast1.run.app">
    <img src="https://img.shields.io/badge/Live_Workspace-Launch_App-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Workspace" />
  </a>
  <a href="#10-api-documentation">
    <img src="https://img.shields.io/badge/API_Reference-21_Endpoints-1e293b?style=for-the-badge&logo=express&logoColor=38bdf8" alt="API Reference" />
  </a>
  <a href="#6-installation--setup">
    <img src="https://img.shields.io/badge/Setup-Local_&_Cloud-0f172a?style=for-the-badge&logo=postgresql&logoColor=38bdf8" alt="Setup Guide" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19.0-111827?style=flat-square&logo=react&logoColor=38bdf8" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-ESM-111827?style=flat-square&logo=typescript&logoColor=38bdf8" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4.3-111827?style=flat-square&logo=tailwindcss&logoColor=38bdf8" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/Vite-8.3-111827?style=flat-square&logo=vite&logoColor=38bdf8" alt="Vite" />
  <img src="https://img.shields.io/badge/Express-4.21-111827?style=flat-square&logo=express&logoColor=ffffff" alt="Express" />
  <img src="https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-111827?style=flat-square&logo=postgresql&logoColor=38bdf8" alt="PostgreSQL and Drizzle ORM" />
  <img src="https://img.shields.io/badge/Gemini_API-%40google%2Fgenai-111827?style=flat-square&logo=googlegemini&logoColor=38bdf8" alt="Gemini API" />
  <img src="https://img.shields.io/badge/Firebase-Auth_%26_Admin-111827?style=flat-square&logo=firebase&logoColor=fbbf24" alt="Firebase Auth" />
</p>

<p>
  <a href="#2-project-overview">Overview</a> •
  <a href="#3-screenshots--preview">Screenshots</a> •
  <a href="#4-features">Features</a> •
  <a href="#5-technology-stack">Tech Stack</a> •
  <a href="#6-installation--setup">Installation</a> •
  <a href="#10-api-documentation">API Docs</a> •
  <a href="#11-deployment">Deployment</a> •
  <a href="#12-roadmap">Roadmap</a>
</p>

</div>

---

## 1. Live Environment

| Environment | URL | Notes |
| :--- | :--- | :--- |
| **Shared Production Preview** | [`ais-pre-...run.app`](https://ais-pre-dqsv6c4yb4pj5uozhensza-524577821568.asia-southeast1.run.app) | Publicly hosted workspace |
| **Development Preview** | [`ais-dev-...run.app`](https://ais-dev-dqsv6c4yb4pj5uozhensza-524577821568.asia-southeast1.run.app) | Active container build |

> **Repository Status Note:** `package.json` is configured with `"version": "0.0.0"` and `"private": true`, and no `LICENSE` file or CI workflow badge is currently configured in this repository.

---

## 2. Project Overview

**PDFNova** is a full-stack document manipulation and AI analysis platform built to handle real PDF workflows without static placeholders or third-party browser redirects. Every operation—from page surgery and 128-bit encryption to Office conversions, multilingual OCR, and multi-turn document Q&A—runs against actual uploaded bytes using deterministic PDF engines and server-side Gemini models.

### Problems Solved
- **Fragmented Tooling:** Consolidates 53 distinct PDF tools across 6 operational categories into a single unified workbench with consistent inspection and output validation.
- **Opaque Processing & Privacy Trade-offs:** Displays verified before-and-after file sizes, auto-expires temporary files on a configurable retention schedule, and offers a **Local Browser Mode** powered by `pdf-lib` so sensitive documents can be merged, rotated, watermarked, numbered, stripped of metadata, or converted from images without leaving the user's device.
- **Unstructured AI Prompts:** Grounds summaries, Q&A chats, entity extractions, quizzes, and flashcards directly in extracted page text (including selective page ranges such as `1-3, 5`).
- **Academic & Multilingual Friction:** Provides dedicated student workflows for generating study notes, flip flashcards, practice MCQs, formatted academic cover pages, and OCR across English, Malayalam (`mal`), Hindi (`hin`), and additional languages.

---

## 3. Screenshots & Preview

All captures below were recorded from the running application at desktop (`1440×900`) and mobile (`390×844`) viewports under `.playwright-cli/`, alongside the workspace editorial visuals stored in `src/assets/images/`.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".playwright-cli/r2-final-desktop.png" alt="PDFNova Homepage and Hero Dropzone (Light Mode)" width="100%" />
      <p align="center"><strong>Landing &amp; Hero Dropzone (Light Mode)</strong><br /><sub>Instant drag-and-drop routing, tool search, and 53-tool catalog</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src=".playwright-cli/r1-dark-desktop.png" alt="PDFNova Homepage (Dark Mode)" width="100%" />
      <p align="center"><strong>Dark Developer Theme</strong><br /><sub>Persistent light/dark palette synced across navigation, canvas, and tools</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".playwright-cli/r1-workbench.png" alt="PDFNova Compress PDF Workbench with PDF.js Preview" width="100%" />
      <p align="center"><strong>Tool Workbench &amp; PDF.js Canvas</strong><br /><sub>Live multi-page preview alongside real Ghostscript compression telemetry</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src=".playwright-cli/r2-smoke-ai.png" alt="PDFNova AI PDF Workspace Executive Summary" width="100%" />
      <p align="center"><strong>AI Document Intelligence</strong><br /><sub>Grounded executive summaries rendered cleanly via structured Markdown</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src=".playwright-cli/r1-mobile.png" alt="PDFNova Mobile Responsive Layout" width="320" />
      <p align="center"><strong>Responsive Mobile Layout (390×844)</strong><br /><sub>Zero horizontal overflow with collapsible navigation drawer</sub></p>
    </td>
  </tr>
</table>

---

## 4. Features

### Complete 53-Tool PDF Suite

| Category | Count | Implemented Tools |
| :--- | :---: | :--- |
| **Organize** | 9 | Merge PDF, Split PDF (all pages or custom ranges), Organize PDF, Reorder PDF Pages, Extract PDF Pages, Delete PDF Pages, Duplicate PDF Pages, Rotate PDF (`90°`/`180°`/`270°`), Insert Blank Pages |
| **Compress** | 1 | Compress PDF with **High Quality** (300 DPI), **Balanced** (150 DPI), and **Maximum Compression** (72 DPI) Ghostscript presets & before/after byte metrics |
| **Convert** | 14 | PDF → Word (`.docx`), PDF → Excel (`.xlsx`), PDF → PowerPoint (`.pptx`), PDF → JPG (`.zip`), PDF → PNG (`.zip`), Word → PDF, Excel → PDF, PowerPoint → PDF, JPG → PDF, PNG → PDF, HTML → PDF, PDF → PDF/A-2, PDF → Markdown (`.md`), PDF → Text (`.txt`) |
| **Edit & Sign** | 12 | Visual Edit PDF Canvas, Add Text, Add Images, Add Shapes, Highlight Text, Draw Annotations, Add Comments, Add Watermark, Add Page Numbers, Crop PDF, Fill PDF Forms (AcroForm inspection & flattening), Sign PDF (draw pad, typed signature, coordinate placement) |
| **Security** | 6 | Protect PDF (128-bit password encryption), Unlock PDF (authorized decryption), Redact Content (permanent rasterized black boxes), Remove Metadata, Compare PDFs (diff report), Repair PDF |
| **Advanced & OCR** | 11 | OCR PDF (`eng`, `mal`, `hin`, `spa`, `fra`, `deu`, `ara` + optional Gemini Vision OCR), Extract Images, Extract Tables, Extract Links, Extract Text, Scan Images to PDF, Headers & Footers, Resize PDF Pages, Change Page Dimensions, Create PDF from URL (SSRF-protected), Create PDF Portfolio |

### Browser-Local Privacy Mode
Implemented in `src/utils/localPdfProcessor.ts` using `pdf-lib` directly inside the browser (zero file upload required) for:
- `merge-pdf`, `rotate-pdf`, `extract-pages`, `delete-pages`, `remove-metadata`, `add-watermark`, `add-page-numbers`, `jpg-to-pdf`, and `png-to-pdf`.

### AI PDF Workspace (`src/components/AiWorkspace.tsx` & `src/services/aiService.ts`)
- **13 Document Modes:** Chat with PDF (multi-turn context), Summarize, Key Points, Explain Passage, Study Notes, Generate FAQs, Interactive MCQ Quiz, Interactive Flip Flashcards, Translate, Rewrite (tone-selectable), Structured Report, Extract Dates/People/Organizations/Figures/Action Items, and Compare 2 PDFs.
- **Page-Range Scoping:** Restrict analysis to specific pages (e.g., `1-3, 5`) prior to model invocation.
- **Resilient Server-Side Execution:** API key remains strictly server-side with automatic fallback between `gemini-4-hydrogen` and `gemini-3.1-flash-lite` on transient errors, plus safe React Markdown rendering (`src/components/SafeMarkdown.tsx`) and one-click export to PDF.

### Student Productivity Studio (`src/components/StudentStudio.tsx`)
- **AI Study Pack Generator:** Converts lecture PDFs into structured study notes, exam revision summaries, important questions with model answers, flip flashcards, and self-graded MCQs.
- **Study Notes & Assignment Builder:** Exports formatted academic PDFs with course code, author attribution, and custom titles.
- **Academic Cover Page Generator:** Produces clean title pages with institution, course, subtitle, author, and date metadata.
- **Textbook Scan OCR:** Recognizes scanned pages in Malayalam, Hindi, English, and other languages using Tesseract.js and multimodal Gemini Vision.

### File Workspace, Auth, Billing & Admin Console
- **File Manager (`FileWorkspace.tsx`):** Persistent document storage per authenticated user, search & MIME filtering, PDF.js modal preview, rename, delete, processing job history, and multi-file batch ZIP export.
- **Authentication (`AuthContext.tsx` & `AuthModal.tsx`):** Firebase Authentication with Google Sign-In, Email/Password registration, login, and password reset, backed by server-side ID token verification via `firebase-admin`.
- **Subscriptions (`AccountAndBillingView.tsx`):** Configurable Free, Pro, and Team tiers. Live Stripe Checkout (`/api/billing/checkout`) activates strictly when `STRIPE_SECRET_KEY` and Stripe Price IDs are configured (no simulated checkouts).
- **Admin Dashboard (`AdminDashboard.tsx`):** Role-protected telemetry for total/active users, job failure tracking, storage volume, tool usage breakdown, user role/plan management, audit logs, and live platform settings (AI model, retention hours, upload caps, free quotas, pricing).

---

## 5. Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend** | ![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb) ![TypeScript](https://img.shields.io/badge/TypeScript-1e293b?style=flat-square&logo=typescript&logoColor=38bdf8) ![Tailwind](https://img.shields.io/badge/Tailwind_CSS_v4-0f172a?style=flat-square&logo=tailwindcss&logoColor=38bdf8) ![Vite](https://img.shields.io/badge/Vite_8-1e1b4b?style=flat-square&logo=vite&logoColor=a78bfa) `lucide-react`, `motion`, `marked`, `pdfjs-dist` |
| **Backend Server** | ![Node.js](https://img.shields.io/badge/Node.js-111827?style=flat-square&logo=nodedotjs&logoColor=4ade80) ![Express](https://img.shields.io/badge/Express_4-1e293b?style=flat-square&logo=express&logoColor=ffffff) `tsx`, `multer`, `dotenv` |
| **PDF, Office & OCR Engines** | `pdf-lib`, `@pdf-lib/fontkit`, `pdfjs-dist`, **Ghostscript (`gs`)**, `docx`, `mammoth`, `xlsx`, `pptxgenjs`, `jszip`, `tesseract.js` |
| **AI Intelligence** | `@google/genai` (`gemini-4-hydrogen`, `gemini-3.1-flash-lite`) |
| **Database & ORM** | ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-0f172a?style=flat-square&logo=postgresql&logoColor=38bdf8) `pg`, `drizzle-orm`, `drizzle-kit` |
| **Auth & Security** | `firebase`, `firebase-admin`, magic-byte inspection, SSRF IP/hostname filtering, IP rate limiting, token-scoped downloads |

---

## 6. Installation & Setup

### Prerequisites
- **Node.js** `20+` and **npm**
- **Ghostscript (`gs`)** installed on the server host `PATH` (required for PDF compression presets, PDF/A-2 archiving, 128-bit encryption/decryption, rasterization to PNG/JPG, permanent redaction rasterization, and PDF repair)
- **PostgreSQL** database instance (local Postgres or Google Cloud SQL)
- **Google Gemini API Key** (`GEMINI_API_KEY`)
- **Firebase Project** (Web client config in `firebase-applet-config.json` + Admin SDK credentials/project context)

### 1. Clone & Install Dependencies
```bash
git clone <repository-url>
cd <repository-directory>
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Populate `.env` with your Gemini API key, PostgreSQL connection variables (`SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`), and optional admin/Stripe variables (see [Section 7](#7-environment-variables)).

Ensure `firebase-applet-config.json` is present in the repository root for Firebase client initialization (`src/lib/firebase.ts`).

### 3. Push Database Schema
Apply the Drizzle PostgreSQL schema defined in `src/db/schema.ts`:
```bash
npx drizzle-kit push --config=src/db/drizzle.config.ts
```

### 4. Run Tests & Type Check
```bash
# TypeScript static check (tsc --noEmit)
npm run lint

# Run Node.js unit & engine integration tests
npx --yes tsx --test \
  src/utils/pdfToolCatalog.test.ts \
  src/services/pdfSecurity.test.ts \
  src/services/pdfEngine.test.ts
```

### 5. Start Development Server
Runs Express (`server.ts`) on port `3000` with Vite middleware mounted:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 6. Production Build & Start
```bash
npm run build
npm run start
```

---

## 7. Environment Variables

### `.env.example`
```dotenv
# GEMINI_API_KEY: Required for Gemini AI API calls.
# AI Studio automatically injects this at runtime from user secrets.
GEMINI_API_KEY="MY_GEMINI_API_KEY"

# APP_URL: The URL where this applet is hosted.
APP_URL="MY_APP_URL"

# Optional comma-separated list of administrator email addresses
ADMIN_EMAILS=""

# Optional Stripe billing configuration (only active when configured)
STRIPE_SECRET_KEY=""
STRIPE_PRO_PRICE_ID=""
STRIPE_TEAM_PRICE_ID=""
```

### Variable Reference

| Variable | Required | Used In | Purpose |
| :--- | :---: | :--- | :--- |
| `GEMINI_API_KEY` | Yes | `src/services/aiService.ts` | Server-side credential for `@google/genai` analysis and multimodal OCR |
| `APP_URL` | Recommended | `server.ts` | Base public URL for Stripe checkout success/cancel redirect URLs |
| `SQL_HOST` | Yes | `src/db/index.ts`, `src/db/drizzle.config.ts` | PostgreSQL / Cloud SQL host address |
| `SQL_DB_NAME` | Yes | `src/db/index.ts`, `src/db/drizzle.config.ts` | Target PostgreSQL database name |
| `SQL_USER` | Yes | `src/db/index.ts` | Runtime database user for `pg.Pool` |
| `SQL_PASSWORD` | Yes | `src/db/index.ts` | Runtime database password |
| `SQL_ADMIN_USER` | For migrations | `src/db/drizzle.config.ts` | Admin database user for `drizzle-kit` schema pushes |
| `SQL_ADMIN_PASSWORD` | For migrations | `src/db/drizzle.config.ts` | Admin database password for `drizzle-kit` |
| `ADMIN_EMAILS` | Optional | `src/middleware/auth.ts` | Comma-separated emails automatically assigned the `admin` role |
| `STRIPE_SECRET_KEY` | Optional | `server.ts` | Stripe secret key enabling live subscription checkout sessions |
| `STRIPE_PRO_PRICE_ID` | Optional | `server.ts` | Stripe recurring Price ID for the Pro tier |
| `STRIPE_TEAM_PRICE_ID` | Optional | `server.ts` | Stripe recurring Price ID for the Team tier |
| `NODE_ENV` | Runtime | `server.ts` | Set to `production` to serve built `dist/` static assets |

---

## 8. Project Structure

```text
.
├── .env.example                 # Environment variable template
├── DEPLOYMENT.md                # Deployment & runtime architecture notes
├── firebase-applet-config.json  # Firebase project & web client configuration
├── index.html                   # SPA entry HTML & OpenGraph/SEO metadata
├── metadata.json                # Applet name, description, and server capability flags
├── package.json                 # Scripts (dev, start, build, lint) & dependencies
├── server.ts                    # Express server, API routes, Vite dev middleware, cleanup loop
├── tsconfig.json                # TypeScript compiler configuration
├── vite.config.ts               # Vite + Tailwind v4 plugin & static asset bundling
└── src/
    ├── App.tsx                  # Top-level view shell and global public config loader
    ├── index.css                # Tailwind v4 setup and class-based dark mode variant
    ├── main.tsx                 # React 19 root mount
    ├── assets/images/           # Editorial raster visuals used on the landing page
    ├── components/              # UI modules:
    │   ├── HomePage.tsx             # Landing hero, dropzone, catalog filter, FAQ, pricing
    │   ├── Navbar.tsx               # Top bar, Tools/AI dropdowns, theme toggle, mobile drawer
    │   ├── ToolWorkbench.tsx        # Unified workspace for all 53 tools + options + results
    │   ├── PdfCanvasPreview.tsx     # Interactive PDF.js renderer with click/drag overlays
    │   ├── AiWorkspace.tsx          # 13-mode Gemini Document Intelligence UI
    │   ├── StudentStudio.tsx        # Study pack, PDF builder, cover generator, OCR studio
    │   ├── FileWorkspace.tsx        # Saved documents, preview modal, batch ZIP, job history
    │   ├── AccountAndBillingView.tsx# Profile settings, plan limits, Stripe checkout trigger
    │   ├── AdminDashboard.tsx       # Metrics, user plan/role editor, audit logs, settings
    │   ├── AuthModal.tsx            # Google Sign-In, Email/Password auth, password reset
    │   └── SafeMarkdown.tsx         # XSS-safe React AST Markdown renderer via marked.lexer()
    ├── context/
    │   └── AuthContext.tsx          # Firebase auth state, dark mode toggle, guest job tracking
    ├── db/
    │   ├── drizzle.config.ts        # Drizzle Kit PostgreSQL config
    │   ├── index.ts                 # pg.Pool + Drizzle ORM instance
    │   ├── repository.ts            # Queries for users, documents, jobs, AI logs, settings
    │   └── schema.ts                # 6 PostgreSQL tables (users, documents, processing_jobs, etc.)
    ├── lib/
    │   ├── firebase.ts              # Client Firebase Auth initialization
    │   └── firebase-admin.ts        # Server-side ID token verification
    ├── middleware/
    │   └── auth.ts                  # optionalAuth, requireAuth, requireAdmin guards
    ├── services/
    │   ├── aiService.ts             # Gemini prompt execution, structured JSON schemas, fallback
    │   ├── pdfEngine.ts             # Core PDF/Office/OCR engine + pdfEngine.test.ts
    │   ├── pdfSecurity.ts           # Filename sanitization, path confinement, magic bytes, SSRF
    │   └── storageService.ts        # Ephemeral /tmp/pdfnova_storage manager with TTL expiry
    └── utils/
        ├── localPdfProcessor.ts     # Client-side zero-upload pdf-lib processor
        └── pdfToolCatalog.ts        # Metadata & schemas for 53 tools + pdfToolCatalog.test.ts
```

---

## 9. Usage Guide

1. **Quick Routing from the Hero Dropzone:** Drag PDF, Office (`.docx`, `.xlsx`, `.pptx`), image, HTML, or text files onto the homepage upload box, then select the target workflow (`Merge PDF`, `Compress PDF`, `Edit PDF`, `AI Chat`, etc.).
2. **Processing with Privacy Mode:** Inside compatible tool workbenches (`Merge`, `Rotate`, `Extract Pages`, `Delete Pages`, `Remove Metadata`, `Add Watermark`, `Add Page Numbers`, `JPG/PNG to PDF`), toggle **Local Browser Mode** to execute transforms directly in browser memory via `pdf-lib` with zero server upload.
3. **Interactive Visual Editing & Redaction:** Open `Edit PDF`, `Sign PDF`, or `Redact Content` to render pages through `PDF.js`, click or drag coordinates directly on the page canvas, add text/shapes/highlights/freehand ink/signatures, or burn irreversible rasterized redactions.
4. **Scoped AI Document Analysis:** In **AI Tools**, load a PDF (or click **Load Sample PDF** to test immediately), optionally set a page range like `1-2`, and run multi-turn Q&A, structured JSON quizzes, flashcards, entity extraction, or 2-document comparison.

---

## 10. API Documentation

All API routes are hosted by `server.ts` on port `3000`. Authenticated endpoints accept a Firebase ID token via `Authorization: Bearer <token>`. Optional-auth routes work seamlessly for guests and additionally persist document records when authenticated.

### Public & PDF Processing Endpoints

| Method | Endpoint | Auth | Parameters / Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | — | Service liveness check (`{ ok, service, timestamp }`) |
| `GET` | `/api/config/public` | Public | — | Returns retention hours, max upload caps, quotas, pricing, and whether Stripe billing is active |
| `GET` | `/api/sample-pdf` | Public | — | Streams a generated 3-page sample PDF (`PDFNova_Sample_Report.pdf`) |
| `POST` | `/api/pdf/inspect` | Public | `multipart/form-data` (`file`) | Returns page count, dimensions, rotations, text previews, link count, AcroForm fields, and metadata |
| `POST` | `/api/pdf/process/:toolId` | Optional | `multipart/form-data` (`files[]`, JSON `options`) | Executes any of the 53 tools, persists metadata if signed in, and returns byte metrics + token-signed download URL |
| `POST` | `/api/pdf/url-to-pdf` | Optional | JSON `{ url }` | Validates public `http/https` URL (blocking private/loopback IPs) and renders page text to PDF |
| `POST` | `/api/student/generate-pdf` | Optional | JSON `{ template, title, subtitle?, authorName?, institution?, courseCode?, dateStr?, bodyText? }` | Generates `notes`, `assignment`, or `cover` academic PDFs |
| `GET` | `/api/files/:fileKey/download` | Token or Owner | Query `?token=...&inline=1` | Streams processed file when token matches ephemeral entry or authenticated owner matches DB record |

### AI Endpoints

| Method | Endpoint | Auth | Parameters / Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/ai/analyze` | Optional | `multipart/form-data` (`file`, optional `secondaryFile`, `action`, `prompt`, `pageRange`, `targetLanguage`, `tone`, `history`) | Extracts document text/pages and runs Gemini analysis (`chat`, `summarize`, `quiz`, `flashcards`, `faqs`, `entities`, `compare`, etc.) |
| `POST` | `/api/ai/ocr-vision` | Optional | `multipart/form-data` (`file`, `languageHint`) | Runs multimodal Gemini Vision transcription on scanned PNG/JPG images |

### Workspace, Account & Admin Endpoints

| Method | Endpoint | Auth | Parameters / Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/workspace/files` | `requireAuth` | — | Lists the authenticated user's saved documents and processing job history |
| `POST` | `/api/workspace/upload` | `requireAuth` | `multipart/form-data` (`files[]`, max 15) | Uploads and indexes multiple files into the user's workspace |
| `PATCH` | `/api/workspace/files/:fileKey` | `requireAuth` | JSON `{ name }` | Renames a document owned by the signed-in user |
| `DELETE` | `/api/workspace/files/:fileKey` | `requireAuth` | — | Deletes a user's document record and removes the stored file from disk |
| `POST` | `/api/workspace/batch-zip` | `requireAuth` | JSON `{ fileKeys: string[] }` | Bundles multiple user-owned files into `pdfnova_workspace_bundle.zip` |
| `GET` | `/api/account/profile` | `requireAuth` | — | Fetches the authenticated user's profile, plan, and usage counters |
| `PATCH` | `/api/account/profile` | `requireAuth` | JSON `{ displayName, teamName }` | Updates display name and team workspace name |
| `POST` | `/api/billing/checkout` | `requireAuth` | JSON `{ plan: 'pro' \| 'team' }` | Creates a Stripe Checkout session when Stripe secrets are configured; returns `503` otherwise |
| `GET` | `/api/admin/overview` | `requireAdmin` | — | Returns user stats, job metrics, tool usage breakdown, audit logs, and system settings |
| `PATCH` | `/api/admin/users/:uid` | `requireAdmin` | JSON `{ plan?, role? }` | Updates a user's subscription tier or role (`user` / `admin`) |
| `PATCH` | `/api/admin/settings` | `requireAdmin` | JSON settings object | Persists platform configuration (AI model, retention TTL, upload limits, quotas, pricing) |

#### Example: Process a PDF via API
```bash
curl -X POST http://localhost:3000/api/pdf/process/compress-pdf \
  -F "files=@./sample.pdf" \
  -F 'options={"level":"balanced"}'
```

```json
{
  "success": true,
  "toolId": "compress-pdf",
  "toolName": "Compress PDF",
  "fileName": "sample_compressed.pdf",
  "fileKey": "1764857391000_a1b2c3d4e5f6.pdf",
  "mimeType": "application/pdf",
  "inputBytes": 4958,
  "outputBytes": 2896,
  "pageCount": 3,
  "summary": "Compressed by 42% (4958 B -> 2896 B) using balanced preset.",
  "expiresAt": "2026-12-05T14:30:00.000Z",
  "downloadUrl": "/api/files/1764857391000_a1b2c3d4e5f6.pdf/download?token=..."
}
```

---

## 11. Deployment

PDFNova serves both the compiled Vite frontend (`dist/`) and the Express API (`server.ts`) from port `3000`:

1. **Container / Node Host Requirements:**
   - Install **Ghostscript (`gs`)** in the container image (`apt-get install -y ghostscript`) so server-side compression, PDF/A-2 archiving, encryption/decryption, rasterization, and repair run cleanly.
   - Use a persistent container platform such as **Google Cloud Run** or a managed Node host rather than short-lived serverless functions so Ghostscript workloads, `/tmp/pdfnova_storage`, and the 15-minute file-expiration cleanup interval operate reliably.
2. **Database & Secrets:**
   - Attach your PostgreSQL / Cloud SQL database and run `npx drizzle-kit push --config=src/db/drizzle.config.ts`.
   - Set `NODE_ENV=production`, `GEMINI_API_KEY`, `APP_URL`, database credentials, and optional `ADMIN_EMAILS` / Stripe keys.
3. **Build & Run:**
   ```bash
   npm run build
   npm run start
   ```

Refer to `DEPLOYMENT.md` for additional architecture notes.

---

## 12. Roadmap

### Completed
- [x] 53-tool PDF suite across Organize, Compress, Convert, Edit & Sign, Security, and Advanced & OCR
- [x] Client-side zero-upload browser processing mode (`pdf-lib`) for 9 core PDF operations
- [x] Interactive `PDF.js` canvas preview with coordinate placement for text, shapes, highlights, ink, comments, signatures, and permanent redactions
- [x] Server-side Ghostscript integration for multi-tier compression, 128-bit password protection, PDF/A-2, page rasterization, and PDF repair
- [x] 13-mode AI PDF Workspace backed by `@google/genai` with page-range scoping, automatic fallback, safe Markdown rendering, and PDF export
- [x] Student Productivity Studio (study packs, notes/assignment PDF builder, cover page designer, multilingual textbook OCR including Malayalam)
- [x] PostgreSQL + Drizzle ORM schema (`users`, `documents`, `processing_jobs`, `ai_interactions`, `system_settings`, `audit_logs`) & Firebase Authentication
- [x] File Manager with batch ZIP export and role-protected Admin Console
- [x] Unit and engine test suite (`pdfToolCatalog.test.ts`, `pdfSecurity.test.ts`, `pdfEngine.test.ts`)

### Configurable / Optional Integrations
- [ ] Live subscription checkout activation (supported via `/api/billing/checkout`; requires configuring `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, and `STRIPE_TEAM_PRICE_ID`)

### Planned Improvements
- [ ] Stripe webhook listener for automatic subscription tier synchronization upon invoice renewal/cancellation
- [ ] Shared team workspace invitation links and multi-user document ACLs
- [ ] Cloud object storage adapter (GCS / S3) for long-term workspace retention beyond ephemeral container disk
- [ ] Full browser E2E test suite integrated into CI

---

## 13. Contributing

Contributions, bug reports, and feature proposals are welcome:

1. **Fork & Branch:** Create a feature branch from `main` (e.g., `git checkout -b feat/your-feature`).
2. **Follow Code Standards:** Keep business logic decoupled from React components and preserve server-side secret isolation and file-validation checks (`pdfSecurity.ts`).
3. **Verify Before Opening a PR:**
   ```bash
   npm run lint
   npx --yes tsx --test \
     src/utils/pdfToolCatalog.test.ts \
     src/services/pdfSecurity.test.ts \
     src/services/pdfEngine.test.ts
   npm run build
   ```
4. **Bug Reports:** Include steps to reproduce, the tool ID or API endpoint involved, and expected vs. actual behavior.

---

## 14. License

No `LICENSE` file is currently included in this repository, and `package.json` is marked `"private": true`. Add an explicit open-source or proprietary license file before public distribution.

---

<div align="center">

<br />

**PDFNova** — *Every PDF Tool. One Powerful Workspace.*

[Launch Live App](https://ais-pre-dqsv6c4yb4pj5uozhensza-524577821568.asia-southeast1.run.app)

</div>

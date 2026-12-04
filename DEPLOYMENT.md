# PDFNova Deployment & Architecture Guide

## Architecture Overview

PDFNova runs a full-stack TypeScript application with:
- **Frontend**: React 19 + Vite + Tailwind CSS v4 + PDF.js (`pdfjs-dist`) + client-side `pdf-lib` local processing mode.
- **Backend (`server.ts`)**: Express server handling file uploads (`multer`), real PDF engines (`pdf-lib`, `pdfjs-dist`, Ghostscript `gs`, `docx`, `xlsx`, `pptxgenjs`, `mammoth`, `jszip`, `tesseract.js`), Gemini Document Intelligence (`@google/genai`), and Firebase ID token verification (`firebase-admin`).
- **Database**: Cloud SQL PostgreSQL via Drizzle ORM (`src/db/schema.ts`).

## Environment Variables

Configure these in your server secrets / environment (see `.env.example`):
- `GEMINI_API_KEY`: Server-side Gemini API key (never exposed to browser code).
- `APP_URL`: Public service URL for checkout redirects.
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Provided automatically by Cloud SQL integration.
- `ADMIN_EMAILS` (optional): Comma-separated emails granted admin dashboard access.
- `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, `STRIPE_TEAM_PRICE_ID` (optional): Enables live Stripe subscription checkout.

## Build & Start

```bash
npm run build
npm run start
```

For large high-concurrency deployments (such as Vercel frontends paired with heavy Ghostscript/OCR tasks), deploy `server.ts` on a persistent Node container service (e.g. Cloud Run) so Ghostscript and background cleanup intervals are not constrained by short serverless timeouts.

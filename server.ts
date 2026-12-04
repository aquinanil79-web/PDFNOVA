import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import multer from 'multer';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { optionalAuth, requireAuth, requireAdmin, AuthRequest } from './src/middleware/auth.ts';
import {
  getToolById,
  parsePageRangeSpec,
} from './src/utils/pdfToolCatalog.ts';
import { sanitizeFilename } from './src/services/pdfSecurity.ts';
import {
  extractPdfDetails,
  generateSamplePdfBuffer,
  generateStudentDocumentPdf,
  processPdfTool,
} from './src/services/pdfEngine.ts';
import {
  cleanupExpiredFiles,
  deleteStoredFile,
  getEphemeralEntry,
  readStoredFile,
  saveFileBuffer,
} from './src/services/storageService.ts';
import { runDocumentAiTask, runMultimodalOcr, AiTaskAction } from './src/services/aiService.ts';
import {
  adminUpdateUserPlanAndRole,
  createDocumentRecord,
  deleteDocumentForUser,
  getAdminAnalytics,
  getDocumentByKey,
  getSystemSettings,
  listDocumentsForUser,
  listProcessingJobsForUser,
  recordAiInteraction,
  recordAuditLog,
  recordProcessingJob,
  renameDocumentForUser,
  updateSystemSettings,
} from './src/db/repository.ts';
import { db } from './src/db/index.ts';
import { users } from './src/db/schema.ts';
import { eq } from 'drizzle-orm';

const app = express();
const PORT = 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '15mb' }));

// Sliding-window rate limiter per IP
const rateBucket = new Map<string, number[]>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const now = Date.now();
    const hits = (rateBucket.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (hits.length >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait a moment before submitting another request.',
      });
    }
    hits.push(now);
    rateBucket.set(ip, hits);
    next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB hard cap per file
    files: 20,
  },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pdfnova', timestamp: new Date().toISOString() });
});

app.get('/api/config/public', async (_req, res) => {
  const settings = await getSystemSettings();
  const billingConfigured = Boolean(
    process.env.STRIPE_SECRET_KEY &&
      (process.env.STRIPE_PRO_PRICE_ID || process.env.STRIPE_TEAM_PRICE_ID)
  );
  res.json({
    retentionHours: settings.retentionHours,
    maxUploadMbFree: settings.maxUploadMbFree,
    maxUploadMbPro: settings.maxUploadMbPro,
    dailyJobsFree: settings.dailyJobsFree,
    dailyAiFree: settings.dailyAiFree,
    pricing: settings.pricing,
    billingConfigured,
    aiModel: settings.aiModel,
  });
});

app.get('/api/sample-pdf', async (_req, res) => {
  try {
    const buf = await generateSamplePdfBuffer();
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="PDFNova_Sample_Report.pdf"');
    res.send(buf);
  } catch (err: unknown) {
    console.error('Sample PDF error:', err);
    res.status(500).json({ error: 'Unable to generate sample PDF.' });
  }
});

app.post(
  '/api/pdf/inspect',
  rateLimit(60, 60_000),
  upload.single('file'),
  async (req: Request, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No PDF file uploaded.' });
      }
      const details = await extractPdfDetails(req.file.buffer);
      res.json({
        fileName: sanitizeFilename(req.file.originalname),
        sizeBytes: req.file.size,
        pageCount: details.pageCount,
        pages: details.pages.map((p) => ({
          pageNumber: p.pageNumber,
          width: p.width,
          height: p.height,
          rotation: p.rotation,
          previewText: p.text.slice(0, 260),
        })),
        linksCount: details.links.length,
        formFields: details.formFields,
        metadata: details.metadata,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect PDF.';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/pdf/process/:toolId',
  rateLimit(40, 60_000),
  optionalAuth,
  upload.array('files', 20),
  async (req: AuthRequest, res: Response) => {
    const startMs = Date.now();
    const { toolId } = req.params;
    const tool = getToolById(toolId);
    if (!tool) {
      return res.status(404).json({ error: `Unknown tool: ${toolId}` });
    }

    const uploadedFiles = (req.files as Express.Multer.File[]) || [];
    const ownerUid = req.user?.uid || `guest:${req.ip || 'anon'}`;

    let parsedOptions: Record<string, unknown> = {};
    if (typeof req.body?.options === 'string') {
      try {
        parsedOptions = JSON.parse(req.body.options);
      } catch {
        return res.status(400).json({ error: 'Invalid tool options payload.' });
      }
    } else if (req.body && typeof req.body === 'object') {
      parsedOptions = req.body;
    }

    try {
      const settings = await getSystemSettings();
      const inputBytes = uploadedFiles.reduce((sum, f) => sum + f.size, 0);

      const result = await processPdfTool(
        toolId,
        uploadedFiles.map((f) => ({
          originalname: f.originalname,
          mimetype: f.mimetype,
          buffer: f.buffer,
        })),
        parsedOptions
      );

      const ext = path.extname(result.fileName).replace('.', '') || tool.outputExtension;
      const saved = await saveFileBuffer({
        buffer: result.buffer,
        fileName: result.fileName,
        mimeType: result.mimeType,
        extension: ext,
        ownerUid,
        ttlHours: settings.retentionHours,
      });

      if (req.user) {
        await createDocumentRecord({
          userUid: req.user.uid,
          fileKey: saved.fileKey,
          name: result.fileName,
          mimeType: result.mimeType,
          sizeBytes: result.buffer.length,
          pageCount: result.pageCount,
          status: 'ready',
          sourceTool: tool.id,
          expiresAt: saved.expiresAt,
        });
      }

      await recordProcessingJob({
        userUid: ownerUid,
        toolId: tool.id,
        toolName: tool.name,
        inputFileNames: uploadedFiles.map((f) => sanitizeFilename(f.originalname)),
        outputFileName: result.fileName,
        outputFileKey: saved.fileKey,
        inputBytes,
        outputBytes: result.buffer.length,
        durationMs: Date.now() - startMs,
        status: 'completed',
      });

      res.json({
        success: true,
        toolId: tool.id,
        toolName: tool.name,
        fileName: result.fileName,
        fileKey: saved.fileKey,
        mimeType: result.mimeType,
        inputBytes,
        outputBytes: result.buffer.length,
        pageCount: result.pageCount,
        summary: result.summary,
        extractedText: result.extractedText,
        metadata: result.metadata,
        expiresAt: saved.expiresAt.toISOString(),
        downloadUrl: `/api/files/${encodeURIComponent(saved.fileKey)}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'PDF processing failed.';
      await recordProcessingJob({
        userUid: ownerUid,
        toolId: tool.id,
        toolName: tool.name,
        inputFileNames: uploadedFiles.map((f) => sanitizeFilename(f.originalname)),
        outputFileName: '',
        outputFileKey: '',
        inputBytes: uploadedFiles.reduce((sum, f) => sum + f.size, 0),
        outputBytes: 0,
        durationMs: Date.now() - startMs,
        status: 'failed',
        errorMessage: msg,
      }).catch(() => {});
      await recordAuditLog('error', `tool_failed:${tool.id}`, ownerUid, msg).catch(() => {});
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/pdf/url-to-pdf',
  rateLimit(20, 60_000),
  optionalAuth,
  async (req: AuthRequest, res: Response) => {
    const startMs = Date.now();
    const ownerUid = req.user?.uid || `guest:${req.ip || 'anon'}`;
    try {
      const url = String(req.body?.url || '').trim();
      if (!url) {
        return res.status(400).json({ error: 'Please provide a public website URL.' });
      }
      const settings = await getSystemSettings();
      const result = await processPdfTool('url-to-pdf', [], { url });
      const saved = await saveFileBuffer({
        buffer: result.buffer,
        fileName: result.fileName,
        mimeType: result.mimeType,
        extension: 'pdf',
        ownerUid,
        ttlHours: settings.retentionHours,
      });

      if (req.user) {
        await createDocumentRecord({
          userUid: req.user.uid,
          fileKey: saved.fileKey,
          name: result.fileName,
          mimeType: result.mimeType,
          sizeBytes: result.buffer.length,
          pageCount: result.pageCount,
          status: 'ready',
          sourceTool: 'url-to-pdf',
          expiresAt: saved.expiresAt,
        });
      }

      await recordProcessingJob({
        userUid: ownerUid,
        toolId: 'url-to-pdf',
        toolName: 'Create PDF from URL',
        inputFileNames: [url],
        outputFileName: result.fileName,
        outputFileKey: saved.fileKey,
        inputBytes: 0,
        outputBytes: result.buffer.length,
        durationMs: Date.now() - startMs,
        status: 'completed',
      });

      res.json({
        success: true,
        fileName: result.fileName,
        fileKey: saved.fileKey,
        outputBytes: result.buffer.length,
        pageCount: result.pageCount,
        summary: result.summary,
        downloadUrl: `/api/files/${encodeURIComponent(saved.fileKey)}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to convert URL to PDF.';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/student/generate-pdf',
  rateLimit(30, 60_000),
  optionalAuth,
  async (req: AuthRequest, res: Response) => {
    const ownerUid = req.user?.uid || `guest:${req.ip || 'anon'}`;
    try {
      const { template, title, subtitle, authorName, institution, courseCode, dateStr, bodyText } =
        req.body || {};
      if (!title || !String(title).trim()) {
        return res.status(400).json({ error: 'Please enter a title for your document.' });
      }
      const generated = await generateStudentDocumentPdf({
        template: template === 'assignment' || template === 'cover' ? template : 'notes',
        title: String(title),
        subtitle: subtitle ? String(subtitle) : undefined,
        authorName: authorName ? String(authorName) : undefined,
        institution: institution ? String(institution) : undefined,
        courseCode: courseCode ? String(courseCode) : undefined,
        dateStr: dateStr ? String(dateStr) : undefined,
        bodyText: bodyText ? String(bodyText) : undefined,
      });

      const settings = await getSystemSettings();
      const saved = await saveFileBuffer({
        buffer: generated.buffer,
        fileName: generated.fileName,
        mimeType: 'application/pdf',
        extension: 'pdf',
        ownerUid,
        ttlHours: settings.retentionHours,
      });

      if (req.user) {
        await createDocumentRecord({
          userUid: req.user.uid,
          fileKey: saved.fileKey,
          name: generated.fileName,
          mimeType: 'application/pdf',
          sizeBytes: generated.buffer.length,
          pageCount: generated.pageCount,
          status: 'ready',
          sourceTool: `student-${template || 'notes'}`,
          expiresAt: saved.expiresAt,
        });
      }

      res.json({
        success: true,
        fileName: generated.fileName,
        fileKey: saved.fileKey,
        outputBytes: generated.buffer.length,
        pageCount: generated.pageCount,
        downloadUrl: `/api/files/${encodeURIComponent(saved.fileKey)}/download?token=${encodeURIComponent(saved.downloadToken)}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate student PDF.';
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/ai/analyze',
  rateLimit(30, 60_000),
  optionalAuth,
  upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'secondaryFile', maxCount: 1 },
  ]),
  async (req: AuthRequest, res: Response) => {
    const ownerUid = req.user?.uid || `guest:${req.ip || 'anon'}`;
    try {
      const settings = await getSystemSettings();
      if (req.userRecord && req.userRecord.plan === 'free' && req.userRecord.aiRequestsUsed >= settings.dailyAiFree) {
        return res.status(429).json({
          error: `Free plan AI request limit (${settings.dailyAiFree}) reached. Upgrade to Pro for expanded capacity.`,
        });
      }

      const filesMap = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const primaryFile = filesMap.file?.[0];
      const secondaryFile = filesMap.secondaryFile?.[0];

      const action = String(req.body?.action || 'summarize') as AiTaskAction;
      const prompt = req.body?.prompt ? String(req.body.prompt) : undefined;
      const pageRange = req.body?.pageRange ? String(req.body.pageRange) : '';
      const targetLanguage = req.body?.targetLanguage ? String(req.body.targetLanguage) : undefined;
      const tone = req.body?.tone ? String(req.body.tone) : undefined;
      let history: { role: 'user' | 'model'; text: string }[] = [];
      if (typeof req.body?.history === 'string' && req.body.history.trim()) {
        try {
          history = JSON.parse(req.body.history);
        } catch {
          history = [];
        }
      }

      let docText = String(req.body?.documentText || '');
      let docName = String(req.body?.documentName || 'Uploaded Document');
      let pageCount = 0;
      let pageSelectionLabel = '';

      if (primaryFile) {
        docName = sanitizeFilename(primaryFile.originalname);
        const details = await extractPdfDetails(primaryFile.buffer);
        pageCount = details.pageCount;
        if (pageRange.trim()) {
          const selected = parsePageRangeSpec(pageRange, details.pageCount, {
            preserveOrder: false,
            deduplicate: true,
          });
          if (selected.length > 0) {
            pageSelectionLabel = `pages ${selected.join(', ')}`;
            docText = details.pages
              .filter((p) => selected.includes(p.pageNumber))
              .map((p) => `[Page ${p.pageNumber}]\n${p.text}`)
              .join('\n\n');
          } else {
            docText = details.fullText;
          }
        } else {
          docText = details.fullText;
        }
      }

      let secondaryText = String(req.body?.secondaryText || '');
      if (secondaryFile) {
        const secDetails = await extractPdfDetails(secondaryFile.buffer);
        secondaryText = secDetails.fullText;
      }

      const aiResult = await runDocumentAiTask({
        action,
        documentText: docText,
        secondaryText,
        prompt,
        targetLanguage,
        tone,
        pageSelectionLabel,
        model: settings.aiModel,
        history,
      });

      await recordAiInteraction({
        userUid: ownerUid,
        documentName: docName,
        action,
        model: aiResult.model,
        promptPreview: (prompt || action).slice(0, 120),
        tokensApprox: Math.round(docText.length / 4),
        status: 'completed',
      });

      res.json({
        success: true,
        action,
        model: aiResult.model,
        documentName: docName,
        pageCount,
        extractedTextPreview: docText.slice(0, 8000),
        text: aiResult.text,
        structured: aiResult.structured,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI analysis failed.';
      await recordAuditLog('error', 'ai_analyze_failed', ownerUid, msg).catch(() => {});
      res.status(400).json({ error: msg });
    }
  }
);

app.post(
  '/api/ai/ocr-vision',
  rateLimit(20, 60_000),
  optionalAuth,
  upload.single('file'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Upload an image scan (PNG or JPG).' });
      }
      const settings = await getSystemSettings();
      const languageHint = String(req.body?.languageHint || 'English and Malayalam');
      const result = await runMultimodalOcr({
        imageBase64: req.file.buffer.toString('base64'),
        mimeType: req.file.mimetype || 'image/png',
        languageHint,
        model: settings.aiModel,
      });
      res.json({ success: true, text: result.text, model: result.model });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Vision OCR failed.';
      res.status(400).json({ error: msg });
    }
  }
);

app.get('/api/files/:fileKey/download', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    const fileKey = String(req.params.fileKey || '');
    const token = String(req.query.token || '');
    const inline = req.query.inline === '1';

    const ephemeral = getEphemeralEntry(fileKey);
    const dbDoc = await getDocumentByKey(fileKey);

    let authorized = false;
    let fileName = 'document.pdf';
    let mimeType = 'application/pdf';

    if (ephemeral && token && ephemeral.downloadToken === token) {
      authorized = true;
      fileName = ephemeral.fileName;
      mimeType = ephemeral.mimeType;
    } else if (req.user && dbDoc && dbDoc.userUid === req.user.uid) {
      authorized = true;
      fileName = dbDoc.name;
      mimeType = dbDoc.mimeType;
    }

    if (!authorized) {
      return res.status(403).json({ error: 'Access denied or download link has expired.' });
    }

    const buf = await readStoredFile(fileKey);
    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `${inline ? 'inline' : 'attachment'}; filename="${sanitizeFilename(fileName)}"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buf);
  } catch {
    res.status(404).json({ error: 'File not found or expired.' });
  }
});

// Authenticated User File Workspace
app.get('/api/workspace/files', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const docs = await listDocumentsForUser(req.user!.uid);
    const jobs = await listProcessingJobsForUser(req.user!.uid);
    res.json({ documents: docs, jobs });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load workspace.' });
  }
});

app.post(
  '/api/workspace/upload',
  requireAuth,
  upload.array('files', 15),
  async (req: AuthRequest, res: Response) => {
    try {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        return res.status(400).json({ error: 'Select one or more files to upload.' });
      }
      const settings = await getSystemSettings();
      const created = [];
      for (const f of files) {
        const safeName = sanitizeFilename(f.originalname);
        const ext = path.extname(safeName).replace('.', '') || 'bin';
        let pageCount = 0;
        if (ext.toLowerCase() === 'pdf') {
          try {
            const info = await extractPdfDetails(f.buffer);
            pageCount = info.pageCount;
          } catch {
            pageCount = 0;
          }
        }
        const saved = await saveFileBuffer({
          buffer: f.buffer,
          fileName: safeName,
          mimeType: f.mimetype || 'application/octet-stream',
          extension: ext,
          ownerUid: req.user!.uid,
          ttlHours: settings.retentionHours,
        });
        const rec = await createDocumentRecord({
          userUid: req.user!.uid,
          fileKey: saved.fileKey,
          name: safeName,
          mimeType: f.mimetype || 'application/octet-stream',
          sizeBytes: f.size,
          pageCount,
          status: 'ready',
          sourceTool: 'upload',
          expiresAt: saved.expiresAt,
        });
        created.push(rec);
      }
      res.json({ documents: created });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  }
);

app.patch('/api/workspace/files/:fileKey', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const newName = sanitizeFilename(String(req.body?.name || ''));
    const updated = await renameDocumentForUser(req.user!.uid, req.params.fileKey, newName);
    if (!updated) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    res.json({ document: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Rename failed.' });
  }
});

app.delete('/api/workspace/files/:fileKey', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const deleted = await deleteDocumentForUser(req.user!.uid, req.params.fileKey);
    if (!deleted) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    await deleteStoredFile(req.params.fileKey);
    res.json({ deleted: true });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
  }
});

app.post('/api/workspace/batch-zip', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const fileKeys = Array.isArray(req.body?.fileKeys) ? (req.body.fileKeys as string[]) : [];
    if (fileKeys.length === 0) {
      return res.status(400).json({ error: 'Select at least one file to bundle.' });
    }
    const zip = new JSZip();
    let added = 0;
    for (const key of fileKeys) {
      const doc = await getDocumentByKey(key);
      if (!doc || doc.userUid !== req.user!.uid) continue;
      try {
        const buf = await readStoredFile(key);
        zip.file(sanitizeFilename(doc.name), buf);
        added++;
      } catch {
        // File may have expired on disk
      }
    }
    if (added === 0) {
      return res.status(404).json({ error: 'None of the selected files are available on disk.' });
    }
    const zipBuf = await zip.generateAsync({ type: 'nodebuffer' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="pdfnova_workspace_bundle.zip"');
    res.send(zipBuf);
  } catch {
    res.status(500).json({ error: 'Failed to create ZIP archive.' });
  }
});

// Account endpoints
app.get('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  res.json({ user: req.userRecord });
});

app.patch('/api/account/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const displayName = String(req.body?.displayName || '').slice(0, 80);
    const teamName = String(req.body?.teamName || '').slice(0, 80);
    const rows = await db
      .update(users)
      .set({ displayName, teamName })
      .where(eq(users.uid, req.user!.uid))
      .returning();
    res.json({ user: rows[0] });
  } catch {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Real billing endpoint: only activates checkout when Stripe credentials are configured
app.post('/api/billing/checkout', requireAuth, async (req: AuthRequest, res: Response) => {
  const plan = String(req.body?.plan || 'pro');
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const priceId =
    plan === 'team' ? process.env.STRIPE_TEAM_PRICE_ID : process.env.STRIPE_PRO_PRICE_ID;

  if (!stripeKey || !priceId) {
    return res.status(503).json({
      error:
        'Live billing checkout is not configured yet. Set STRIPE_SECRET_KEY and plan price IDs in server secrets to enable real subscription checkout.',
    });
  }

  try {
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const body = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      customer_email: req.userRecord?.email || '',
      success_url: `${appUrl}/?checkout=success`,
      cancel_url: `${appUrl}/?checkout=cancel`,
    });
    const stripeResp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    const stripeJson = (await stripeResp.json()) as { url?: string; error?: { message?: string } };
    if (!stripeResp.ok || !stripeJson.url) {
      return res.status(400).json({ error: stripeJson.error?.message || 'Stripe checkout failed.' });
    }
    res.json({ checkoutUrl: stripeJson.url });
  } catch {
    res.status(500).json({ error: 'Unable to reach billing provider.' });
  }
});

// Admin endpoints (strictly requireAuth + requireAdmin)
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const analytics = await getAdminAnalytics();
    const settings = await getSystemSettings();
    res.json({ analytics, settings });
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin overview.' });
  }
});

app.patch('/api/admin/users/:uid', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const plan = req.body?.plan ? String(req.body.plan) : undefined;
    const role = req.body?.role ? String(req.body.role) : undefined;
    const updated = await adminUpdateUserPlanAndRole(req.params.uid, { plan, role });
    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }
    await recordAuditLog(
      'info',
      'admin_user_updated',
      req.user!.uid,
      `Updated user ${req.params.uid}: plan=${plan || '-'}, role=${role || '-'}`
    );
    res.json({ user: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update user.' });
  }
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const nextSettings = await updateSystemSettings(req.body || {}, req.user!.email || req.user!.uid);
    await recordAuditLog('info', 'admin_settings_updated', req.user!.uid, 'Updated platform settings');
    res.json({ settings: nextSettings });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings.' });
  }
});

// Global error handler for Multer & unexpected JSON errors
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  const msg = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: msg });
});

async function startServer() {
  setInterval(() => {
    cleanupExpiredFiles().catch(() => {});
  }, 15 * 60 * 1000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PDFNova server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();

import { GoogleGenAI, Type, GenerateContentResponse } from '@google/genai';

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 18000,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export const ALLOWED_AI_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;

export function resolveSafeAiModel(requested?: string): string {
  if (requested && (ALLOWED_AI_MODELS as readonly string[]).includes(requested)) {
    return requested;
  }
  return 'gemini-4-hydrogen';
}

function isTransientAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /503|UNAVAILABLE|high demand|429|RESOURCE_EXHAUSTED|overloaded|500|INTERNAL|fetch failed|ETIMEDOUT|ECONNRESET|timeout/i.test(
    msg
  );
}

function formatCleanAiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (isTransientAiError(err)) {
    return new Error('AI service is temporarily busy or unreachable. Please try again in a few seconds.');
  }
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
      const msg = parsed?.error?.message || parsed?.message;
      if (msg) return new Error(msg);
    } catch {
      // fall through
    }
  }
  return err instanceof Error ? err : new Error(raw || 'AI request failed.');
}

async function generateWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  run: (modelToUse: string) => Promise<GenerateContentResponse>
): Promise<{ response: GenerateContentResponse; usedModel: string }> {
  try {
    const response = await run(primaryModel);
    return { response, usedModel: primaryModel };
  } catch (err) {
    if (isTransientAiError(err)) {
      const fallbackModel =
        primaryModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
      try {
        const response = await run(fallbackModel);
        return { response, usedModel: fallbackModel };
      } catch (fallbackErr) {
        throw formatCleanAiError(fallbackErr);
      }
    }
    throw formatCleanAiError(err);
  }
}

function truncateDocumentContext(text: string, maxChars = 48000): string {
  const cleaned = (text || '').trim();
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars) + '\n\n[Document truncated to fit context window]';
}

export type AiTaskAction =
  | 'chat'
  | 'summarize'
  | 'explain'
  | 'key_points'
  | 'notes'
  | 'faqs'
  | 'quiz'
  | 'flashcards'
  | 'translate'
  | 'rewrite'
  | 'report'
  | 'entities'
  | 'compare'
  | 'revision_summary'
  | 'important_questions';

export async function runDocumentAiTask(input: {
  action: AiTaskAction;
  documentText: string;
  secondaryText?: string;
  prompt?: string;
  targetLanguage?: string;
  tone?: string;
  pageSelectionLabel?: string;
  model?: string;
  history?: { role: 'user' | 'model'; text: string }[];
}): Promise<{
  text?: string;
  structured?: unknown;
  model: string;
}> {
  const ai = createAiClient();
  const model = resolveSafeAiModel(input.model);
  const docContext = truncateDocumentContext(input.documentText);
  if (!docContext) {
    throw new Error('No readable text was found in this document. Try running OCR PDF first.');
  }

  const scopeNote = input.pageSelectionLabel
    ? `Focus specifically on ${input.pageSelectionLabel}.`
    : 'Analyze the full uploaded document content provided below.';

  // Structured JSON outputs for Quizzes, Flashcards, FAQs, Entities
  if (input.action === 'quiz') {
    const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
      ai.models.generateContent({
        model: m,
        contents: `${scopeNote}\n\nCreate 6 high-quality multiple-choice questions (MCQs) strictly grounded in the document content below. Each question must have 4 options, a 0-based correctIndex, and a concise explanation referencing the document.\n\nDOCUMENT CONTENT:\n${docContext}`,
        config: {
          systemInstruction: 'You are an expert academic assessment designer. Ground every question strictly in the provided document text.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
        },
      })
    );
    const parsed = JSON.parse((response.text ?? '[]').trim());
    return { structured: parsed, model: usedModel };
  }

  if (input.action === 'flashcards') {
    const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
      ai.models.generateContent({
        model: m,
        contents: `${scopeNote}\n\nGenerate 8 concise study flashcards (front term/question and back definition/answer) strictly grounded in the document content below.\n\nDOCUMENT CONTENT:\n${docContext}`,
        config: {
          systemInstruction: 'You are a university study coach. Create clear, memorable flashcards directly from the document.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
                topic: { type: Type.STRING },
              },
              required: ['front', 'back', 'topic'],
            },
          },
        },
      })
    );
    const parsed = JSON.parse((response.text ?? '[]').trim());
    return { structured: parsed, model: usedModel };
  }

  if (input.action === 'faqs') {
    const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
      ai.models.generateContent({
        model: m,
        contents: `${scopeNote}\n\nGenerate 6 insightful Frequently Asked Questions and accurate answers grounded strictly in the document below.\n\nDOCUMENT CONTENT:\n${docContext}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
              },
              required: ['question', 'answer'],
            },
          },
        },
      })
    );
    const parsed = JSON.parse((response.text ?? '[]').trim());
    return { structured: parsed, model: usedModel };
  }

  if (input.action === 'entities') {
    const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
      ai.models.generateContent({
        model: m,
        contents: `${scopeNote}\n\nExtract all important dates, people/names, organizations, monetary/numeric figures, and key action items or commitments from the document below.\n\nDOCUMENT CONTENT:\n${docContext}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              dates: { type: Type.ARRAY, items: { type: Type.STRING } },
              people: { type: Type.ARRAY, items: { type: Type.STRING } },
              organizations: { type: Type.ARRAY, items: { type: Type.STRING } },
              keyFigures: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionItems: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['dates', 'people', 'organizations', 'keyFigures', 'actionItems'],
          },
        },
      })
    );
    const parsed = JSON.parse((response.text ?? '{}').trim());
    return { structured: parsed, model: usedModel };
  }

  // Conversational & Markdown Prose tasks
  let instructionPrompt = '';
  switch (input.action) {
    case 'summarize':
      instructionPrompt = `${scopeNote}\nProvide an executive summary with a concise overview paragraph, major themes, and key conclusions.`;
      break;
    case 'revision_summary':
      instructionPrompt = `${scopeNote}\nCreate a high-yield exam revision summary organized by core concepts, definitions, formulas/rules, and quick-recall takeaways.`;
      break;
    case 'important_questions':
      instructionPrompt = `${scopeNote}\nExtract the 8 most important exam-style or analytical questions this document answers, along with concise model answers.`;
      break;
    case 'explain':
      instructionPrompt = `${scopeNote}\nExplain the complex concepts or passage below in clear, accessible plain English with concrete examples.\n\nPASSAGE OR FOCUS:\n${input.prompt || 'Explain the hardest technical or dense sections in the document.'}`;
      break;
    case 'key_points':
      instructionPrompt = `${scopeNote}\nExtract the most critical key points and takeaways as a structured bulleted list.`;
      break;
    case 'notes':
      instructionPrompt = `${scopeNote}\nGenerate clean, well-structured study notes with headings, bullet points, definitions, and takeaways suitable for exporting as a study PDF.`;
      break;
    case 'translate':
      instructionPrompt = `${scopeNote}\nTranslate the document content accurately into ${input.targetLanguage || 'Spanish'}, preserving structure, headings, and meaning.`;
      break;
    case 'rewrite':
      instructionPrompt = `${scopeNote}\nRewrite the document content in a ${input.tone || 'clear, executive'} tone while preserving every factual detail.\n${input.prompt ? `Additional guidance: ${input.prompt}` : ''}`;
      break;
    case 'report':
      instructionPrompt = `${scopeNote}\nSynthesize the document into a formal structured report with: 1. Executive Summary, 2. Core Findings, 3. Supporting Evidence, 4. Risks & Gaps, and 5. Recommended Next Steps.`;
      break;
    case 'compare': {
      const docB = truncateDocumentContext(input.secondaryText || '', 24000);
      if (!docB) {
        throw new Error('Please upload or provide a second document to compare.');
      }
      const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
        ai.models.generateContent({
          model: m,
          contents: `Compare Document A and Document B in detail. Highlight: 1. Major Additions, 2. Removals, 3. Changed Figures/Clauses, and 4. Overall Semantic Differences.\n\nDOCUMENT A:\n${truncateDocumentContext(input.documentText, 24000)}\n\nDOCUMENT B:\n${docB}`,
          config: {
            systemInstruction: 'You are a meticulous document analyst. Base every difference strictly on the two documents provided.',
          },
        })
      );
      return { text: response.text || '', model: usedModel };
    }
    case 'chat':
    default: {
      const historyBlock = (input.history || [])
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
        .join('\n');
      instructionPrompt = `${scopeNote}\nAnswer the user's question accurately using ONLY the uploaded document content. Cite page numbers when visible in [Page N] markers. If the answer is not in the document, state that clearly.\n\n${historyBlock ? `CONVERSATION SO FAR:\n${historyBlock}\n\n` : ''}USER QUESTION: ${input.prompt || 'What is this document about?'}`;
      break;
    }
  }

  const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
    ai.models.generateContent({
      model: m,
      contents: `${instructionPrompt}\n\nDOCUMENT CONTENT:\n${docContext}`,
      config: {
        systemInstruction:
          'You are PDFNova Document Intelligence. Be accurate, concise, well-formatted with clean markdown headings and lists, and always ground answers in the provided document text.',
      },
    })
  );

  return { text: response.text || '', model: usedModel };
}

export async function runMultimodalOcr(input: {
  imageBase64: string;
  mimeType: string;
  languageHint?: string;
  model?: string;
}): Promise<{ text: string; model: string }> {
  const ai = createAiClient();
  const model = resolveSafeAiModel(input.model);

  const lang = input.languageHint || 'English and Malayalam';
  const { response, usedModel } = await generateWithFallback(ai, model, (m) =>
    ai.models.generateContent({
      model: m,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: input.mimeType,
              data: input.imageBase64,
            },
          },
          {
            text: `Transcribe all text in this scanned document image accurately in reading order. Preserve paragraphs, headings, lists, and tables. Languages expected: ${lang}. Return only the transcribed text.`,
          },
        ],
      },
    })
  );

  return { text: response.text || '', model: usedModel };
}

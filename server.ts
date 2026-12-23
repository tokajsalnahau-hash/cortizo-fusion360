import 'dotenv/config';
import http from 'node:http';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getServerGeminiClients, formatGeminiHttpError } from './src/server/geminiClients.ts';
import { attachLiveWebSocketBridge } from './src/server/liveWsBridge.ts';
import { CORTIZO_SEMANTIC_CORPUS, cosineSimilarity } from './src/server/semanticCorpus.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createAiAuditLog,
  createCadProject,
  createEngineeringNote,
  deleteCadProjectForUser,
  deleteEngineeringNoteForUser,
  getOrCreateUser,
  listAiAuditLogsByUid,
  listCadProjectsByUid,
  listEngineeringNotesByUid,
} from './src/db/repository.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface CopilotRecommendedParams {
  widthMm?: number;
  depthMm?: number;
  frontHeightMm?: number;
  ridgeHeightMm?: number;
  rafterCount?: number;
  frontSliderSashes?: number;
  footprintShape?: 'rectangle' | 'l-shape' | 'angled';
  snowZone?: 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI' | 'VII' | 'VIII';
  glassType?: 'triple-vsg' | 'double-vsg';
  finish?: 'ral-7016' | 'anodized' | 'ral-9016' | 'woodgrain';
}

interface CopilotRequestBody {
  query?: unknown;
  params?: Record<string, unknown>;
  engineeringContext?: Record<string, unknown>;
  history?: Array<{ sender?: string; text?: string }>;
}

const VALID_SHAPES = new Set(['rectangle', 'l-shape', 'angled']);
const VALID_SNOW_ZONES = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']);
const VALID_GLASS = new Set(['triple-vsg', 'double-vsg']);
const VALID_FINISHES = new Set(['ral-7016', 'anodized', 'ral-9016', 'woodgrain']);
const VALID_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_AUDIO_MIMES = new Set([
  'audio/mp3',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
]);

const ROLE_INSTRUCTIONS: Record<string, string> = {
  structural:
    'Jsi autorizovaný statik ČKAIT pro hliníkové zimní zahrady Cortizo a normy ČSN EN 1991-1-3, 1999-1-1 a NSZ 283/2021 Sb. Odpovídej stručně a věcně česky.',
  manufacturing:
    'Jsi vedoucí výroby a CAM/CNC programátor pro profily Cortizo (pily Pressta Eisele / Graule ZS, prořez 4 mm, tyče 6500 mm, EPDM -168 mm). Odpovídej česky.',
  sales:
    'Jsi zkušený B2B obchodně-technický poradce zimních zahrad Cortizo & IZOS. Vysvětluj přínosy pro zákazníka, úspory tepla a rozdíly variant česky.',
  fast:
    'Jsi rychlý technický asistent CAD/CAM studia Cortizo. Odpovídej velmi stručně v bodech a česky.',
};

const CORTIZO_COPILOT_SYSTEM_INSTRUCTION = `Jsi seniorní CAD/CAM konstruktér a statik zimních zahrad Cortizo pro Autodesk Fusion 360.
Odpovídej výhradně v češtině, věcně a technicky pro B2B konstruktéry.

Pravidla systému Cortizo a norem ČSN:
1. Profily jsou neměnné fyzické průřezy (frozen_section): obvod COR 70 / COR 70 Industrial / COR Vision Plus, posuv COR 4200, střecha COR Roof (Ix = 125.4 cm4), dveře Millennium Plus. Řada COR 70 HO je přísně zakázána.
2. Rozměry a statika: ČSN EN 1991-1-3 (sněhové oblasti ČR I–VIII), limit průhybu krokví L/200 dle ČSN EN 1999-1-1, minimální sklon střechy > 5°, při šířce > 5000 mm nutný střední statický sloupek.
3. Tepelná technika: PA66 GF25 tepelný most (35 mm pro trojsklo, Tsi > 12.6 °C proti kondenzaci).
4. Výroba a CAM: rohový odečet EPDM -168 mm (4x42 mm krimpovaný rohovník) + 1.5% rezerva, skladová tyč 6500 mm, pily Pressta Eisele / Graule ZS (prořez 4 mm).
5. Podpora půdorysů: 'rectangle' (obdélník), 'l-shape' (půdorys do L s úžlabní krokví), 'angled' (zkosený nárožní modul).

Vždy strukturovaně odpověz v 4 krocích ([1. ANALÝZA VSTUPŮ], [2. KONSTRUKČNÍ STRATEGIE], [3. OVĚŘENÍ CORTIZO & ČSN], [4. EXEKUČNÍ ŘEŠENÍ]). Pokud dává smysl upravit parametry modelu, vyplň recommendedParams a krátký popisek recommendedActionLabel.`;

function clampNum(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return Math.max(min, Math.min(max, Math.round(v)));
}

function sanitizeRecommendedParams(raw: unknown): CopilotRecommendedParams | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const out: CopilotRecommendedParams = {};

  const w = clampNum(obj.widthMm, 1800, 12000);
  if (w !== undefined) out.widthMm = w;
  const d = clampNum(obj.depthMm, 1200, 6500);
  if (d !== undefined) out.depthMm = d;
  const fh = clampNum(obj.frontHeightMm, 1800, 4000);
  if (fh !== undefined) out.frontHeightMm = fh;
  const rh = clampNum(obj.ridgeHeightMm, 2000, 4800);
  if (rh !== undefined) out.ridgeHeightMm = rh;
  const rc = clampNum(obj.rafterCount, 2, 18);
  if (rc !== undefined) out.rafterCount = rc;
  const ss = clampNum(obj.frontSliderSashes, 2, 6);
  if (ss !== undefined) out.frontSliderSashes = ss;

  if (typeof obj.footprintShape === 'string' && VALID_SHAPES.has(obj.footprintShape)) {
    out.footprintShape = obj.footprintShape as CopilotRecommendedParams['footprintShape'];
  }
  if (typeof obj.snowZone === 'string' && VALID_SNOW_ZONES.has(obj.snowZone)) {
    out.snowZone = obj.snowZone as CopilotRecommendedParams['snowZone'];
  }
  if (typeof obj.glassType === 'string' && VALID_GLASS.has(obj.glassType)) {
    out.glassType = obj.glassType as CopilotRecommendedParams['glassType'];
  }
  if (typeof obj.finish === 'string' && VALID_FINISHES.has(obj.finish)) {
    out.finish = obj.finish as CopilotRecommendedParams['finish'];
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

async function runWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isRetryable =
        msg.includes('429') ||
        msg.includes('resource_exhausted') ||
        msg.includes('rate limit') ||
        msg.includes('temporarily unavailable');
      if (!isRetryable || attempt >= maxRetries) {
        throw err;
      }
      const delayMs = 450 * 2 ** attempt + Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const corpusEmbeddingCache = new Map<string, number[]>();

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasGeminiKey = Boolean(process.env.GEMINI_API_KEY);
    const hasCloudSql = Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME);
    res.json({
      ok: true,
      service: 'cortizo-cad-server',
      hasGeminiKey,
      hasCloudSql,
      freeCapabilities: {
        chat: 'gemini-helium',
        fastChat: 'gemini-3.5-flash-lite',
        decisions: 'gemini-decision-2',
        searchGrounding: 'gemini-helium+google_search',
        mapsGrounding: 'gemini-helium+google_maps',
        documentAnalysis: 'gemini-helium',
        embeddings: 'gemini-embedding-2',
        liveVoice: 'gemini-4-live',
        liveTranslate: 'gemini-4-live-translate',
        liveTranscribe: 'gemini-3.5-transcribe-live',
        fileTranscribe: 'gemini-3.5-transcribe',
        editableSvgLayers: 'parametric-dompurify',
        cloudSql: hasCloudSql ? 'postgresql-drizzle' : 'unconfigured',
        firebase: 'auth+firestore',
      },
      paidOnlyModels: [
        'gemini-nano-banana-3',
        'deep-research-preview-04-2026',
        'gemini-omni-1.2-flash',
        'gemini-4-carbon',
        'gemini-4-neon',
      ],
    });
  });

  // 1. Existing structured Engineering Copilot (upgraded to free-tier gemini-helium)
  app.post('/api/gemini/copilot', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({
        error: 'GEMINI_API_KEY není nakonfigurován na serveru (Settings > Secrets).',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = (req.body ?? {}) as CopilotRequestBody;
    const userQuery = typeof body.query === 'string' ? body.query.trim().slice(0, 2000) : '';
    if (!userQuery) {
      res.status(400).json({ error: 'Prázdný dotaz pro Engineering Copilota.', code: 'BAD_REQUEST' });
      return;
    }

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .map((h) => `${h.sender === 'user' ? 'Konstruktér' : 'Copilot'}: ${String(h.text ?? '').slice(0, 400)}`)
          .join('\n')
      : '';

    const promptInput = [
      'AKTUÁLNÍ PARAMETRY SESTAVY (JSON):',
      JSON.stringify(body.params ?? {}),
      'AKTUÁLNÍ VÝPOČTY FEM, TEPELNÝCH MOSTŮ A CAM GATE (JSON):',
      JSON.stringify(body.engineeringContext ?? {}),
      historyLines ? `PŘEDCHOZÍ KONTEXT KONVERZACE:\n${historyLines}` : '',
      `DOTAZ KONSTRUKTÉRA:\n${userQuery}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: CORTIZO_COPILOT_SYSTEM_INSTRUCTION,
          input: promptInput,
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                analysisCs: { type: 'string' },
                recommendedActionLabel: { type: 'string' },
                recommendedParams: {
                  type: 'object',
                  properties: {
                    widthMm: { type: 'number' },
                    depthMm: { type: 'number' },
                    frontHeightMm: { type: 'number' },
                    ridgeHeightMm: { type: 'number' },
                    rafterCount: { type: 'integer' },
                    frontSliderSashes: { type: 'integer' },
                    footprintShape: { type: 'string', enum: ['rectangle', 'l-shape', 'angled'] },
                    snowZone: { type: 'string', enum: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] },
                    glassType: { type: 'string', enum: ['triple-vsg', 'double-vsg'] },
                  },
                },
              },
              required: ['analysisCs'],
            },
          },
        }),
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini API vrátilo prázdnou odpověď.', code: 'EMPTY_MODEL_OUTPUT' });
        return;
      }

      let parsed: { analysisCs?: unknown; recommendedActionLabel?: unknown; recommendedParams?: unknown };
      try {
        parsed = JSON.parse(rawText) as typeof parsed;
      } catch {
        parsed = { analysisCs: rawText };
      }

      const analysisCs =
        typeof parsed.analysisCs === 'string' && parsed.analysisCs.trim() ? parsed.analysisCs.trim() : rawText;
      const recommendedParams = sanitizeRecommendedParams(parsed.recommendedParams);
      const recommendedActionLabel =
        recommendedParams && typeof parsed.recommendedActionLabel === 'string' && parsed.recommendedActionLabel.trim()
          ? parsed.recommendedActionLabel.trim().slice(0, 80)
          : recommendedParams
            ? 'Aplikovat doporučené parametry do 3D'
            : undefined;

      res.json({
        analysisCs,
        recommendedActionLabel,
        recommendedParams,
        model: 'gemini-helium',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 2. Existing Vision proposal from facade photo (free-tier gemini-helium)
  app.post('/api/gemini/vision-proposal', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({
        error: 'GEMINI_API_KEY není nakonfigurován na serveru (Settings > Secrets).',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      imageBase64?: unknown;
      mimeType?: unknown;
      notes?: unknown;
      currentParams?: Record<string, unknown>;
    };

    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    if (!VALID_IMAGE_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Použijte JPEG, PNG nebo WebP.', code: 'INVALID_MIME_TYPE' });
      return;
    }

    let cleanBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const commaIdx = cleanBase64.indexOf('base64,');
    if (commaIdx !== -1) cleanBase64 = cleanBase64.slice(commaIdx + 7);
    if (!cleanBase64 || cleanBase64.length > 8_000_000) {
      res.status(400).json({ error: 'Chybějící nebo příliš velký obrázek (max 6 MB).', code: 'INVALID_IMAGE_DATA' });
      return;
    }

    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 800) : '';
    try {
      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: `${CORTIZO_COPILOT_SYSTEM_INSTRUCTION}\nPokud analyzuješ fotografii domu, zhodnoť fasádu a navrhni optimální parametry zimní zahrady v češtině.`,
          input: [
            { type: 'image', mime_type: mimeType, data: cleanBase64 },
            {
              type: 'text',
              text: [
                'Analyzuj přiloženou fotografii fasády a navrhni zimní zahradu Cortizo.',
                notes ? `Poznámka: ${notes}` : '',
                `Aktuální parametry CAD: ${JSON.stringify(body.currentParams ?? {})}`,
              ]
                .filter(Boolean)
                .join('\n\n'),
            },
          ],
          store: false,
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                detectedFacadeStyleCs: { type: 'string' },
                analysisCs: { type: 'string' },
                recommendedActionLabel: { type: 'string' },
                recommendedParams: {
                  type: 'object',
                  properties: {
                    widthMm: { type: 'number' },
                    depthMm: { type: 'number' },
                    frontHeightMm: { type: 'number' },
                    ridgeHeightMm: { type: 'number' },
                    rafterCount: { type: 'integer' },
                    frontSliderSashes: { type: 'integer' },
                    footprintShape: { type: 'string', enum: ['rectangle', 'l-shape', 'angled'] },
                    finish: { type: 'string', enum: ['ral-7016', 'anodized', 'ral-9016', 'woodgrain'] },
                    glassType: { type: 'string', enum: ['triple-vsg', 'double-vsg'] },
                  },
                },
              },
              required: ['analysisCs', 'recommendedParams'],
            },
          },
        }),
      );

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini API vrátilo prázdnou odpověď.', code: 'EMPTY_MODEL_OUTPUT' });
        return;
      }

      let parsed: {
        detectedFacadeStyleCs?: unknown;
        analysisCs?: unknown;
        recommendedActionLabel?: unknown;
        recommendedParams?: unknown;
      };
      try {
        parsed = JSON.parse(rawText) as typeof parsed;
      } catch {
        parsed = { analysisCs: rawText };
      }

      res.json({
        detectedFacadeStyleCs:
          typeof parsed.detectedFacadeStyleCs === 'string'
            ? parsed.detectedFacadeStyleCs.trim().slice(0, 240)
            : undefined,
        analysisCs:
          typeof parsed.analysisCs === 'string' && parsed.analysisCs.trim() ? parsed.analysisCs.trim() : rawText,
        recommendedActionLabel:
          typeof parsed.recommendedActionLabel === 'string' && parsed.recommendedActionLabel.trim()
            ? parsed.recommendedActionLabel.trim().slice(0, 80)
            : 'Aplikovat AI návrh z fotky do 3D',
        recommendedParams: sanitizeRecommendedParams(parsed.recommendedParams),
        model: 'gemini-helium',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 3. Multi-turn Role-based Chatbot (gemini-helium / gemini-3.5-flash-lite — FREE TIER)
  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as {
      message?: unknown;
      role?: unknown;
      speed?: unknown;
      history?: Array<{ role?: string; text?: string }>;
      params?: Record<string, unknown>;
    };
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 3000) : '';
    if (!message) {
      res.status(400).json({ error: 'Zadejte zprávu.', code: 'BAD_REQUEST' });
      return;
    }

    const roleKey = typeof body.role === 'string' && body.role in ROLE_INSTRUCTIONS ? body.role : 'structural';
    const isFast = body.speed === 'fast' || roleKey === 'fast';
    const model = isFast ? 'gemini-3.5-flash-lite' : 'gemini-helium';
    const sysInstruction = ROLE_INSTRUCTIONS[roleKey] ?? ROLE_INSTRUCTIONS.structural;

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map((m) => `${m.role === 'user' ? 'Uživatel' : 'Asistent'}: ${String(m.text ?? '').slice(0, 700)}`)
          .join('\n')
      : '';

    const fullPrompt = [
      body.params ? `Aktuální 3D parametry sestavy Cortizo: ${JSON.stringify(body.params)}` : '',
      historyText ? `Historie konverzace:\n${historyText}` : '',
      `Dotaz uživatele:\n${message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model,
          system_instruction: sysInstruction,
          input: fullPrompt,
          store: false,
          generation_config: { thinking_level: 'minimal' },
        }),
      );
      res.json({
        reply: interaction.output_text?.trim() ?? '',
        model,
        role: roleKey,
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 4. Calibrated Decisions API (gemini-decision-2 on v1beta, zero output tokens)
  app.post('/api/gemini/decide', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as { params?: Record<string, unknown>; note?: unknown };
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1200) : '';
    const payloadText = JSON.stringify({
      winterGardenParams: body.params ?? {},
      engineerNote: note,
    });

    try {
      const result = await clients.decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: [
          {
            type: 'text',
            text: `Evaluate this Czech Cortizo & IZOS winter garden CAD configuration and note:\n${payloadText}`,
          },
        ],
        questions: {
          ready_for_cam: {
            type: 'noul',
            instructions:
              'Does this winter garden configuration look structurally complete and ready for CAD/CAM production review without obvious dimension or glass issues?',
            criteria: {
              true_description: 'Dimensions, rafter count, glass type, and slope appear reasonable and complete.',
              false_description: 'Missing data, unusually wide span without extra rafters, or risky slope/glass mismatch.',
            },
          },
          needs_building_permit: {
            type: 'noul',
            instructions:
              'Under Czech Building Act 283/2021 Sb. (drobná stavba <= 40 m2, height <= 5 m, boundary >= 2 m), could this structure likely require formal permit review instead of exempt minor structure status?',
            criteria: {
              true_description: 'Floor area likely exceeds 40 m2, height exceeds 5 m, or boundary distance is under 2 m.',
              false_description: 'Area, height, and boundary distance fit comfortably inside minor structure thresholds.',
            },
          },
          recommended_workflow: {
            type: 'choice',
            instructions: 'Which engineering team should review this winter garden next?',
            criteria: {
              structural_static: 'Span, snow zone, or rafter count needs static deflection check.',
              cam_production: 'Geometry looks clean and ready for CNC/saw cutting list.',
              thermal_glazing: 'Heated space or glazing selection needs U-value/condensation check.',
              sales_quote: 'Ready to finalize commercial offer and present to investor.',
            },
          },
          risk_level: {
            type: 'score',
            instructions: 'Rate overall engineering and installation risk for this configuration.',
            criteria: [
              'Low risk: standard residential winter garden.',
              'Moderate risk: watch snow load, span, or glazing weight.',
              'High risk: heavy span, tight boundary, or extreme zone requiring senior engineer sign-off.',
              'Critical risk: unsafe or incomplete parameters.',
            ],
          },
        },
      });

      if (!result.answers) {
        res.status(400).json({
          error: 'Decisions API nevrátilo žádné odpovědi.',
          promptFeedback: result.prompt_feedback,
          code: 'NO_DECISION_ANSWERS',
        });
        return;
      }

      res.json({
        model: 'gemini-decision-2',
        answers: result.answers,
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 5. Google Search Grounding (gemini-helium + google_search)
  app.post('/api/gemini/search', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as { query?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 800) : '';
    if (!query) {
      res.status(400).json({ error: 'Zadejte vyhledávací dotaz.', code: 'BAD_REQUEST' });
      return;
    }

    try {
      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: 'Odpovídej v češtině věcně a uveď aktuální fakta z webu pro stavebnictví, Cortizo, IZOS a normy ČSN.',
          input: query,
          tools: [{ type: 'google_search' }],
          store: false,
        }),
      );

      const sources: Array<{ url: string; title?: string }> = [];
      const seen = new Set<string>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
                  seen.add(ann.url);
                  sources.push({ url: ann.url, title: ann.title });
                }
              }
            }
          }
        }
      }

      res.json({
        answer: interaction.output_text?.trim() ?? '',
        sources,
        model: 'gemini-helium',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 6. Google Maps Grounding (gemini-helium + google_maps — NO response_format JSON!)
  app.post('/api/gemini/maps', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as { query?: unknown; latitude?: unknown; longitude?: unknown };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 600) : '';
    if (!query) {
      res.status(400).json({ error: 'Zadejte lokalitu nebo dotaz pro Mapy.', code: 'BAD_REQUEST' });
      return;
    }

    const lat = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : 50.0755;
    const lng = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : 14.4378;

    try {
      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: 'Odpovídej v češtině přehledně v Markdownu s konkrétními místy z Google Maps.',
          input: query,
          tools: [
            {
              type: 'google_maps',
              latitude: lat,
              longitude: lng,
            },
          ],
          store: false,
        }),
      );

      const placesByUrl = new Map<string, { name?: string; url: string; reviewSnippets?: unknown[] }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'google_maps_result') {
          for (const entry of step.result ?? []) {
            for (const place of entry.places ?? []) {
              if (place.url) {
                placesByUrl.set(place.url, {
                  name: place.name,
                  url: place.url,
                  reviewSnippets: place.review_snippets,
                });
              }
            }
          }
        } else if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'place_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.name,
                    url: ann.url,
                    reviewSnippets: ann.review_snippets,
                  });
                } else if (ann.type === 'url_citation' && ann.url && !placesByUrl.has(ann.url)) {
                  placesByUrl.set(ann.url, {
                    name: ann.title,
                    url: ann.url,
                  });
                }
              }
            }
          }
        }
      }

      res.json({
        answer: interaction.output_text?.trim() ?? '',
        places: Array.from(placesByUrl.values()),
        coordinates: { latitude: lat, longitude: lng },
        model: 'gemini-helium',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 7. Document & File Analysis (PDF, DOCX, XLSX, PPTX, TXT/CSV via gemini-helium)
  app.post('/api/gemini/analyze-doc', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as {
      fileName?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
      question?: unknown;
    };

    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 140) : 'dokument';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const question =
      typeof body.question === 'string' && body.question.trim()
        ? body.question.trim().slice(0, 1200)
        : 'Shrň klíčové body, rozměry, materiály, normy a termíny z tohoto dokumentu.';

    let cleanBase64 = typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
    const commaIdx = cleanBase64.indexOf('base64,');
    if (commaIdx !== -1) cleanBase64 = cleanBase64.slice(commaIdx + 7);
    if (!cleanBase64 || cleanBase64.length > 20_000_000) {
      res.status(400).json({ error: 'Neplatná nebo příliš velká příloha (max ~14 MB).', code: 'INVALID_FILE' });
      return;
    }

    const isText = mimeType.startsWith('text/') || mimeType === 'application/json' || fileName.endsWith('.csv') || fileName.endsWith('.txt');
    const resolvedMime =
      mimeType ||
      (fileName.endsWith('.pdf')
        ? 'application/pdf'
        : fileName.endsWith('.docx')
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : fileName.endsWith('.xlsx')
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : fileName.endsWith('.pptx')
              ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
              : 'application/pdf');

    try {
      const contentInput = isText
        ? [
            {
              type: 'text' as const,
              text: `Soubor: ${fileName}\nObsah:\n${Buffer.from(cleanBase64, 'base64').toString('utf-8').slice(0, 80000)}\n\nÚkol: ${question}`,
            },
          ]
        : [
            {
              type: 'document' as const,
              mime_type: resolvedMime,
              data: cleanBase64,
            },
            {
              type: 'text' as const,
              text: `Soubor: ${fileName}\nÚkol (odpověz česky, strukturovaně v bodech): ${question}`,
            },
          ];

      const interaction = await runWithBackoff(() =>
        clients.ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: 'Jsi technický analytik stavební dokumentace pro zimní zahrady Cortizo & IZOS. Odpovídej přesně podle přiloženého souboru v češtině.',
          input: contentInput,
          store: false,
        }),
      );

      res.json({
        fileName,
        analysis: interaction.output_text?.trim() ?? '',
        model: 'gemini-helium',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 8. Semantic Search & Match (gemini-embedding-2 + cosine similarity)
  app.post('/api/gemini/embed-search', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as { query?: unknown; extraDocs?: Array<{ id?: string; title?: string; summary?: string }> };
    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 600) : '';
    if (!query) {
      res.status(400).json({ error: 'Zadejte vyhledávací dotaz.', code: 'BAD_REQUEST' });
      return;
    }

    const customDocs = Array.isArray(body.extraDocs)
      ? body.extraDocs
          .slice(0, 15)
          .filter((d) => d && typeof d.title === 'string' && typeof d.summary === 'string')
          .map((d, idx) => ({
            id: d.id || `note-${idx}`,
            category: 'system' as const,
            title: String(d.title).slice(0, 120),
            summary: String(d.summary).slice(0, 500),
          }))
      : [];

    const allDocs = [...CORTIZO_SEMANTIC_CORPUS, ...customDocs];

    try {
      const missingDocs = CORTIZO_SEMANTIC_CORPUS.filter((d) => !corpusEmbeddingCache.has(d.id));
      if (missingDocs.length > 0) {
        const embRes = await clients.ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: missingDocs.map((d) => `${d.title}. ${d.summary}`),
        });
        const vectors = embRes.embeddings ?? [];
        missingDocs.forEach((d, idx) => {
          const vals = vectors[idx]?.values;
          if (vals && vals.length > 0) corpusEmbeddingCache.set(d.id, vals);
        });
      }

      const dynamicContents = [query, ...customDocs.map((d) => `${d.title}. ${d.summary}`)];
      const qRes = await clients.ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: dynamicContents,
      });
      const qVec = qRes.embeddings?.[0]?.values ?? [];
      if (qVec.length === 0) {
        res.status(502).json({ error: 'Embedding API nevrátilo vektor.', code: 'EMPTY_EMBEDDING' });
        return;
      }

      const scored = allDocs
        .map((doc) => {
          const customIdx = customDocs.findIndex((c) => c.id === doc.id);
          const vec =
            customIdx >= 0
              ? qRes.embeddings?.[customIdx + 1]?.values ?? []
              : corpusEmbeddingCache.get(doc.id) ?? [];
          return {
            ...doc,
            score: Math.round(cosineSimilarity(qVec, vec) * 1000) / 1000,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);

      res.json({
        model: 'gemini-embedding-2',
        matches: scored,
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 9. Uploaded Audio File Transcription (gemini-3.5-transcribe on v1beta audioAi)
  app.post('/api/gemini/transcribe', async (req: Request, res: Response) => {
    const clients = getServerGeminiClients();
    if (!clients) {
      res.status(503).json({ error: 'GEMINI_API_KEY není nastaven na serveru.', code: 'MISSING_API_KEY' });
      return;
    }

    const body = (req.body ?? {}) as { base64Audio?: unknown; mimeType?: unknown; fileName?: unknown };
    let mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'audio/mp3';
    if (mimeType === 'audio/x-wav') mimeType = 'audio/wav';
    if (mimeType === 'audio/m4a') mimeType = 'audio/mp4';
    if (!VALID_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({ error: 'Nepodporovaný audio formát (použijte MP3, WAV, WebM, OGG nebo M4A).', code: 'INVALID_AUDIO_MIME' });
      return;
    }

    let cleanBase64 = typeof body.base64Audio === 'string' ? body.base64Audio.trim() : '';
    const commaIdx = cleanBase64.indexOf('base64,');
    if (commaIdx !== -1) cleanBase64 = cleanBase64.slice(commaIdx + 7);
    if (!cleanBase64 || cleanBase64.length > 20_000_000) {
      res.status(400).json({ error: 'Neplatný nebo příliš velký audio soubor.', code: 'INVALID_AUDIO' });
      return;
    }

    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          { type: 'audio', data: cleanBase64, mime_type: mimeType },
          { type: 'text', text: 'Přepiš přesně tuto zvukovou nahrávku.' },
        ],
        store: false,
      });

      res.json({
        transcript: interaction.output_text?.trim() ?? '',
        fileName: typeof body.fileName === 'string' ? body.fileName : 'nahravka',
        model: 'gemini-3.5-transcribe',
      });
    } catch (err) {
      const e = formatGeminiHttpError(err);
      res.status(e.status).json({ error: e.message, code: e.code });
    }
  });

  // 10. Authenticated Cloud SQL PostgreSQL Routes (protected by Firebase Admin verifyIdToken)
  app.get('/api/sql/projects', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const projects = await listCadProjectsByUid(uid);
      res.json({ projects });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.post('/api/sql/projects', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const body = (req.body ?? {}) as { name?: unknown; clientName?: unknown; params?: unknown };
      const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Projekt Cortizo';
      const clientName = typeof body.clientName === 'string' ? body.clientName.trim() : '';
      const paramsJson = JSON.stringify(body.params ?? {});
      const created = await createCadProject(user.id, { name, clientName, paramsJson });
      res.status(201).json({ project: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.delete('/api/sql/projects/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const projectId = Number(req.params.id);
      if (!Number.isInteger(projectId) || projectId <= 0) {
        res.status(400).json({ error: 'Invalid project id' });
        return;
      }
      const ok = await deleteCadProjectForUser(user.id, projectId);
      res.json({ deleted: ok });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.get('/api/sql/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const notes = await listEngineeringNotesByUid(uid);
      res.json({ notes });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.post('/api/sql/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const body = (req.body ?? {}) as { title?: unknown; content?: unknown; category?: unknown; sourceTranscript?: unknown };
      const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim() : 'Technická poznámka';
      const content = typeof body.content === 'string' ? body.content.trim() : '';
      if (!content) {
        res.status(400).json({ error: 'Obsah poznámky nesmí být prázdný.' });
        return;
      }
      const created = await createEngineeringNote(user.id, {
        title,
        content,
        category: typeof body.category === 'string' ? body.category : 'general',
        sourceTranscript: typeof body.sourceTranscript === 'string' ? body.sourceTranscript : '',
      });
      res.status(201).json({ note: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.delete('/api/sql/notes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const noteId = Number(req.params.id);
      if (!Number.isInteger(noteId) || noteId <= 0) {
        res.status(400).json({ error: 'Invalid note id' });
        return;
      }
      const ok = await deleteEngineeringNoteForUser(user.id, noteId);
      res.json({ deleted: ok });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.get('/api/sql/audits', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const audits = await listAiAuditLogsByUid(uid);
      res.json({ audits });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  app.post('/api/sql/audits', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', String(req.user!.name ?? ''));
      const body = (req.body ?? {}) as {
        kind?: unknown;
        model?: unknown;
        promptSummary?: unknown;
        resultSummary?: unknown;
        metadata?: unknown;
      };
      const created = await createAiAuditLog(user.id, {
        kind: typeof body.kind === 'string' ? body.kind : 'chat',
        model: typeof body.model === 'string' ? body.model : 'gemini-helium',
        promptSummary: typeof body.promptSummary === 'string' ? body.promptSummary : '',
        resultSummary: typeof body.resultSummary === 'string' ? body.resultSummary : '',
        metadataJson: JSON.stringify(body.metadata ?? {}),
      });
      res.status(201).json({ audit: created });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Database error' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build dist/index.html not found.');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachLiveWebSocketBridge(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Cortizo CAD Express + Vite + Live WS server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

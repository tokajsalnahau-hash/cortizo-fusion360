import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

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

async function runWithBackoff<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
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

const CORTIZO_COPILOT_SYSTEM_INSTRUCTION = `Jsi seniorní CAD/CAM konstruktér a statik zimních zahrad Cortizo pro Autodesk Fusion 360.
Odpovídej výhradně v češtině, věcně a technicky pro B2B konstruktéry.

Pravidla systému Cortizo a norem ČSN:
1. Profily jsou neměnné fyzické průřezy (frozen_section): obvod COR 70 / COR 70 Industrial / COR Vision Plus, posuv COR 4200, střecha COR Roof (Ix = 125.4 cm4), dveře Millennium Plus. Řada COR 70 HO je přísně zakázána.
2. Rozměry a statika: ČSN EN 1991-1-3 (sněhové oblasti ČR I–VIII), limit průhybu krokví L/200 dle ČSN EN 1999-1-1, minimální sklon střechy > 5°, při šířce > 5000 mm nutný střední statický sloupek.
3. Tepelná technika: PA66 GF25 tepelný most (35 mm pro trojsklo, Tsi > 12.6 °C proti kondenzaci).
4. Výroba a CAM: rohový odečet EPDM -168 mm (4x42 mm krimpovaný rohovník) + 1.5% rezerva, skladová tyč 6500 mm, pily Pressta Eisele / Graule ZS (prořez 4 mm).
5. Podpora půdorysů: 'rectangle' (obdélník), 'l-shape' (půdorys do L s úžlabní krokví), 'angled' (zkosený nárožní modul).

Vždy strukturovaně odpověz v 4 krocích ([1. ANALÝZA VSTUPŮ], [2. KONSTRUKČNÍ STRATEGIE], [3. OVĚŘENÍ CORTIZO & ČSN], [4. EXEKUČNÍ ŘEŠENÍ]). Pokud dává smysl upravit parametry modelu, vyplň recommendedParams a krátký popisek recommendedActionLabel.`;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'cortizo-cad-server',
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/gemini/copilot', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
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
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await runWithBackoff(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction: CORTIZO_COPILOT_SYSTEM_INSTRUCTION,
          input: promptInput,
          store: false,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                analysisCs: {
                  type: 'string',
                  description: 'Technická analýza v češtině ve 4 fázích.',
                },
                recommendedActionLabel: {
                  type: 'string',
                  description: 'Krátký český popisek tlačítka pro aplikaci parametrů.',
                },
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
        res.status(502).json({
          error: 'Gemini API vrátilo prázdnou odpověď bez výstupního textu.',
          code: 'EMPTY_MODEL_OUTPUT',
        });
        return;
      }

      let parsed: {
        analysisCs?: unknown;
        recommendedActionLabel?: unknown;
        recommendedParams?: unknown;
      };
      try {
        parsed = JSON.parse(rawText) as {
          analysisCs?: unknown;
          recommendedActionLabel?: unknown;
          recommendedParams?: unknown;
        };
      } catch {
        parsed = { analysisCs: rawText };
      }

      const analysisCs =
        typeof parsed.analysisCs === 'string' && parsed.analysisCs.trim().length > 0
          ? parsed.analysisCs.trim()
          : rawText;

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
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      let status = 502;
      let code = 'GEMINI_UPSTREAM_ERROR';
      if (lower.includes('permission_denied') || lower.includes('403')) {
        status = 403;
        code = 'PERMISSION_DENIED';
      } else if (lower.includes('api_key_invalid') || lower.includes('400')) {
        status = 400;
        code = 'API_KEY_INVALID';
      } else if (lower.includes('resource_exhausted') || lower.includes('429')) {
        status = 429;
        code = 'RESOURCE_EXHAUSTED';
      }
      res.status(status).json({ error: msg, code });
    }
  });

  app.post('/api/gemini/vision-proposal', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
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
      res.status(400).json({
        error: 'Nepodporovaný formát obrázku. Použijte JPEG, PNG nebo WebP.',
        code: 'INVALID_MIME_TYPE',
      });
      return;
    }

    let cleanBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const commaIdx = cleanBase64.indexOf('base64,');
    if (commaIdx !== -1) {
      cleanBase64 = cleanBase64.slice(commaIdx + 7);
    }
    if (!cleanBase64 || cleanBase64.length > 8_000_000) {
      res.status(400).json({
        error: 'Chybějící nebo příliš velký obrázek fasády domu (max 6 MB).',
        code: 'INVALID_IMAGE_DATA',
      });
      return;
    }

    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 800) : '';
    const visionPrompt = [
      'Analyzuj přiloženou fotografii fasády rodinného domu / terasy.',
      'Navrhni realistickou parametrickou zimní zahradu Cortizo (COR 70 / COR 4200 / COR Roof), která architektonicky sedí k fasádě, barvě oken/omítky a rozměrům terasy.',
      notes ? `Poznámka zákazníka / zaměření: ${notes}` : '',
      `Aktuální výchozí parametry v CAD: ${JSON.stringify(body.currentParams ?? {})}`,
      'Odhadni doporučenou šířku widthMm, hloubku depthMm, přední výšku frontHeightMm, hřeben ridgeHeightMm, počet krokví rafterCount (min. pro L/200), počet posuvných křídel frontSliderSashes, vhodný tvar půdorysu footprintShape a ladící povrch finish (ral-7016, anodized, ral-9016 nebo woodgrain).',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await runWithBackoff(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          system_instruction: `${CORTIZO_COPILOT_SYSTEM_INSTRUCTION}\nPokud analyzuješ fotografii domu, zhodnoť typ fasády, barvu okenních rámů, prostor nad terasou pro napojení pozednice a navrhni optimální parametry zimní zahrady v češtině.`,
          input: [
            {
              type: 'image',
              mime_type: mimeType,
              data: cleanBase64,
            },
            {
              type: 'text',
              text: visionPrompt,
            },
          ],
          store: false,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                detectedFacadeStyleCs: {
                  type: 'string',
                  description: 'Stručný popis zjištěné fasády a terasy z fotky v češtině.',
                },
                analysisCs: {
                  type: 'string',
                  description: 'Kompletní technický a architektonický návrh zimní zahrady ve 4 krocích.',
                },
                recommendedActionLabel: {
                  type: 'string',
                  description: 'Popisek tlačítka pro přenesení návrhu do 3D modelu.',
                },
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
        res.status(502).json({
          error: 'Gemini API vrátilo prázdnou odpověď pro návrh z fotografie.',
          code: 'EMPTY_MODEL_OUTPUT',
        });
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

      const recommendedParams = sanitizeRecommendedParams(parsed.recommendedParams);
      res.json({
        detectedFacadeStyleCs:
          typeof parsed.detectedFacadeStyleCs === 'string'
            ? parsed.detectedFacadeStyleCs.trim().slice(0, 240)
            : undefined,
        analysisCs:
          typeof parsed.analysisCs === 'string' && parsed.analysisCs.trim()
            ? parsed.analysisCs.trim()
            : rawText,
        recommendedActionLabel:
          typeof parsed.recommendedActionLabel === 'string' && parsed.recommendedActionLabel.trim()
            ? parsed.recommendedActionLabel.trim().slice(0, 80)
            : 'Aplikovat AI návrh z fotky do 3D',
        recommendedParams,
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      let status = 502;
      let code = 'GEMINI_UPSTREAM_ERROR';
      if (lower.includes('permission_denied') || lower.includes('403')) {
        status = 403;
        code = 'PERMISSION_DENIED';
      } else if (lower.includes('api_key_invalid') || lower.includes('400')) {
        status = 400;
        code = 'API_KEY_INVALID';
      } else if (lower.includes('resource_exhausted') || lower.includes('429')) {
        status = 429;
        code = 'RESOURCE_EXHAUSTED';
      }
      res.status(status).json({ error: msg, code });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cortizo CAD Express + Vite server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

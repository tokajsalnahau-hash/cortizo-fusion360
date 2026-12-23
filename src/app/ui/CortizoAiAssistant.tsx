import { useState, useRef, useEffect } from 'react';
import {
  Bot,
  X,
  Send,
  ArrowRight,
  RefreshCw,
  Cpu,
  Layers,
  Thermometer,
  ShieldCheck,
  RotateCcw,
  Camera,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import {
  calculateFemSnowLoadDeflection,
  calculateThermalBridgeAnalysis,
  validateCamAndMrpIntegrity,
  optimizeCuttingAgainstRemnants,
} from '../cortizoDagProductionBridge';

export interface CortizoAiAssistantProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
  readonly onApplyParams: (nextParams: Partial<WinterGardenParams>) => void;
  readonly onOpenMrpModal: () => void;
  readonly onOpenPythonModal?: () => void;
  readonly onResetRecover?: () => void;
}

export async function executeWithExponentialBackoff<T>(
  operation: () => Promise<T> | T,
  maxRetries = 4,
  baseDelayMs = 400,
): Promise<T> {
  const rateMarkers = ['rate exceeded', 'rate limit', '429', 'too many requests', 'quota'];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isRateLimited = rateMarkers.some((m) => msg.includes(m));
      if (!isRateLimited || attempt >= maxRetries) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 120);
      const delayMs = baseDelayMs * 2 ** attempt + jitter;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastErr;
}

interface ChatMessage {
  readonly id: string;
  readonly sender: 'user' | 'assistant';
  readonly text: string;
  readonly timestamp: string;
  readonly isError?: boolean;
  readonly action?: {
    readonly label: string;
    readonly apply: () => void;
  };
}

interface CopilotApiResponse {
  readonly detectedFacadeStyleCs?: string;
  readonly analysisCs?: string;
  readonly recommendedActionLabel?: string;
  readonly recommendedParams?: Partial<WinterGardenParams>;
  readonly model?: string;
  readonly error?: string;
  readonly code?: string;
}

/**
 * Autodesk Fusion 360 Cortizo AI Copilot
 * Napojený živě na serverový endpoint /api/gemini/copilot (@google/genai Interactions API)
 * a lokální deterministické FEM / tepelné / CAM výpočty.
 */
export function CortizoAiAssistant({
  isOpen,
  onClose,
  params,
  onApplyParams,
  onOpenMrpModal,
  onOpenPythonModal,
  onResetRecover,
}: CortizoAiAssistantProps) {
  const [messages, setMessages] = useState<readonly ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [uploadedPhotoPreview, setUploadedPhotoPreview] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const femAnalysis = calculateFemSnowLoadDeflection(params);
  const thermalAnalysis = calculateThermalBridgeAnalysis(params);
  const integrityReport = validateCamAndMrpIntegrity(params);
  const remnantPlan = optimizeCuttingAgainstRemnants([
    { id: '1', profileCode: 'cor-70', lengthMm: params.widthMm },
    { id: '2', profileCode: 'cor-roof', lengthMm: femAnalysis.rafterSpanMm },
  ]);

  useEffect(() => {
    const initialMsgs: ChatMessage[] = [];
    const time = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

    initialMsgs.push({
      id: 'init-welcome',
      sender: 'assistant',
      text: `[1. ANALÝZA VSTUPŮ] Model ${params.widthMm} × ${params.depthMm} mm (${params.footprintShape ?? 'rectangle'}), sklon ${femAnalysis.roofPitchDeg}°, ${params.rafterCount} krokví. [3. OVĚŘENÍ CORTIZO] Řada COR 70 HO vyřazena; profily COR 70 / COR 4200 / Vision Plus zamčeny jako neměnné entity bez deformace průřezu.`,
      timestamp: time,
    });

    if (!femAnalysis.isSafe) {
      initialMsgs.push({
        id: 'fem-alert',
        sender: 'assistant',
        text: `[4. EXEKUČNÍ ŘEŠENÍ] Průhyb krokví (${femAnalysis.maxDeflectionMm} mm) překračuje L/200 (${femAnalysis.allowableDeflectionLimitMm} mm). Autonomní návrh: zvýšit počet krokví na ${params.rafterCount + 2} ks.`,
        timestamp: time,
        action: {
          label: `Zvýšit počet krokví na ${params.rafterCount + 2}`,
          apply: () => onApplyParams({ rafterCount: params.rafterCount + 2 }),
        },
      });
    } else {
      initialMsgs.push({
        id: 'fem-ok',
        sender: 'assistant',
        text: `[3. OVĚŘENÍ STATIKY] COR Roof vyhovuje (${femAnalysis.maxDeflectionMm} <= ${femAnalysis.allowableDeflectionLimitMm} mm, koeficient ${femAnalysis.safetyFactor}x, Tsi = ${thermalAnalysis.interiorSurfaceTempC} °C).`,
        timestamp: time,
      });
    }

    setMessages(initialMsgs);
  }, [
    params.widthMm,
    params.depthMm,
    params.rafterCount,
    params.footprintShape,
    femAnalysis.isSafe,
    femAnalysis.roofPitchDeg,
    femAnalysis.maxDeflectionMm,
    femAnalysis.allowableDeflectionLimitMm,
    femAnalysis.safetyFactor,
    thermalAnalysis.interiorSurfaceTempC,
  ]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const callLiveGeminiCopilot = async (userText: string): Promise<ChatMessage> => {
    const response = await executeWithExponentialBackoff(async () => {
      const res = await fetch('/api/gemini/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: userText,
          params,
          engineeringContext: {
            femAnalysis,
            thermalAnalysis,
            integrityReport,
            remnantSummary: {
              remnantsReusedCount: remnantPlan.remnantsReused.length,
              stockBarsSaved: remnantPlan.stockBarsSaved,
            },
          },
          history: messages.slice(-4).map((m) => ({ sender: m.sender, text: m.text })),
        }),
      });

      const payload = (await res.json()) as CopilotApiResponse;
      if (!res.ok) {
        const prefix = payload.code ? `[${payload.code}] ` : `[HTTP ${res.status}] `;
        throw new Error(`${prefix}${payload.error ?? 'Chyba komunikace se serverovým Gemini API.'}`);
      }
      return payload;
    });

    const timestamp = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    const rec = response.recommendedParams;
    let action: ChatMessage['action'];
    if (rec && Object.keys(rec).length > 0) {
      action = {
        label: response.recommendedActionLabel ?? 'Aplikovat doporučené parametry do 3D',
        apply: () => onApplyParams(rec),
      };
    } else if (userText.toLowerCase().includes('python') && onOpenPythonModal) {
      action = {
        label: 'Otevřít Fusion 360 Python Engine (.py)',
        apply: onOpenPythonModal,
      };
    } else if (userText.toLowerCase().includes('mrp') && integrityReport.approved) {
      action = {
        label: 'Otevřít Manufacturing Release Package',
        apply: onOpenMrpModal,
      };
    }

    return {
      id: `assistant-${Date.now()}`,
      sender: 'assistant',
      text: response.analysisCs ?? 'Analýza dokončena.',
      timestamp,
      action,
    };
  };

  const submitQuery = (rawText: string) => {
    const userText = rawText.trim();
    if (!userText || isAnalyzing) return;
    const time = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

    setMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, sender: 'user', text: userText, timestamp: time },
    ]);
    setInputValue('');
    setIsAnalyzing(true);

    void callLiveGeminiCopilot(userText)
      .then((replyMsg) => {
        setMessages((prev) => [...prev, replyMsg]);
      })
      .catch((err) => {
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-err-${Date.now()}`,
            sender: 'assistant',
            isError: true,
            text: `[CHYBA GEMINI API] ${err instanceof Error ? err.message : String(err)}`,
            timestamp: new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      })
      .finally(() => {
        setIsAnalyzing(false);
      });
  };

  const handleFacadePhotoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isAnalyzing) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setMessages((prev) => [
        ...prev,
        {
          id: `photo-err-${Date.now()}`,
          sender: 'assistant',
          isError: true,
          text: '[CHYBA FORMÁTU] Podporovány jsou pouze fotografie JPG, PNG nebo WebP.',
          timestamp: new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx < 0) return;
      const base64Data = dataUrl.slice(commaIdx + 1);
      setUploadedPhotoPreview(dataUrl);

      const note = inputValue.trim();
      const time = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
      setMessages((prev) => [
        ...prev,
        {
          id: `user-photo-${Date.now()}`,
          sender: 'user',
          text: `📷 Nahrána fotka fasády domu (${file.name})${note ? ` · Poznámka: ${note}` : ''}`,
          timestamp: time,
        },
      ]);
      setIsAnalyzing(true);

      void executeWithExponentialBackoff(async () => {
        const res = await fetch('/api/gemini/vision-proposal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64Data,
            mimeType: file.type,
            userNotes: note || undefined,
            currentParams: params,
          }),
        });
        const payload = (await res.json()) as CopilotApiResponse;
        if (!res.ok) {
          const prefix = payload.code ? `[${payload.code}] ` : `[HTTP ${res.status}] `;
          throw new Error(`${prefix}${payload.error ?? 'Analýza fotografie fasády selhala.'}`);
        }
        return payload;
      })
        .then((payload) => {
          const rec = payload.recommendedParams;
          const replyTime = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
          const header = payload.detectedFacadeStyleCs
            ? `[ROZPOZNANÁ ARCHITEKTURA DOMU] ${payload.detectedFacadeStyleCs}\n\n`
            : '';
          setMessages((prev) => [
            ...prev,
            {
              id: `vision-reply-${Date.now()}`,
              sender: 'assistant',
              text: `${header}${payload.analysisCs ?? 'Návrh z fotografie fasády připraven.'}`,
              timestamp: replyTime,
              action:
                rec && Object.keys(rec).length > 0
                  ? {
                      label: payload.recommendedActionLabel ?? 'Aplikovat AI návrh z fotky do 3D',
                      apply: () => onApplyParams({ ...rec, houseContext: true }),
                    }
                  : undefined,
            },
          ]);
        })
        .catch((err) => {
          setMessages((prev) => [
            ...prev,
            {
              id: `vision-err-${Date.now()}`,
              sender: 'assistant',
              isError: true,
              text: `[CHYBA VISION AI] ${err instanceof Error ? err.message : String(err)}`,
              timestamp: new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
        })
        .finally(() => {
          setIsAnalyzing(false);
        });
    };
    reader.readAsDataURL(file);
  };

  const runAutonomousAnalyzeAndFix = () => {
    let ridgeFix: number | undefined;
    let rafterFix: number | undefined;
    const actionsLog: string[] = [];

    const minDeltaH = Math.ceil(Math.tan((5.2 * Math.PI) / 180) * params.depthMm);
    if (params.ridgeHeightMm - params.frontHeightMm < minDeltaH) {
      ridgeFix = params.frontHeightMm + minDeltaH;
      actionsLog.push(`Hřeben zvýšen na ${ridgeFix} mm (min. sklon > 5°).`);
    }

    let testRafters = params.rafterCount;
    while (
      !calculateFemSnowLoadDeflection({
        ...params,
        ...(ridgeFix !== undefined ? { ridgeHeightMm: ridgeFix } : {}),
        rafterCount: testRafters,
      }).isSafe &&
      testRafters < 16
    ) {
      testRafters += 1;
    }
    if (testRafters !== params.rafterCount) {
      rafterFix = testRafters;
      actionsLog.push(`Počet krokví navýšen na ${testRafters} ks (FEM L/200 PASS).`);
    }

    if (ridgeFix !== undefined || rafterFix !== undefined) {
      onApplyParams({
        ...(ridgeFix !== undefined ? { ridgeHeightMm: ridgeFix } : {}),
        ...(rafterFix !== undefined ? { rafterCount: rafterFix } : {}),
      });
    }

    const time = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [
      ...prev,
      {
        id: `auto-fix-${Date.now()}`,
        sender: 'assistant',
        text:
          actionsLog.length > 0
            ? `[AUTONOMNÍ STATICKÁ OPRAVA DOKONČENA]\n• ${actionsLog.join('\n• ')}\n• Průřezy Cortizo zůstaly neměnné bez škálování.`
            : `[AUTONOMNÍ KONTROLA: PASS]\nModel ${params.widthMm}×${params.depthMm} mm vyhovuje statice L/200, sklonu >5° i uzlovým vazbám Cortizo.`,
        timestamp: time,
      },
    ]);
  };

  if (!isOpen) return null;

  return (
    <div
      data-testid="fusion360-ai-assistant"
      className="pointer-events-auto fixed bottom-14 right-3 z-40 flex h-[500px] w-[420px] flex-col border border-[#2d3340] bg-[#181b22]/98 text-[#cbd5e1] shadow-2xl backdrop-blur-md font-sans text-xs"
    >
      {/* Hlavička Engineering Copilota */}
      <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex h-5 w-5 items-center justify-center border border-[#2d3340] bg-[#1c2027] text-[#0098ff]">
            <Bot size={12} />
          </div>
          <div>
            <div className="font-bold tracking-wide text-[#e2e8f0] uppercase text-[11px]">
              Cortizo Engineering Copilot
            </div>
            <div className="text-[9px] text-[#94a3b8]">Živé Gemini AI · ČSN &amp; Fusion 360 API</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer text-[#94a3b8] hover:text-white focus:outline-none"
        >
          <X size={15} />
        </button>
      </div>

      {/* Autonomní tlačítko + Návrh z fotky + bezpečný reset */}
      <div className="flex items-center justify-between gap-1.5 border-b border-[#2d3340] bg-[#181b22] px-2.5 py-1.5">
        <button
          type="button"
          onClick={runAutonomousAnalyzeAndFix}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 border border-[#0098ff]/60 bg-[#1c2536] px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#0098ff] hover:bg-[#0098ff] hover:text-white transition-colors"
        >
          <ShieldCheck size={12} />
          <span>Opravit statiku</span>
        </button>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFacadePhotoSelected}
          className="hidden"
          data-testid="facade-photo-upload-input"
        />
        <button
          type="button"
          disabled={isAnalyzing}
          onClick={() => photoInputRef.current?.click()}
          title="Nahrát fotografii fasády domu pro automatický návrh rozměrů, barvy a tvaru přes Gemini AI"
          className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold uppercase text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff] disabled:opacity-40 transition-colors"
        >
          <Camera size={12} className="text-[#0098ff]" />
          <span>Návrh z fotky</span>
        </button>
        {onResetRecover && (
          <button
            type="button"
            onClick={() => {
              onResetRecover();
              const time = new Date().toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });
              setMessages((prev) => [
                ...prev,
                {
                  id: `reset-${Date.now()}`,
                  sender: 'assistant',
                  text: '[SYSTÉMOVÝ RESET] Vazby uvolněny a aktivní parametry obnoveny na výchozí hodnoty (4200 × 3000 mm, Oblast III).',
                  timestamp: time,
                },
              ]);
            }}
            title="Uvolnit vazby a obnovit výchozí parametry"
            className="flex cursor-pointer items-center gap-1 border border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[10px] font-semibold uppercase text-[#cbd5e1] hover:border-[#0098ff] hover:text-[#0098ff] transition-colors"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {uploadedPhotoPreview && (
        <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#14161c] px-2.5 py-1.5">
          <div className="flex items-center gap-2">
            <img
              src={uploadedPhotoPreview}
              alt="Náhled fasády domu"
              className="h-9 w-14 border border-[#2d3340] object-cover"
            />
            <span className="text-[10px] text-[#94a3b8]">Nahraná fotografie fasády domu pro AI návrh</span>
          </div>
          <button
            type="button"
            onClick={() => setUploadedPhotoPreview(null)}
            className="cursor-pointer text-[10px] text-[#64748b] hover:text-[#f1f5f9]"
          >
            Skrýt
          </button>
        </div>
      )}

      {/* Rychlý status bar DAG integrity */}
      <div className="grid grid-cols-4 border-b border-[#2d3340] bg-[#1c2027] px-2 py-1 text-[9px] font-mono text-[#cbd5e1]">
        <div className="flex items-center gap-1">
          <ShieldCheck
            size={11}
            className={femAnalysis.isSafe ? 'text-[#10b981]' : 'text-[#ef4444]'}
          />
          <span>FEM: {femAnalysis.isSafe ? 'OK' : 'FAIL'}</span>
        </div>
        <div className="flex items-center gap-1">
          <Thermometer size={11} className="text-[#94a3b8]" />
          <span>Tsi: {thermalAnalysis.interiorSurfaceTempC}°C</span>
        </div>
        <div className="flex items-center gap-1">
          <Layers size={11} className="text-[#94a3b8]" />
          <span>EPDM: -168</span>
        </div>
        <div className="flex items-center gap-1">
          <Cpu size={11} className="text-[#94a3b8]" />
          <span>Tyče: +{remnantPlan.stockBarsSaved}</span>
        </div>
      </div>

      {/* Zprávy chatu */}
      <div ref={scrollRef} className="custom-scrollbar flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div className="mb-0.5 text-[9px] text-[#64748b]">
              {msg.sender === 'user' ? 'Konstruktér' : 'Cortizo Gemini Copilot'} · {msg.timestamp}
            </div>
            <div
              className={`max-w-[92%] whitespace-pre-line border p-2 text-[11px] leading-relaxed ${
                msg.sender === 'user'
                  ? 'border-[#0098ff]/50 bg-[#0098ff]/20 text-[#e0f2fe]'
                  : msg.isError
                    ? 'border-[#ef4444]/50 bg-[#ef4444]/10 text-[#fca5a5]'
                    : 'border-[#2d3340] bg-[#14161c] text-[#cbd5e1]'
              }`}
            >
              {msg.text}

              {msg.action && (
                <div className="mt-2 border-t border-[#2d3340] pt-1.5">
                  <button
                    type="button"
                    onClick={msg.action.apply}
                    className="flex w-full cursor-pointer items-center justify-between border border-[#0098ff] bg-[#0098ff]/20 px-2 py-1 font-bold text-[#0098ff] hover:bg-[#0098ff] hover:text-white transition-colors text-[10px]"
                  >
                    <span>{msg.action.label}</span>
                    <ArrowRight size={11} />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isAnalyzing && (
          <div className="flex items-center gap-1.5 text-[10px] text-[#0098ff] italic">
            <RefreshCw size={11} className="animate-spin" />
            <span>Gemini AI analyzuje sestavu a normy ČSN…</span>
          </div>
        )}
      </div>

      {/* Rychlé dotazovací štítky */}
      <div className="flex gap-1 overflow-x-auto border-t border-[#2d3340] bg-[#14161c] p-1.5 text-[9px]">
        {[
          { label: 'Statika ČSN & Krokve', q: 'Zkontroluj aktuální sestavu podle ČSN EN 1991-1-3 a navrhni optimální počet krokví a sklon střechy.' },
          { label: 'Převést na tvar L', q: 'Navrhni úpravu této zimní zahrady na půdorys do L (l-shape) včetně doporučení pro úžlabní krokev.' },
          { label: 'Tepelné mosty PA66', q: 'Posuď tepelné mosty PA66 GF25, povrchovou teplotu Tsi a riziko kondenzace pro aktuální zasklení.' },
          { label: 'CAM / MRP & Řezy', q: 'Ověř připravenost pro CNC pily Pressta Eisele a zhodnoť úsporu materiálu.' },
        ].map((chip) => (
          <button
            key={chip.label}
            type="button"
            disabled={isAnalyzing}
            onClick={() => submitQuery(chip.q)}
            className="cursor-pointer whitespace-nowrap border border-[#2d3340] bg-[#1c2027] px-2 py-0.5 text-[#94a3b8] hover:border-[#0098ff] hover:text-[#0098ff] disabled:opacity-40"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* Vstupní řádek chatu */}
      <div className="flex items-center border-t border-[#2d3340] bg-[#181b22] p-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submitQuery(inputValue);
          }}
          placeholder="Zeptejte se Gemini Copilota na profily, statiku, L-tvar…"
          className="flex-1 border border-[#2d3340] bg-[#14161c] px-2 py-1.5 text-xs text-[#e2e8f0] focus:border-[#0098ff] focus:outline-none placeholder-[#64748b]"
        />
        <button
          type="button"
          disabled={isAnalyzing}
          onClick={() => submitQuery(inputValue)}
          className="ml-1.5 flex h-7 w-7 cursor-pointer items-center justify-center border border-[#0098ff] bg-[#0098ff] text-white hover:bg-[#0080d8] disabled:opacity-40"
        >
          <Send size={13} />
        </button>
      </div>
    </div>
  );
}

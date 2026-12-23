import { useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Radio, Upload } from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';

type LiveMode = 'voice' | 'translate' | 'transcribe';

export interface LiveAudioHubPanelProps {
  readonly params: WinterGardenParams;
  readonly onSaveTranscriptNote?: (transcript: string, title: string) => void;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i] ?? 0));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

function playPcm24kChunk(
  ctx: AudioContext,
  base64: string,
  nextStartTimeRef: React.MutableRefObject<number>,
) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = (int16[i] ?? 0) / 32768;
  }
  const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
  audioBuffer.getChannelData(0).set(float32);
  const src = ctx.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(ctx.destination);

  const now = ctx.currentTime;
  const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
  src.start(startAt);
  nextStartTimeRef.current = startAt + audioBuffer.duration;
}

export function LiveAudioHubPanel({ params, onSaveTranscriptNote }: LiveAudioHubPanelProps) {
  const [mode, setMode] = useState<LiveMode>('voice');
  const [targetLang, setTargetLang] = useState('en');
  const [voiceName, setVoiceName] = useState('Zephyr');
  const [isActive, setIsActive] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Připraveno');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inputLog, setInputLog] = useState<string[]>([]);
  const [outputLog, setOutputLog] = useState<string[]>([]);
  const [interimText, setInterimText] = useState('');
  const [uploadResult, setUploadResult] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopSession = () => {
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current?.close();
    } catch {
      // Ignore cleanup errors
    }
    wsRef.current = null;

    processorRef.current?.disconnect();
    processorRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void inputCtxRef.current?.close();
    inputCtxRef.current = null;
    void outputCtxRef.current?.close();
    outputCtxRef.current = null;
    nextStartTimeRef.current = 0;
    setIsActive(false);
    setInterimText('');
    setStatusLabel('Ukončeno');
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, []);

  const startSession = async () => {
    setErrorMsg(null);
    setInterimText('');
    setStatusLabel('Připojování mikrofonu a Live API…');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = 0;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            mode,
            targetLanguageCode: targetLang,
            voiceName,
            projectSummary: `Šířka ${params.widthMm} mm, hloubka ${params.depthMm} mm, přední výška ${params.frontHeightMm} mm, hřeben ${params.ridgeHeightMm} mm, krokve ${params.rafterCount} ks, sklo ${params.glassType}, povrch ${params.finish}.`,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            audio?: string;
            text?: string;
            error?: string;
            model?: string;
            status?: string;
          };
          if (msg.type === 'ready') {
            setIsActive(true);
            setStatusLabel(`Aktivní (${msg.model ?? mode})`);
          } else if (msg.type === 'audio' && msg.audio && outputCtxRef.current) {
            playPcm24kChunk(outputCtxRef.current, msg.audio, nextStartTimeRef);
          } else if (msg.type === 'interrupted') {
            nextStartTimeRef.current = 0;
          } else if (msg.type === 'inputTranscript' && msg.text) {
            setInputLog((prev) => [...prev.slice(-19), msg.text!]);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            setOutputLog((prev) => [...prev.slice(-19), msg.text!]);
          } else if (msg.type === 'transcript' && msg.text) {
            setInterimText('');
            setInputLog((prev) => [...prev.slice(-19), msg.text!]);
          } else if (msg.type === 'interimTranscript' && msg.text) {
            setInterimText(msg.text);
          } else if (msg.type === 'error' && msg.error) {
            setErrorMsg(msg.error);
            stopSession();
          } else if (msg.type === 'status' && msg.status === 'closed') {
            stopSession();
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onerror = () => {
        setErrorMsg('WebSocket spojení na /ws/live selhalo.');
        stopSession();
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      source.connect(processor);
      processor.connect(inputCtx.destination);
      processor.onaudioprocess = (ev) => {
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        const base64 = pcmFloat32ToBase64(ev.inputBuffer.getChannelData(0));
        socket.send(JSON.stringify({ audio: base64 }));
      };
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      stopSession();
    }
  };

  const handleUploadAudio = async (file: File) => {
    setErrorMsg(null);
    setUploadResult(null);
    setIsUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i] ?? 0);
      }
      const base64Audio = btoa(binary);
      const res = await fetch('/api/gemini/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64Audio,
          mimeType: file.type || 'audio/mp3',
          fileName: file.name,
        }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setUploadResult(data.transcript || '(Prázdný přepis)');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-3 text-xs text-[#cbd5e1]">
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            { id: 'voice', label: 'Hlas (4-live)', icon: Radio },
            { id: 'translate', label: 'Překlad živě', icon: Languages },
            { id: 'transcribe', label: 'Přepis mikrofon', icon: Mic },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={isActive}
            onClick={() => setMode(m.id)}
            className={`flex cursor-pointer items-center justify-center gap-1 border px-2 py-1.5 text-[10px] font-semibold transition-colors disabled:opacity-50 ${
              mode === m.id
                ? 'border-[#0098ff] bg-[#0098ff]/20 text-white'
                : 'border-[#2d3340] bg-[#181b22] text-[#94a3b8] hover:text-white'
            }`}
          >
            <m.icon className="h-3.5 w-3.5" />
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'translate' && (
        <div className="flex items-center justify-between border border-[#242934] bg-[#161a22] px-2.5 py-1.5">
          <span className="text-[10px] text-[#94a3b8]">Cílový jazyk překladu:</span>
          <select
            value={targetLang}
            disabled={isActive}
            onChange={(e) => setTargetLang(e.target.value)}
            className="border border-[#2d3340] bg-[#0f131a] px-2 py-0.5 text-[10px] text-white"
          >
            <option value="en">Angličtina (en)</option>
            <option value="de">Němčina (de)</option>
            <option value="es">Španělština (es)</option>
            <option value="pl">Polština (pl)</option>
            <option value="fr">Francouzština (fr)</option>
            <option value="cs">Čeština (cs)</option>
          </select>
        </div>
      )}

      {mode === 'voice' && (
        <div className="flex items-center justify-between border border-[#242934] bg-[#161a22] px-2.5 py-1.5">
          <span className="text-[10px] text-[#94a3b8]">Hlas asistenta:</span>
          <select
            value={voiceName}
            disabled={isActive}
            onChange={(e) => setVoiceName(e.target.value)}
            className="border border-[#2d3340] bg-[#0f131a] px-2 py-0.5 text-[10px] text-white"
          >
            <option value="Zephyr">Zephyr</option>
            <option value="Kore">Kore</option>
            <option value="Puck">Puck</option>
            <option value="Charon">Charon</option>
            <option value="Fenrir">Fenrir</option>
          </select>
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (isActive ? stopSession() : void startSession())}
          className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border px-3 py-2 text-[11px] font-bold transition-colors ${
            isActive
              ? 'border-[#ef4444] bg-[#ef4444]/20 text-[#fca5a5]'
              : 'border-[#10b981] bg-[#10b981]/20 text-[#6ee7b7]'
          }`}
        >
          {isActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          {isActive ? 'Zastavit Live spojení' : 'Spustit mikrofon (16kHz PCM)'}
        </button>
        <span className="font-mono text-[10px] text-[#94a3b8]">{statusLabel}</span>
      </div>

      {errorMsg && (
        <div className="border border-[#ef4444]/50 bg-[#ef4444]/10 p-2 font-mono text-[10px] text-[#fca5a5]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 gap-2">
        <div className="border border-[#242934] bg-[#101319] p-2">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase text-[#64748b]">
            <span>Vstup / Přepis</span>
            {inputLog.length > 0 && onSaveTranscriptNote && (
              <button
                type="button"
                onClick={() =>
                  onSaveTranscriptNote(inputLog.join('\n'), `Hlasový záznam (${mode})`)
                }
                className="cursor-pointer text-[9px] text-[#38bdf8] hover:underline"
              >
                Uložit do Cloud SQL
              </button>
            )}
          </div>
          <div className="max-h-24 space-y-1 overflow-y-auto font-mono text-[10px] text-[#e2e8f0]">
            {inputLog.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
            {interimText && <div className="italic text-[#7dd3fc]">{interimText}</div>}
            {inputLog.length === 0 && !interimText && (
              <div className="text-[#475569]">Zatím žádný záznam řeči.</div>
            )}
          </div>
        </div>

        {mode !== 'transcribe' && (
          <div className="border border-[#242934] bg-[#101319] p-2">
            <div className="mb-1 text-[10px] font-bold uppercase text-[#64748b]">
              Výstup / Překlad
            </div>
            <div className="max-h-24 space-y-1 overflow-y-auto font-mono text-[10px] text-[#6ee7b7]">
              {outputLog.map((line, i) => (
                <div key={i}>{line}</div>
              ))}
              {outputLog.length === 0 && (
                <div className="text-[#475569]">Čekám na hlasovou odpověď…</div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#242934] pt-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleUploadAudio(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#2d3340] bg-[#181b22] px-3 py-1.5 text-[10px] font-semibold text-[#cbd5e1] hover:border-[#38bdf8] hover:text-white disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5 text-[#38bdf8]" />
          {isUploading ? 'Přepisuji audio (gemini-3.5-transcribe)…' : 'Nahrát audio soubor k přepisu (.mp3 / .wav / .webm)'}
        </button>
        {uploadResult && (
          <div className="mt-2 border border-[#242934] bg-[#0e1218] p-2 font-mono text-[10px] text-[#e2e8f0]">
            {uploadResult}
          </div>
        )}
      </div>
    </div>
  );
}

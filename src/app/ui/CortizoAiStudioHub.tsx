import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Database,
  FileText,
  Globe,
  Layers,
  MapPin,
  Mic,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { WinterGardenParams } from '../../render/FusionSceneManager';
import { auth } from '../firebase/firebaseClient';
import { LiveAudioHubPanel } from './LiveAudioHubPanel';
import { SvgLayersEditorPanel } from './SvgLayersEditorPanel';

export type AiHubTabId =
  | 'chat'
  | 'decide'
  | 'live'
  | 'web-maps'
  | 'docs'
  | 'search'
  | 'svg'
  | 'sql';

export interface CortizoAiStudioHubProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly params: WinterGardenParams;
  readonly projectName: string;
  readonly clientName: string;
  readonly onApplyParams: (nextParams: Partial<WinterGardenParams>) => void;
  readonly initialTab?: AiHubTabId;
}

interface HubChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly model?: string;
}

interface DecisionResponse {
  readonly model?: string;
  readonly answers?: Record<
    string,
    {
      readonly type?: string;
      readonly noul?: number;
      readonly choice?: string;
      readonly score?: number;
      readonly confidence?: number;
      readonly legend?: Record<string, string>;
    }
  >;
  readonly error?: string;
}

interface SqlProjectRow {
  readonly id: number;
  readonly name: string;
  readonly clientName: string;
  readonly paramsJson: string;
  readonly updatedAt: string;
}

interface SqlNoteRow {
  readonly id: number;
  readonly title: string;
  readonly content: string;
  readonly category: string;
  readonly createdAt: string;
}

interface SqlAuditRow {
  readonly id: number;
  readonly kind: string;
  readonly model: string;
  readonly promptSummary: string;
  readonly resultSummary: string;
  readonly createdAt: string;
}

async function authFetchSql(path: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Pro Cloud SQL synchronizaci se nejprve přihlaste Google účtem.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(path, { ...init, headers });
}

export function CortizoAiStudioHub({
  isOpen,
  onClose,
  params,
  projectName,
  clientName,
  onApplyParams,
  initialTab = 'chat',
}: CortizoAiStudioHubProps) {
  const [activeTab, setActiveTab] = useState<AiHubTabId>(initialTab);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Chat state (gemini-helium / gemini-3.5-flash-lite)
  const [chatRole, setChatRole] = useState<'structural' | 'manufacturing' | 'sales' | 'fast'>('structural');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<HubChatMessage[]>([]);

  // Decisions state (gemini-decision-2)
  const [decisionNote, setDecisionNote] = useState('');
  const [decisionResult, setDecisionResult] = useState<DecisionResponse | null>(null);

  // Web & Maps Grounding state
  const [webQuery, setWebQuery] = useState('Aktuální normy ČSN pro zimní zahrady a sněhové oblasti ČR 2026');
  const [webResult, setWebResult] = useState<{ answer: string; sources: Array<{ url: string; title?: string }> } | null>(null);
  const [mapsQuery, setMapsQuery] = useState('Dodavatelé hliníkových profilů a sklenářství');
  const [mapsCity, setMapsCity] = useState({ name: 'Praha', lat: 50.0755, lng: 14.4378 });
  const [mapsResult, setMapsResult] = useState<{ answer: string; places: Array<{ name?: string; url: string }> } | null>(null);

  // Document analysis state
  const [docQuestion, setDocQuestion] = useState('Shrň rozměry, profily Cortizo, zasklení IZOS a rizika.');
  const [docResult, setDocResult] = useState<{ fileName: string; analysis: string } | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  // Semantic search state (gemini-embedding-2)
  const [embedQuery, setEmbedQuery] = useState('krokve pro sněhovou oblast a proti kondenzaci');
  const [embedMatches, setEmbedMatches] = useState<
    Array<{ id: string; title: string; summary: string; category: string; score: number }>
  >([]);

  // Cloud SQL state
  const [sqlProjects, setSqlProjects] = useState<SqlProjectRow[]>([]);
  const [sqlNotes, setSqlNotes] = useState<SqlNoteRow[]>([]);
  const [sqlAudits, setSqlAudits] = useState<SqlAuditRow[]>([]);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteContent, setNewNoteContent] = useState('');
  const [sqlStatus, setSqlStatus] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setErrorMsg(null);
  }, [activeTab]);

  if (!isOpen) return null;

  const logAuditSilently = async (kind: string, model: string, promptSummary: string, resultSummary: string) => {
    if (!auth.currentUser) return;
    try {
      await authFetchSql('/api/sql/audits', {
        method: 'POST',
        body: JSON.stringify({ kind, model, promptSummary, resultSummary }),
      });
    } catch {
      // Non-blocking audit log
    }
  };

  const handleSendChat = async () => {
    const msg = chatInput.trim();
    if (!msg || busy) return;
    setChatInput('');
    setErrorMsg(null);
    const userMsg: HubChatMessage = { id: `u_${Date.now()}`, role: 'user', text: msg };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setBusy(true);
    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: msg,
          role: chatRole,
          speed: chatRole === 'fast' ? 'fast' : 'standard',
          history: nextHistory.slice(-8),
          params,
        }),
      });
      const data = (await res.json()) as { reply?: string; model?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const replyText = data.reply || '';
      setChatMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: replyText, model: data.model },
      ]);
      void logAuditSilently('chat', data.model ?? 'gemini-helium', msg, replyText.slice(0, 300));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunDecision = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gemini/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params, note: decisionNote }),
      });
      const data = (await res.json()) as DecisionResponse;
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setDecisionResult(data);
      void logAuditSilently(
        'decision',
        'gemini-decision-2',
        `${params.widthMm}x${params.depthMm} mm ${decisionNote}`.trim(),
        JSON.stringify(data.answers ?? {}).slice(0, 300),
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunWebSearch = async () => {
    if (!webQuery.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gemini/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: webQuery }),
      });
      const data = (await res.json()) as {
        answer?: string;
        sources?: Array<{ url: string; title?: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setWebResult({ answer: data.answer ?? '', sources: data.sources ?? [] });
      void logAuditSilently('search', 'gemini-helium+google_search', webQuery, (data.answer ?? '').slice(0, 260));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunMapsSearch = async () => {
    if (!mapsQuery.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gemini/maps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: `${mapsQuery} (${mapsCity.name})`,
          latitude: mapsCity.lat,
          longitude: mapsCity.lng,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        places?: Array<{ name?: string; url: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setMapsResult({ answer: data.answer ?? '', places: data.places ?? [] });
      void logAuditSilently('maps', 'gemini-helium+google_maps', mapsQuery, (data.answer ?? '').slice(0, 260));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadDoc = async (file: File) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] ?? 0);
      const base64Data = btoa(binary);
      const res = await fetch('/api/gemini/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
          question: docQuestion,
        }),
      });
      const data = (await res.json()) as { fileName?: string; analysis?: string; error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setDocResult({ fileName: data.fileName ?? file.name, analysis: data.analysis ?? '' });
      void logAuditSilently('doc', 'gemini-helium', file.name, (data.analysis ?? '').slice(0, 260));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunEmbedSearch = async () => {
    if (!embedQuery.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gemini/embed-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: embedQuery,
          extraDocs: sqlNotes.slice(0, 8).map((n) => ({
            id: `sql-note-${n.id}`,
            title: n.title,
            summary: n.content,
          })),
        }),
      });
      const data = (await res.json()) as {
        matches?: Array<{ id: string; title: string; summary: string; category: string; score: number }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setEmbedMatches(data.matches ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const refreshCloudSql = async () => {
    setBusy(true);
    setErrorMsg(null);
    setSqlStatus(null);
    try {
      const [pRes, nRes, aRes] = await Promise.all([
        authFetchSql('/api/sql/projects'),
        authFetchSql('/api/sql/notes'),
        authFetchSql('/api/sql/audits'),
      ]);
      const [pData, nData, aData] = (await Promise.all([
        pRes.json(),
        nRes.json(),
        aRes.json(),
      ])) as [
        { projects?: SqlProjectRow[]; error?: string },
        { notes?: SqlNoteRow[]; error?: string },
        { audits?: SqlAuditRow[]; error?: string },
      ];
      if (!pRes.ok) throw new Error(pData.error || `Projects HTTP ${pRes.status}`);
      if (!nRes.ok) throw new Error(nData.error || `Notes HTTP ${nRes.status}`);
      if (!aRes.ok) throw new Error(aData.error || `Audits HTTP ${aRes.status}`);
      setSqlProjects(pData.projects ?? []);
      setSqlNotes(nData.notes ?? []);
      setSqlAudits(aData.audits ?? []);
      setSqlStatus('Cloud SQL PostgreSQL synchronizováno.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProjectSql = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetchSql('/api/sql/projects', {
        method: 'POST',
        body: JSON.stringify({ name: projectName, clientName, params }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSqlStatus('Projekt uložen do Cloud SQL.');
      await refreshCloudSql();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const handleSaveNoteSql = async (title: string, content: string, category = 'engineering') => {
    if (!content.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await authFetchSql('/api/sql/notes', {
        method: 'POST',
        body: JSON.stringify({ title: title || 'Poznámka', content, category }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setNewNoteTitle('');
      setNewNoteContent('');
      setSqlStatus('Poznámka uložena do Cloud SQL.');
      await refreshCloudSql();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const tabs: readonly { id: AiHubTabId; label: string; icon: typeof Bot }[] = [
    { id: 'chat', label: 'Chat', icon: Bot },
    { id: 'decide', label: 'Audit AI', icon: ShieldCheck },
    { id: 'live', label: 'Hlas & Překlad', icon: Mic },
    { id: 'web-maps', label: 'Web & Mapy', icon: Globe },
    { id: 'docs', label: 'Dokumenty', icon: FileText },
    { id: 'search', label: 'Hledání', icon: Search },
    { id: 'svg', label: 'Vrstvy SVG', icon: Layers },
    { id: 'sql', label: 'Cloud SQL', icon: Database },
  ];

  return (
    <aside
      data-testid="cortizo-ai-studio-hub"
      aria-label="AI Studio & Cloud SQL Hub"
      className="pointer-events-auto fixed bottom-12 right-4 top-[118px] z-40 flex w-[420px] max-w-[94vw] flex-col overflow-hidden border border-[#2d3340] bg-[#12151c]/98 text-[#e2e8f0] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[#2d3340] bg-[#181c24] px-3 py-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#0098ff]" />
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-white">
              AI Studio &amp; Cloud SQL Hub
            </div>
            <div className="text-[9px] text-[#10b981]">
              Free-tier aktivní: helium · flash-lite · decision-2 · embedding-2 · live
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer text-[#64748b] hover:text-white"
          title="Zavřít AI Hub (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 gap-0.5 border-b border-[#242934] bg-[#0f131a] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`flex cursor-pointer items-center justify-center gap-1 px-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
              activeTab === t.id
                ? 'bg-[#0098ff]/25 text-white ring-1 ring-[#0098ff]/60'
                : 'text-[#94a3b8] hover:bg-[#1a1f29] hover:text-white'
            }`}
          >
            <t.icon className="h-3 w-3 shrink-0" />
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="border-b border-[#ef4444]/40 bg-[#ef4444]/10 px-3 py-1.5 font-mono text-[10px] text-[#fca5a5]">
          {errorMsg}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {activeTab === 'chat' && (
          <div className="flex h-full flex-col gap-2">
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'structural', label: 'Statik ČSN' },
                  { id: 'manufacturing', label: 'CNC/CAM' },
                  { id: 'sales', label: 'Obchod' },
                  { id: 'fast', label: 'Lite rychlý' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setChatRole(r.id)}
                  className={`cursor-pointer border px-1.5 py-1 text-[9.5px] font-semibold ${
                    chatRole === r.id
                      ? 'border-[#0098ff] bg-[#0098ff]/20 text-white'
                      : 'border-[#242934] bg-[#161a22] text-[#94a3b8]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="min-h-[200px] flex-1 space-y-2 overflow-y-auto border border-[#242934] bg-[#0d1016] p-2">
              {chatMessages.length === 0 && (
                <div className="text-[10.5px] text-[#64748b]">
                  Zeptejte se na aktuální sestavu ({params.widthMm} × {params.depthMm} mm, krokve {params.rafterCount} ks, sklo {params.glassType}).
                </div>
              )}
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`p-2 text-[11px] leading-relaxed ${
                    m.role === 'user'
                      ? 'ml-6 border border-[#0098ff]/40 bg-[#0098ff]/15 text-white'
                      : 'mr-4 border border-[#242934] bg-[#161a22] text-[#e2e8f0]'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.model && (
                    <div className="mt-1 font-mono text-[9px] text-[#64748b]">{m.model}</div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSendChat();
                }}
                placeholder="Napište technický dotaz…"
                className="flex-1 border border-[#2d3340] bg-[#0d1016] px-2.5 py-1.5 text-[11px] text-white focus:border-[#0098ff] focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSendChat()}
                className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 text-white disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'decide' && (
          <div className="space-y-2.5 text-xs">
            <p className="text-[10.5px] text-[#94a3b8]">
              Kalibrované vyhodnocení přes <strong>gemini-decision-2</strong> (Decisions API, nulové výstupní tokeny).
            </p>
            <textarea
              rows={2}
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder="Volitelná poznámka ke stavbě (např. vzdálenost od plotu 1.5 m, horská oblast)…"
              className="w-full border border-[#2d3340] bg-[#0d1016] p-2 text-[11px] text-white focus:border-[#0098ff] focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRunDecision()}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#10b981] bg-[#10b981]/20 px-3 py-2 text-[11px] font-bold text-[#6ee7b7] disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? 'Vyhodnocuji…' : 'Spustit Decisions Audit modelu'}
            </button>

            {decisionResult?.answers && (
              <div className="space-y-1.5 border border-[#242934] bg-[#0d1016] p-2.5 font-mono text-[10.5px]">
                {Object.entries(decisionResult.answers).map(([key, ans]) => (
                  <div key={key} className="border-b border-[#1c222d] pb-1.5 last:border-b-0">
                    <div className="font-bold text-[#38bdf8]">{key}</div>
                    {ans.type === 'noul' && (
                      <div className="text-[#e2e8f0]">
                        P(ano) = {((ans.noul ?? 0) * 100).toFixed(1)}% · jistota {((ans.confidence ?? 0) * 100).toFixed(1)}%
                      </div>
                    )}
                    {ans.type === 'choice' && (
                      <div className="text-[#6ee7b7]">
                        Doporučeno: <strong>{ans.choice}</strong> ({((ans.confidence ?? 0) * 100).toFixed(1)}%)
                      </div>
                    )}
                    {ans.type === 'score' && (
                      <div className="text-[#fde68a]">
                        Skóre: <strong>{(ans.score ?? 0).toFixed(2)}</strong> / 3 ({ans.legend?.[String(Math.round(ans.score ?? 0))] ?? ''})
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'live' && (
          <LiveAudioHubPanel
            params={params}
            onSaveTranscriptNote={(transcript, title) => {
              setActiveTab('sql');
              void handleSaveNoteSql(title, transcript, 'voice');
            }}
          />
        )}

        {activeTab === 'web-maps' && (
          <div className="space-y-3 text-xs">
            <div className="space-y-1.5 border border-[#242934] bg-[#141820] p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#38bdf8]">
                <Globe className="h-3.5 w-3.5" /> Google Search Grounding (gemini-helium)
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={webQuery}
                  onChange={(e) => setWebQuery(e.target.value)}
                  className="flex-1 border border-[#2d3340] bg-[#0d1016] px-2 py-1 text-[10.5px] text-white"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunWebSearch()}
                  className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-2.5 py-1 text-[10px] font-bold text-white disabled:opacity-40"
                >
                  Hledat
                </button>
              </div>
              {webResult && (
                <div className="space-y-1.5 pt-1 text-[10.5px]">
                  <div className="max-h-36 overflow-y-auto whitespace-pre-wrap text-[#e2e8f0]">
                    {webResult.answer}
                  </div>
                  {webResult.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {webResult.sources.map((s) => (
                        <a
                          key={s.url}
                          href={s.url}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-[#0098ff]/40 bg-[#0098ff]/10 px-1.5 py-0.5 text-[9.5px] text-[#7dd3fc] hover:underline"
                        >
                          {s.title || s.url}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5 border border-[#242934] bg-[#141820] p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-[#10b981]">
                <MapPin className="h-3.5 w-3.5" /> Google Maps Grounding (gemini-helium)
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[
                  { name: 'Praha', lat: 50.0755, lng: 14.4378 },
                  { name: 'Brno', lat: 49.1951, lng: 16.6068 },
                  { name: 'Ostrava', lat: 49.8209, lng: 18.2625 },
                ].map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setMapsCity(c)}
                    className={`cursor-pointer border px-1.5 py-0.5 text-[9.5px] ${
                      mapsCity.name === c.name
                        ? 'border-[#10b981] bg-[#10b981]/20 text-white'
                        : 'border-[#242934] bg-[#0d1016] text-[#94a3b8]'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={mapsQuery}
                  onChange={(e) => setMapsQuery(e.target.value)}
                  className="flex-1 border border-[#2d3340] bg-[#0d1016] px-2 py-1 text-[10.5px] text-white"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunMapsSearch()}
                  className="cursor-pointer border border-[#10b981] bg-[#10b981] px-2.5 py-1 text-[10px] font-bold text-black disabled:opacity-40"
                >
                  Mapa
                </button>
              </div>
              {mapsResult && (
                <div className="space-y-1.5 pt-1 text-[10.5px]">
                  <div className="max-h-36 overflow-y-auto whitespace-pre-wrap text-[#e2e8f0]">
                    {mapsResult.answer}
                  </div>
                  {mapsResult.places.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {mapsResult.places.map((p) => (
                        <a
                          key={p.url}
                          href={p.url}
                          target="_blank"
                          rel="noreferrer"
                          className="border border-[#10b981]/40 bg-[#10b981]/10 px-1.5 py-0.5 text-[9.5px] text-[#6ee7b7] hover:underline"
                        >
                          {p.name || 'Otevřít v Mapách'}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'docs' && (
          <div className="space-y-2.5 text-xs">
            <p className="text-[10.5px] text-[#94a3b8]">
              Nahrajte PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), CSV nebo TXT pro technickou analýzu přes <strong>gemini-helium</strong>.
            </p>
            <textarea
              rows={2}
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              className="w-full border border-[#2d3340] bg-[#0d1016] p-2 text-[10.5px] text-white"
            />
            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUploadDoc(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => docInputRef.current?.click()}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 border border-[#0098ff] bg-[#0098ff]/20 px-3 py-2 text-[11px] font-bold text-[#7dd3fc] disabled:opacity-40"
            >
              <Upload className="h-4 w-4" />
              {busy ? 'Analyzuji dokument…' : 'Nahrát dokument k analýze'}
            </button>
            {docResult && (
              <div className="border border-[#242934] bg-[#0d1016] p-2.5">
                <div className="mb-1 font-mono text-[10px] font-bold text-[#38bdf8]">{docResult.fileName}</div>
                <div className="max-h-60 overflow-y-auto whitespace-pre-wrap text-[11px] text-[#e2e8f0]">
                  {docResult.analysis}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'search' && (
          <div className="space-y-2.5 text-xs">
            <p className="text-[10.5px] text-[#94a3b8]">
              Sémantické vyhledávání v profilech Cortizo, sklech IZOS, normách ČSN a poznámkách přes <strong>gemini-embedding-2</strong>.
            </p>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={embedQuery}
                onChange={(e) => setEmbedQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRunEmbedSearch();
                }}
                className="flex-1 border border-[#2d3340] bg-[#0d1016] px-2 py-1.5 text-[11px] text-white"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRunEmbedSearch()}
                className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-3 py-1.5 text-[10px] font-bold text-white disabled:opacity-40"
              >
                Porovnat
              </button>
            </div>
            <div className="space-y-1.5">
              {embedMatches.map((m) => (
                <div key={m.id} className="border border-[#242934] bg-[#141820] p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-white">{m.title}</span>
                    <span className="font-mono text-[9.5px] text-[#38bdf8]">
                      {(m.score * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 text-[10px] text-[#94a3b8]">{m.summary}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'svg' && <SvgLayersEditorPanel params={params} />}

        {activeTab === 'sql' && (
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => void refreshCloudSql()}
                className="flex-1 cursor-pointer border border-[#38bdf8] bg-[#38bdf8]/15 px-2.5 py-1.5 text-[10.5px] font-bold text-[#7dd3fc] disabled:opacity-40"
              >
                Načíst Cloud SQL
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveProjectSql()}
                className="flex-1 cursor-pointer border border-[#10b981] bg-[#10b981]/20 px-2.5 py-1.5 text-[10.5px] font-bold text-[#6ee7b7] disabled:opacity-40"
              >
                Uložit projekt do SQL
              </button>
            </div>
            {sqlStatus && <div className="font-mono text-[10px] text-[#6ee7b7]">{sqlStatus}</div>}

            <div className="border border-[#242934] bg-[#141820] p-2">
              <div className="mb-1 text-[10px] font-bold uppercase text-[#64748b]">
                Projekty v PostgreSQL ({sqlProjects.length})
              </div>
              <div className="max-h-28 space-y-1 overflow-y-auto">
                {sqlProjects.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 border border-[#242934] bg-[#0d1016] px-2 py-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          onApplyParams(JSON.parse(p.paramsJson) as Partial<WinterGardenParams>);
                        } catch {
                          // Ignore bad JSON
                        }
                      }}
                      className="cursor-pointer truncate text-left text-[#e2e8f0] hover:text-[#38bdf8]"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void authFetchSql(`/api/sql/projects/${p.id}`, { method: 'DELETE' }).then(() =>
                          refreshCloudSql(),
                        );
                      }}
                      className="cursor-pointer text-[#64748b] hover:text-[#f87171]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1 border border-[#242934] bg-[#141820] p-2">
              <div className="text-[10px] font-bold uppercase text-[#64748b]">
                Technické poznámky ({sqlNotes.length})
              </div>
              <input
                type="text"
                value={newNoteTitle}
                onChange={(e) => setNewNoteTitle(e.target.value)}
                placeholder="Název poznámky"
                className="w-full border border-[#2d3340] bg-[#0d1016] px-2 py-1 text-[10px] text-white"
              />
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newNoteContent}
                  onChange={(e) => setNewNoteContent(e.target.value)}
                  placeholder="Obsah…"
                  className="flex-1 border border-[#2d3340] bg-[#0d1016] px-2 py-1 text-[10px] text-white"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveNoteSql(newNoteTitle, newNoteContent)}
                  className="cursor-pointer border border-[#0098ff] bg-[#0098ff] px-2 py-1 text-[10px] font-bold text-white"
                >
                  Přidat
                </button>
              </div>
              <div className="max-h-24 space-y-1 overflow-y-auto pt-1">
                {sqlNotes.map((n) => (
                  <div key={n.id} className="border border-[#242934] bg-[#0d1016] px-2 py-1 text-[10px]">
                    <div className="font-bold text-[#cbd5e1]">{n.title}</div>
                    <div className="text-[#94a3b8]">{n.content}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="border border-[#242934] bg-[#141820] p-2">
              <div className="mb-1 text-[10px] font-bold uppercase text-[#64748b]">
                AI Audit Log ({sqlAudits.length})
              </div>
              <div className="max-h-24 space-y-1 overflow-y-auto font-mono text-[9.5px]">
                {sqlAudits.map((a) => (
                  <div key={a.id} className="border-b border-[#1c222d] pb-1 text-[#94a3b8]">
                    <span className="text-[#38bdf8]">[{a.kind}]</span> {a.model} — {a.promptSummary}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-[#242934] bg-[#0d1016] px-3 py-1.5 text-[9px] text-[#64748b]">
        Placené modely (Nano Banana 3 SVG AI, Deep Research, Omni 1.2 Video, 4-Carbon, 4-Neon) vyžadují placený API klíč.
      </div>
    </aside>
  );
}

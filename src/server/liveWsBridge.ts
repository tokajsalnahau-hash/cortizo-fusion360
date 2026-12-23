import type http from 'node:http';
import { Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { getServerGeminiClients } from './geminiClients.ts';

type LiveMode = 'voice' | 'translate' | 'transcribe';

interface LiveSessionInitMsg {
  type?: string;
  mode?: LiveMode;
  targetLanguageCode?: string;
  voiceName?: string;
  projectSummary?: string;
  audio?: string;
}

export function attachLiveWebSocketBridge(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', (clientWs: WebSocket) => {
    let activeSession: {
      sendRealtimeInput: (input: { audio: { data: string; mimeType: string } }) => void;
      close: () => void;
    } | null = null;
    let closed = false;
    let connecting = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanupSession = () => {
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore close errors
        }
        activeSession = null;
      }
    };

    const startLiveSession = async (init: LiveSessionInitMsg) => {
      if (connecting || activeSession || closed) return;
      const clients = getServerGeminiClients();
      if (!clients) {
        sendJson({
          type: 'error',
          error: 'GEMINI_API_KEY není nakonfigurován na serveru (Settings > Secrets).',
        });
        return;
      }

      connecting = true;
      const mode: LiveMode =
        init.mode === 'translate' || init.mode === 'transcribe' ? init.mode : 'voice';

      try {
        if (mode === 'voice') {
          const presetVoice =
            typeof init.voiceName === 'string' && init.voiceName.trim()
              ? init.voiceName.trim()
              : 'Zephyr';
          const ctxLine =
            typeof init.projectSummary === 'string' && init.projectSummary.trim()
              ? `\nAktuální kontext CAD projektu: ${init.projectSummary.slice(0, 600)}`
              : '';

          const session = await clients.liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
              },
              systemInstruction: `Jsi hlasový konstruktér zimních zahrad Cortizo & IZOS pro CAD/CAM studio. Odpovídej stručně, jasně a česky.${ctxLine}`,
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({ type: 'audio', audio: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  sendJson({ type: 'interrupted' });
                }
              },
              onerror: (err: unknown) => {
                sendJson({
                  type: 'error',
                  error: err instanceof Error ? err.message : String(err),
                });
              },
              onclose: () => {
                if (!closed) sendJson({ type: 'status', status: 'closed' });
              },
            },
          });
          activeSession = session;
          sendJson({ type: 'ready', mode: 'voice', model: 'gemini-4-live' });
        } else if (mode === 'translate') {
          const targetLang =
            typeof init.targetLanguageCode === 'string' && init.targetLanguageCode.trim()
              ? init.targetLanguageCode.trim().slice(0, 12)
              : 'en';

          const session = await clients.liveAi.live.connect({
            model: 'gemini-4-live-translate',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode: targetLang,
                echoTargetLanguage: false,
              },
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({ type: 'audio', audio: part.inlineData.data });
                  }
                }
              },
              onerror: (err: unknown) => {
                sendJson({
                  type: 'error',
                  error: err instanceof Error ? err.message : String(err),
                });
              },
              onclose: () => {
                if (!closed) sendJson({ type: 'status', status: 'closed' });
              },
            },
          });
          activeSession = session;
          sendJson({
            type: 'ready',
            mode: 'translate',
            model: 'gemini-4-live-translate',
            targetLanguageCode: targetLang,
          });
        } else {
          const session = await clients.liveAi.live.connect({
            model: 'gemini-3.5-transcribe-live',
            config: {
              responseModalities: [Modality.TEXT],
              inputAudioTranscription: {
                languageCodes: [],
              },
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.interimInputTranscription?.text) {
                  sendJson({
                    type: 'interimTranscript',
                    text: content.interimInputTranscription.text,
                  });
                }
                if (content?.inputTranscription?.text) {
                  sendJson({ type: 'transcript', text: content.inputTranscription.text });
                }
              },
              onerror: (err: unknown) => {
                sendJson({
                  type: 'error',
                  error: err instanceof Error ? err.message : String(err),
                });
              },
              onclose: () => {
                if (!closed) sendJson({ type: 'status', status: 'closed' });
              },
            },
          });
          activeSession = session;
          sendJson({ type: 'ready', mode: 'transcribe', model: 'gemini-3.5-transcribe-live' });
        }
      } catch (err) {
        sendJson({
          type: 'error',
          error: err instanceof Error ? err.message : String(err),
        });
      } finally {
        connecting = false;
      }
    };

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as LiveSessionInitMsg;
        if (msg.type === 'start') {
          void startLiveSession(msg);
          return;
        }
        if (msg.type === 'stop') {
          cleanupSession();
          sendJson({ type: 'status', status: 'stopped' });
          return;
        }
        if (typeof msg.audio === 'string' && msg.audio.length > 0 && activeSession) {
          activeSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      } catch (err) {
        sendJson({
          type: 'error',
          error: err instanceof Error ? err.message : String(err),
        });
      }
    });

    clientWs.on('close', () => {
      closed = true;
      cleanupSession();
    });

    clientWs.on('error', () => {
      closed = true;
      cleanupSession();
    });
  });

  return wss;
}

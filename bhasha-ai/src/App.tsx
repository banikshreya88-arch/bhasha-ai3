import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crown,
  User,
  Menu,
  Copy,
  RotateCcw,
  Volume2,
  Download,
  Home,
  Compass,
  BarChart3,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type {
  AssistantMode,
  Attachment,
  BottomTab,
  ChatSession,
  GeneratedImageItem,
  HealthStatus,
  MemoryItem,
  UserSettings,
} from './types';
import {
  loadChats,
  loadImages,
  loadMemories,
  loadSettings,
  saveChats,
  saveImages,
  saveMemories,
  saveSettings,
} from './lib/storage';
import { apiUrl, cloudClient } from './lib/cloudClient';
import { exportChatMarkdown } from './lib/exportChat';
import { speakText } from './lib/voiceFallback';
import { Sidebar } from './components/Sidebar';
import { HomeHero } from './components/HomeHero';
import { Composer } from './components/Composer';
import { MarkdownRenderer } from './components/MarkdownRenderer';
import { ImageStudio } from './components/ImageStudio';
import { VoicePanel } from './components/VoicePanel';
import { AuthModal, MoreModesModal, SettingsModal } from './components/Modals';

function isImagePrompt(text: string): boolean {
  if (/(explain|analy[sz]e|describe|what is in)\s+(this|the)\s+(pic|picture|image|photo)/i.test(text)) {
    return false;
  }
  return (
    /\b(make|create|generate|draw|paint|render|design|imagine|show)\b.*\b(pic|picture|image|photo|art|artwork|logo|poster|wallpaper|sketch|portrait|illustration)\b/i.test(
      text
    ) ||
    /\b(8k|photorealistic|shallow depth of field|cinematic color grading|bokeh|unreal engine)\b/i.test(text) ||
    /ছবি|আঁক|chobi|tasveer/i.test(text)
  );
}

export default function App() {
  const [chats, setChats] = useState<ChatSession[]>(() => loadChats());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mode, setMode] = useState<AssistantMode>('chat');
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [tab, setTab] = useState<BottomTab>('home');
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadMemories());
  const [images, setImages] = useState<GeneratedImageItem[]>(() => loadImages());
  const [imageOpen, setImageOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [chatImages, setChatImages] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);

  const activeChat = useMemo(() => chats.find((c) => c.id === activeId) ?? null, [chats, activeId]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
    saveSettings(settings);
  }, [settings]);

  useEffect(() => saveChats(chats), [chats]);
  useEffect(() => saveMemories(memories), [memories]);
  useEffect(() => saveImages(images), [images]);

  useEffect(() => {
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    fetch(apiUrl('/api/health'))
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setHealth(d as HealthStatus))
      .catch(() => {});
    cloudClient?.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
    const sub = cloudClient?.auth.onAuthStateChange((_ev, session) => {
      setUserEmail(session?.user?.email ?? null);
    });
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  async function sendMessage(overrideText?: string, targetChatId?: string) {
    const text = (overrideText ?? input).trim();
    if (!text && attachments.length === 0) return;
    if (!online) return;

    const userMsg = {
      id: crypto.randomUUID(),
      role: 'user' as const,
      content: text || 'Analyze the attached file.',
      createdAt: new Date().toISOString(),
      attachments: [...attachments],
    };
    const assistantId = crypto.randomUUID();
    const chatId = targetChatId ?? activeId ?? crypto.randomUUID();

    setChats((prev) => {
      const exists = prev.find((c) => c.id === chatId);
      if (!exists) {
        return [
          {
            id: chatId,
            title: text.slice(0, 38) || 'New Chat',
            mode,
            favorite: false,
            updatedAt: new Date().toISOString(),
            messages: [userMsg, { id: assistantId, role: 'assistant', content: '', createdAt: new Date().toISOString() }],
          },
          ...prev,
        ];
      }
      return prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              updatedAt: new Date().toISOString(),
              messages: [
                ...c.messages,
                userMsg,
                { id: assistantId, role: 'assistant', content: '', createdAt: new Date().toISOString() },
              ],
            }
          : c
      );
    });

    setActiveId(chatId);
    setTab('home');
    setInput('');
    setAttachments([]);
    setStreaming(true);

    if (attachments.length === 0 && isImagePrompt(text)) {
      try {
        const imgRes = await fetch(apiUrl('/api/image'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: text, aspectRatio: '1:1' }),
        });
        const imgData = (await imgRes.json()) as { dataUrl?: string; error?: string };
        if (!imgRes.ok || !imgData.dataUrl) throw new Error(imgData.error || 'Image generation failed.');
        setChatImages((prev) => ({ ...prev, [assistantId]: imgData.dataUrl! }));
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? { ...c, messages: c.messages.map((m) => (m.id === assistantId ? { ...m, content: 'Done.' } : m)) }
              : c
          )
        );
      } catch (err) {
        const msg = (err as Error).message || 'Image generation failed.';
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? { ...c, messages: c.messages.map((m) => (m.id === assistantId ? { ...m, content: `Error: ${msg}` } : m)) }
              : c
          )
        );
      } finally {
        setStreaming(false);
      }
      return;
    }

    const history = [...(chats.find((c) => c.id === chatId)?.messages ?? []), userMsg];
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(apiUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          useWebSearch: settings.useWebSearch,
          memories: settings.memoryEnabled ? memories.map((m) => m.content) : [],
          messages: history.map((m) => ({
            role: m.role,
            content: m.content,
            attachments: m.attachments?.map((a) => ({
              mimeType: a.mimeType,
              base64: a.base64,
              name: a.name,
            })),
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as { text?: string };
            if (parsed.text) {
              setChats((prev) =>
                prev.map((c) =>
                  c.id === chatId
                    ? {
                        ...c,
                        messages: c.messages.map((m) =>
                          m.id === assistantId ? { ...m, content: m.content + parsed.text } : m
                        ),
                      }
                    : c
                )
              );
            }
          } catch {
            // skip partial frame
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = (err as Error).message || 'Could not get a response.';
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === assistantId ? { ...m, content: `Error: ${msg}` } : m
                  ),
                }
              : c
          )
        );
      }
    } finally {
      setStreaming(false);
    }
  }

  function regenerateLast() {
    if (!activeChat) return;
    const lastUser = [...activeChat.messages].reverse().find((m) => m.role === 'user');
    if (lastUser) sendMessage(lastUser.content, activeChat.id);
  }

  const composerEl = (
    <Composer
      value={input}
      onChange={setInput}
      attachments={attachments}
      onAddAttachment={(a) => setAttachments((prev) => [...prev, a])}
      onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
      onClearAttachments={() => setAttachments([])}
      onSend={() => sendMessage()}
      onStop={() => abortRef.current?.abort()}
      onQuickMic={() => setVoiceOpen(true)}
      streaming={streaming}
      disabled={!online}
    />
  );

  const totalMessages = chats.reduce((sum, c) => sum + c.messages.length, 0);

  return (
    <div className="h-full flex overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        chats={chats}
        activeId={activeId}
        onlyFavorites={onlyFavorites}
        onToggleFavorites={() => setOnlyFavorites((v) => !v)}
        onSelect={(id) => {
          setActiveId(id);
          setTab('home');
        }}
        onNewChat={() => {
          setActiveId(null);
          setTab('home');
        }}
        onRename={(id, title) => setChats((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)))}
        onDelete={(id) => {
          setChats((prev) => prev.filter((c) => c.id !== id));
          if (activeId === id) setActiveId(null);
        }}
        onToggleStar={(id) =>
          setChats((prev) => prev.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c)))
        }
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden p-2 glass-card rounded-xl" aria-label="Menu">
              <Menu className="w-4 h-4" />
            </button>
            <img src="/icon.svg" alt="BHASHA AI" className="w-10 h-10 rounded-xl" />
            <div>
              <h1 className="text-lg font-extrabold leading-none">
                BHASHA{' '}
                <span className="bg-gradient-to-r from-sky-400 to-fuchsia-400 bg-clip-text text-transparent">AI</span>
              </h1>
              <p className="text-[11px] opacity-80">Your AI Companion ✨</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('status')}
              className="glass-card border-amber-400/50 rounded-full px-3 py-1.5 text-xs font-bold text-amber-300 flex items-center gap-1 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" /> Status
            </button>
            <button
              onClick={() => setAuthOpen(true)}
              className="glass-card w-9 h-9 rounded-full grid place-items-center cursor-pointer"
              aria-label="Account"
            >
              <User className="w-4 h-4" />
            </button>
          </div>
        </header>

        {!online && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-xs flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            Offline mode: cloud chat, image generation, and real-time voice are paused.
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 pb-4">
          {tab === 'discover' && (
            <div className="max-w-xl mx-auto space-y-2.5 py-2">
              <h2 className="text-base font-bold">Quick Starters</h2>
              {[
                'Build a focused 7-day exam study plan',
                'Write a clean streaming fetch hook with abort support',
                'Rewrite this message so it sounds warm and clear: Let us sync tomorrow.',
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => sendMessage(prompt)}
                  className="w-full text-left glass-card rounded-2xl p-3.5 text-sm hover:bg-white/10 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {tab === 'progress' && (
            <div className="max-w-xl mx-auto grid grid-cols-3 gap-2.5 py-2 text-center">
              <div className="glass-card rounded-2xl p-4">
                <p className="text-2xl font-extrabold">{chats.length}</p>
                <p className="text-xs opacity-75">Chats</p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-2xl font-extrabold">{totalMessages}</p>
                <p className="text-xs opacity-75">Messages</p>
              </div>
              <div className="glass-card rounded-2xl p-4">
                <p className="text-2xl font-extrabold">{images.length}</p>
                <p className="text-xs opacity-75">Images</p>
              </div>
            </div>
          )}

          {tab === 'status' && (
            <div className="max-w-xl mx-auto glass-card rounded-2xl p-4 space-y-2 text-xs">
              <h2 className="text-base font-bold">BHASHA AI System Status</h2>
              <p>Chat engine: {health?.configured.chatEngine ? 'Ready' : 'Needs server key'}</p>
              <p>Image renderer: {health?.configured.imageRenderer ? 'Ready' : 'Needs renderer keys'}</p>
              <p>Cloud sync: {health?.configured.cloudSync ? 'Ready' : 'Needs sync keys'}</p>
              <p>Live web search: {health?.configured.webSearch ? 'Ready' : 'Not configured'}</p>
              <p>Active modules: BHASHA Core, BHASHA Vision, BHASHA Studio, BHASHA Live</p>
            </div>
          )}

          {tab === 'home' && !activeChat && (
            <HomeHero
              displayName={settings.displayName || 'Friend'}
              composer={composerEl}
              onAction={(act) => {
                if (act === 'image') return setImageOpen(true);
                if (act === 'voice') return setVoiceOpen(true);
                if (act === 'more') return setMoreOpen(true);
                setMode(act);
              }}
              onQuick={(q) => {
                if (q === 'history' || q === 'all') setSidebarOpen(true);
                if (q === 'favorites') {
                  setOnlyFavorites(true);
                  setSidebarOpen(true);
                }
                if (q === 'settings') setSettingsOpen(true);
              }}
            />
          )}

          {tab === 'home' && activeChat && (
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="flex items-center justify-between text-xs opacity-80">
                <span>Mode: {mode}</span>
                <button
                  onClick={() => exportChatMarkdown(activeChat)}
                  className="inline-flex items-center gap-1 text-sky-300 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export .md
                </button>
              </div>

              {activeChat.messages.map((m) => (
                <div
                  key={m.id}
                  className={`glass-card rounded-2xl p-3.5 space-y-2 ${
                    m.role === 'user' ? 'ml-8 border-sky-400/40' : 'mr-4'
                  }`}
                >
                  {chatImages[m.id] && (
                    <div className="space-y-1.5">
                      <img src={chatImages[m.id]} alt="Generated" className="w-full max-w-sm rounded-xl" />
                      <a
                        href={chatImages[m.id]}
                        download={`bhasha-${m.id.slice(0, 6)}.png`}
                        className="inline-flex items-center gap-1 text-xs text-sky-300"
                      >
                        <Download className="w-3.5 h-3.5" /> Download image
                      </a>
                    </div>
                  )}
                  <MarkdownRenderer text={m.content || (streaming ? '...' : '')} />
                  {m.role === 'assistant' && m.content && (
                    <div className="flex items-center gap-3 text-xs opacity-75">
                      <button
                        onClick={() => navigator.clipboard?.writeText(m.content)}
                        className="inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                      <button onClick={regenerateLast} className="inline-flex items-center gap-1 cursor-pointer">
                        <RotateCcw className="w-3.5 h-3.5" /> Regenerate
                      </button>
                      <button
                        onClick={() => speakText(m.content)}
                        className="inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Listen
                      </button>
                    </div>
                  )}
                </div>
              ))}

              <div className="pt-2 sticky bottom-0">{composerEl}</div>
            </div>
          )}
        </main>

        <nav className="glass-card border-t px-2 py-2 grid grid-cols-4 text-[11px]">
          {[
            { id: 'home' as const, label: 'Home', icon: <Home className="w-4 h-4" /> },
            { id: 'discover' as const, label: 'Discover', icon: <Compass className="w-4 h-4" /> },
            { id: 'progress' as const, label: 'Progress', icon: <BarChart3 className="w-4 h-4" /> },
            { id: 'status' as const, label: 'Status', icon: <ShieldCheck className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-1 py-1 cursor-pointer ${
                tab === item.id ? 'text-sky-400 font-bold' : 'opacity-70'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      <ImageStudio
        open={imageOpen}
        onClose={() => setImageOpen(false)}
        history={images}
        onSave={(item) => setImages((prev) => [item, ...prev])}
      />
      <VoicePanel
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onSendTranscript={(text) => sendMessage(text)}
      />
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={setSettings}
        memories={memories}
        onAddMemory={(content) =>
          setMemories((prev) => [{ id: crypto.randomUUID(), content, createdAt: new Date().toISOString() }, ...prev])
        }
        onDeleteMemory={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
      />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} userEmail={userEmail} />
      <MoreModesModal open={moreOpen} onClose={() => setMoreOpen(false)} onPick={(m) => setMode(m)} />
    </div>
  );
}

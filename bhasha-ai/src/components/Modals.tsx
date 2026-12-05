import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { AssistantMode, MemoryItem, UserSettings } from '../types';
import { cloudClient } from '../lib/cloudClient';

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
  memories,
  onAddMemory,
  onDeleteMemory,
}: {
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onChange: (next: UserSettings) => void;
  memories: MemoryItem[];
  onAddMemory: (text: string) => void;
  onDeleteMemory: (id: string) => void;
}) {
  const [memInput, setMemInput] = useState('');
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <div className="glass-card rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto p-5 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Settings & Memory</h2>
          <button onClick={onClose} aria-label="Close Settings">
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-xs opacity-75">Display name</span>
          <input
            value={settings.displayName}
            onChange={(e) => onChange({ ...settings, displayName: e.target.value })}
            className="w-full glass-card rounded-xl px-3 py-2 outline-none"
          />
        </label>

        <button
          onClick={() => onChange({ ...settings, theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          className="w-full glass-card rounded-xl py-2 font-medium cursor-pointer"
        >
          Theme: {settings.theme === 'dark' ? 'Cosmic Dark' : 'Light'}
        </button>

        <label className="flex items-center justify-between glass-card rounded-xl p-3 cursor-pointer">
          <span>Use saved memories in chat</span>
          <input
            type="checkbox"
            checked={settings.memoryEnabled}
            onChange={(e) => onChange({ ...settings, memoryEnabled: e.target.checked })}
          />
        </label>

        <label className="flex items-center justify-between glass-card rounded-xl p-3 cursor-pointer">
          <span>Enable live web search (requires search key)</span>
          <input
            type="checkbox"
            checked={settings.useWebSearch}
            onChange={(e) => onChange({ ...settings, useWebSearch: e.target.checked })}
          />
        </label>

        <div className="space-y-2">
          <p className="font-semibold text-xs">Saved Memories</p>
          <div className="flex gap-2">
            <input
              value={memInput}
              onChange={(e) => setMemInput(e.target.value)}
              placeholder="Example: Keep code explanations brief"
              className="flex-1 glass-card rounded-xl px-3 py-2 text-xs outline-none"
            />
            <button
              onClick={() => {
                if (!memInput.trim()) return;
                onAddMemory(memInput.trim());
                setMemInput('');
              }}
              className="px-4 rounded-xl bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
          {memories.map((m) => (
            <div key={m.id} className="glass-card rounded-xl px-3 py-2 flex items-center justify-between text-xs">
              <span>{m.content}</span>
              <button onClick={() => onDeleteMemory(m.id)} aria-label="Delete memory" className="text-rose-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuthModal({
  open,
  onClose,
  userEmail,
}: {
  open: boolean;
  onClose: () => void;
  userEmail: string | null;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  if (!open) return null;

  async function signIn(isSignUp: boolean) {
    if (!cloudClient) {
      setMsg('Cloud account sync is not configured yet.');
      return;
    }
    const { error } = isSignUp
      ? await cloudClient.auth.signUp({ email, password })
      : await cloudClient.auth.signInWithPassword({ email, password });
    setMsg(error ? error.message : isSignUp ? 'Verification email sent.' : 'Signed in.');
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <div className="glass-card rounded-3xl max-w-sm w-full p-5 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Account & Profile</h2>
          <button onClick={onClose} aria-label="Close Account">
            <X className="w-5 h-5" />
          </button>
        </div>

        {userEmail ? (
          <div className="space-y-3">
            <p className="text-xs">Signed in: {userEmail}</p>
            <button
              onClick={() => cloudClient?.auth.signOut()}
              className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              Sign out
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full glass-card rounded-xl px-3 py-2 text-xs outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full glass-card rounded-xl px-3 py-2 text-xs outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => signIn(false)}
                className="py-2 rounded-xl bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
              >
                Login
              </button>
              <button
                onClick={() => signIn(true)}
                className="py-2 rounded-xl glass-card text-xs font-semibold cursor-pointer"
              >
                Register
              </button>
            </div>
          </div>
        )}
        {msg && <p className="text-xs text-sky-300">{msg}</p>}
      </div>
    </div>
  );
}

export function MoreModesModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (mode: AssistantMode) => void;
}) {
  if (!open) return null;
  const items: Array<{ mode: AssistantMode; label: string; desc: string }> = [
    { mode: 'document', label: 'PDF & Doc Analysis', desc: 'Inspect images, PDFs, and notes' },
    { mode: 'math', label: 'Math Assistant', desc: 'Step-by-step problem solving' },
    { mode: 'translate', label: 'Translation', desc: 'Natural phrasing across languages' },
    { mode: 'summarize', label: 'Summarization', desc: 'Key points without filler' },
    { mode: 'research', label: 'Research Mode', desc: 'Structured breakdown and optional web search' },
  ];
  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <div className="glass-card rounded-3xl max-w-md w-full p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">More Modes</h2>
          <button onClick={onClose} aria-label="Close Modes">
            <X className="w-5 h-5" />
          </button>
        </div>
        {items.map((item) => (
          <button
            key={item.mode}
            onClick={() => {
              onPick(item.mode);
              onClose();
            }}
            className="w-full text-left glass-card rounded-2xl p-3 hover:bg-white/10 cursor-pointer"
          >
            <p className="text-sm font-bold">{item.label}</p>
            <p className="text-xs opacity-75">{item.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

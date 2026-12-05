import type { ChatSession, GeneratedImageItem, MemoryItem, UserSettings } from '../types';

const CHATS_KEY = 'bhasha_chats_v1';
const MEMORIES_KEY = 'bhasha_memories_v1';
const IMAGES_KEY = 'bhasha_images_v1';
const SETTINGS_KEY = 'bhasha_settings_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  displayName: 'বন্ধু',
  theme: 'dark',
  language: 'bn',
  memoryEnabled: true,
  useWebSearch: false,
  preferredVoice: '',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const loadChats = () => loadJson<ChatSession[]>(CHATS_KEY, []);
export const saveChats = (chats: ChatSession[]) => localStorage.setItem(CHATS_KEY, JSON.stringify(chats));

export const loadMemories = () => loadJson<MemoryItem[]>(MEMORIES_KEY, []);
export const saveMemories = (items: MemoryItem[]) => localStorage.setItem(MEMORIES_KEY, JSON.stringify(items));

export const loadImages = () => loadJson<GeneratedImageItem[]>(IMAGES_KEY, []);
export const saveImages = (items: GeneratedImageItem[]) =>
  localStorage.setItem(IMAGES_KEY, JSON.stringify(items.slice(0, 20)));

export const loadSettings = () => ({ ...DEFAULT_SETTINGS, ...loadJson<Partial<UserSettings>>(SETTINGS_KEY, {}) });
export const saveSettings = (s: UserSettings) => localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));

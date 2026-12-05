export type AssistantMode =
  | 'chat'
  | 'code'
  | 'study'
  | 'math'
  | 'translate'
  | 'summarize'
  | 'document'
  | 'research';

export type BottomTab = 'home' | 'discover' | 'progress' | 'status';

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  base64: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  attachments?: Attachment[];
}

export interface ChatSession {
  id: string;
  title: string;
  mode: AssistantMode;
  favorite: boolean;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  content: string;
  createdAt: string;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  refinedPrompt?: string;
  aspectRatio: string;
  dataUrl: string;
  engine: string;
  createdAt: string;
}

export interface UserSettings {
  displayName: string;
  theme: 'dark' | 'light';
  memoryEnabled: boolean;
  useWebSearch: boolean;
  preferredVoice: string;
}

export interface HealthStatus {
  ok: boolean;
  configured: {
    chatEngine: boolean;
    cloudSync: boolean;
    webSearch: boolean;
    imageRenderer: boolean;
  };
  engines: {
    chat: string;
    vision: string;
    image: string;
    voice: string;
  };
}

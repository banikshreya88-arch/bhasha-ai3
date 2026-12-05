import { useRef, useState } from 'react';
import { ImagePlus, Mic, Send, Square, X } from 'lucide-react';
import type { Attachment } from '../types';
import { prepareAttachment } from '../lib/imageUtils';

interface Props {
  value: string;
  onChange: (v: string) => void;
  attachments: Attachment[];
  onAddAttachment: (att: Attachment) => void;
  onRemoveAttachment: (id: string) => void;
  onClearAttachments: () => void;
  onSend: () => void;
  onStop: () => void;
  onQuickMic: () => void;
  streaming: boolean;
  disabled?: boolean;
}

export function Composer({
  value,
  onChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  onClearAttachments,
  onSend,
  onStop,
  onQuickMic,
  streaming,
  disabled,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    for (const file of Array.from(files).slice(0, 4)) {
      const att = await prepareAttachment(file, setProgress);
      onAddAttachment(att);
    }
    setTimeout(() => setProgress(null), 250);
  }

  return (
    <div className="space-y-2">
      {progress !== null && (
        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-sky-400 transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {attachments.map((att) => (
            <div key={att.id} className="glass-card rounded-xl px-2.5 py-1.5 flex items-center gap-2 text-xs">
              {att.previewUrl && (
                <img src={att.previewUrl} alt={att.name} className="w-8 h-8 rounded-lg object-cover" />
              )}
              <span className="max-w-28 truncate">{att.name}</span>
              <button onClick={() => onRemoveAttachment(att.id)} aria-label="Remove attachment">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          <button onClick={onClearAttachments} className="text-xs text-rose-300 underline cursor-pointer">
            সব ছবি/ফাইল মুছুন
          </button>
        </div>
      )}

      <div className="glass-card composer-glow rounded-full px-3 py-2 flex items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          multiple
          accept="image/*,.pdf,.txt,.md,.json,.csv"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
          aria-label="Attach images or files"
        >
          <ImagePlus className="w-5 h-5 text-sky-300" />
        </button>

        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (!streaming) onSend();
            }
          }}
          placeholder="Ask anything... বাংলা বা English-এ লিখুন"
          className="flex-1 bg-transparent text-sm outline-none placeholder:opacity-65"
        />

        <button
          type="button"
          onClick={onQuickMic}
          className="p-2 rounded-full hover:bg-white/10 cursor-pointer"
          aria-label="Voice input"
        >
          <Mic className="w-5 h-5 text-fuchsia-300" />
        </button>

        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            className="w-10 h-10 rounded-full bg-rose-600 text-white grid place-items-center cursor-pointer"
            aria-label="Stop generation"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || (!value.trim() && attachments.length === 0)}
            onClick={onSend}
            className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-600 text-white grid place-items-center disabled:opacity-40 cursor-pointer"
            aria-label="Send message"
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

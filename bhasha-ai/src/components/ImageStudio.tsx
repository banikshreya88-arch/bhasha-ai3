import { useState } from 'react';
import { Download, Loader2, Sparkles, X } from 'lucide-react';
import type { GeneratedImageItem } from '../types';
import { apiUrl } from '../lib/cloudClient';

interface Props {
  open: boolean;
  onClose: () => void;
  history: GeneratedImageItem[];
  onSave: (item: GeneratedImageItem) => void;
}

const RATIOS = ['1:1', '16:9', '9:16', '4:3', '3:4'];

export function ImageStudio({ open, onClose, history, onSave }: Props) {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function generate() {
    if (!prompt.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(apiUrl('/api/image'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio }),
      });
      const data = (await res.json()) as {
        dataUrl?: string;
        refinedPrompt?: string;
        engine?: string;
        error?: string;
      };
      if (!res.ok || !data.dataUrl) {
        setError(data.error || 'Image generation failed.');
        return;
      }
      onSave({
        id: crypto.randomUUID(),
        prompt,
        refinedPrompt: data.refinedPrompt,
        aspectRatio,
        dataUrl: data.dataUrl,
        engine: data.engine || 'BHASHA Studio',
        createdAt: new Date().toISOString(),
      });
      setPrompt('');
    } catch {
      setError('Could not reach the image server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <div className="glass-card rounded-3xl max-w-lg w-full max-h-[88vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-300" /> Image Studio
          </h2>
          <button onClick={onClose} aria-label="Close Image Studio">
            <X className="w-5 h-5" />
          </button>
        </div>

        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe the image in any language..."
          className="w-full glass-card rounded-2xl p-3 text-sm outline-none"
        />

        <div className="flex flex-wrap gap-2">
          {RATIOS.map((r) => (
            <button
              key={r}
              onClick={() => setAspectRatio(r)}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                aspectRatio === r ? 'bg-indigo-500 text-white' : 'glass-card'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <button
          disabled={loading || !prompt.trim()}
          onClick={generate}
          className="w-full py-2.5 rounded-full bg-gradient-to-r from-sky-500 to-purple-600 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {loading ? 'Creating image...' : 'Generate Image'}
        </button>

        {error && <p className="text-xs text-amber-300 bg-amber-500/10 p-3 rounded-xl">{error}</p>}

        <div className="grid grid-cols-2 gap-3">
          {history.map((item) => (
            <div key={item.id} className="glass-card rounded-2xl p-2 space-y-1.5">
              <img src={item.dataUrl} alt={item.prompt} className="w-full rounded-xl object-cover" />
              <p className="text-[11px] line-clamp-2 opacity-80">{item.prompt}</p>
              <a
                href={item.dataUrl}
                download={`bhasha-${item.id.slice(0, 6)}.png`}
                className="inline-flex items-center gap-1 text-[11px] text-sky-300"
              >
                <Download className="w-3 h-3" /> Download ({item.aspectRatio})
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

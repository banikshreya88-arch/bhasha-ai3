import { useState } from 'react';
import { Plus, Star, Trash2, Pencil, Check, X, MessageSquare } from 'lucide-react';
import type { ChatSession } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  chats: ChatSession[];
  activeId: string | null;
  onlyFavorites: boolean;
  onToggleFavorites: () => void;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onToggleStar: (id: string) => void;
}

export function Sidebar({
  open,
  onClose,
  chats,
  activeId,
  onlyFavorites,
  onToggleFavorites,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onToggleStar,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const list = onlyFavorites ? chats.filter((c) => c.favorite) : chats;

  return (
    <aside
      className={`${
        open ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      } fixed md:static inset-y-0 left-0 z-40 w-72 transition-transform glass-card flex flex-col p-3 gap-3`}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onNewChat}
          className="flex-1 flex items-center justify-center gap-2 rounded-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-r from-blue-500 to-purple-600 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> নতুন চ্যাট
        </button>
        <button onClick={onClose} className="md:hidden p-2 rounded-lg" aria-label="Close sidebar">
          <X className="w-4 h-4" />
        </button>
      </div>

      <button
        onClick={onToggleFavorites}
        className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
          onlyFavorites ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40' : 'opacity-80'
        }`}
      >
        <Star className="w-3.5 h-3.5" /> {onlyFavorites ? 'শুধু Favorites দেখানো হচ্ছে' : 'Favorites ফিল্টার'}
      </button>

      <div className="flex-1 overflow-y-auto space-y-1.5">
        {list.length === 0 ? (
          <p className="text-xs opacity-65 px-2 py-4">কোনো সেভ করা চ্যাট নেই।</p>
        ) : (
          list.map((chat) => (
            <div
              key={chat.id}
              className={`group flex items-center gap-2 px-2.5 py-2 rounded-xl text-sm ${
                chat.id === activeId ? 'bg-indigo-500/25 border border-indigo-400/40' : 'hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-75" />
              {editingId === chat.id ? (
                <div className="flex-1 flex items-center gap-1">
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="w-full bg-transparent border-b border-sky-400 text-xs outline-none"
                  />
                  <button
                    onClick={() => {
                      if (draftTitle.trim()) onRename(chat.id, draftTitle.trim());
                      setEditingId(null);
                    }}
                    aria-label="Save title"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    onSelect(chat.id);
                    onClose();
                  }}
                  className="flex-1 text-left truncate cursor-pointer"
                >
                  {chat.title}
                </button>
              )}

              <button onClick={() => onToggleStar(chat.id)} aria-label="Favorite chat" className="opacity-75">
                <Star className={`w-3.5 h-3.5 ${chat.favorite ? 'fill-amber-400 text-amber-400' : ''}`} />
              </button>
              <button
                onClick={() => {
                  setEditingId(chat.id);
                  setDraftTitle(chat.title);
                }}
                aria-label="Rename chat"
                className="opacity-75"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => onDelete(chat.id)} aria-label="Delete chat" className="opacity-75 text-rose-400">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

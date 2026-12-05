import type { ReactNode } from 'react';
import {
  MessageCircle,
  Image as ImageIcon,
  Mic,
  Code2,
  GraduationCap,
  LayoutGrid,
  History,
  Star,
  Settings,
  ChevronRight,
  Zap,
} from 'lucide-react';

interface Props {
  displayName: string;
  language: 'bn' | 'en';
  composer: ReactNode;
  onAction: (action: 'chat' | 'image' | 'voice' | 'code' | 'study' | 'more') => void;
  onQuick: (target: 'history' | 'favorites' | 'settings' | 'all') => void;
}

export function HomeHero({ displayName, language, composer, onAction, onQuick }: Props) {
  const welcome =
    language === 'bn'
      ? 'বাংলা, English বা যেকোনো ভাষায় বলুন—লেখা, ছবি ও ভয়েস সব একসাথে।'
      : 'Think, create, and speak across Bengali, English & more.';

  const tiles: Array<{
    id: 'chat' | 'image' | 'voice' | 'code' | 'study' | 'more';
    title: string;
    sub: string;
    icon: ReactNode;
    tint: string;
  }> = [
    {
      id: 'chat',
      title: 'Chat',
      sub: 'Ask & Learn',
      icon: <MessageCircle className="w-6 h-6 text-sky-400" />,
      tint: 'from-blue-600/30 to-indigo-900/30',
    },
    {
      id: 'image',
      title: 'Image Gen',
      sub: 'Create Images',
      icon: <ImageIcon className="w-6 h-6 text-emerald-300" />,
      tint: 'from-teal-600/25 to-slate-900/30',
    },
    {
      id: 'voice',
      title: 'Voice AI',
      sub: 'Talk Freely',
      icon: <Mic className="w-6 h-6 text-fuchsia-400" />,
      tint: 'from-purple-600/30 to-indigo-950/30',
    },
    {
      id: 'code',
      title: 'Code',
      sub: 'Build & Fix',
      icon: <Code2 className="w-6 h-6 text-amber-400" />,
      tint: 'from-amber-700/25 to-slate-950/30',
    },
    {
      id: 'study',
      title: 'Study',
      sub: 'Learn Better',
      icon: <GraduationCap className="w-6 h-6 text-cyan-300" />,
      tint: 'from-cyan-700/25 to-slate-950/30',
    },
    {
      id: 'more',
      title: 'More',
      sub: 'Explore More',
      icon: <LayoutGrid className="w-6 h-6 text-violet-300" />,
      tint: 'from-violet-700/30 to-slate-950/30',
    },
  ];

  return (
    <div className="max-w-xl mx-auto w-full space-y-4 py-2">
      <div className="grid grid-cols-12 items-center gap-2">
        <img src="/bhasha-mascot.svg" alt="BHASHA AI companion" className="col-span-7 w-full h-auto" />
        <div className="col-span-5 glass-card rounded-2xl p-3 text-left shadow-lg">
          <p className="text-sm font-bold">
            {language === 'bn' ? 'নমস্কার,' : 'Hello,'}{' '}
            <span className="text-sky-400">{displayName}!</span>
          </p>
          <p className="text-xs mt-1 leading-relaxed opacity-90">{welcome}</p>
        </div>
      </div>

      {composer}

      <div className="grid grid-cols-3 gap-2.5">
        {tiles.map((t) => (
          <button
            key={t.id}
            onClick={() => onAction(t.id)}
            className={`glass-card bg-gradient-to-b ${t.tint} rounded-2xl p-3 flex flex-col items-center text-center gap-1 hover:scale-[1.01] transition cursor-pointer`}
          >
            {t.icon}
            <span className="text-sm font-bold flex items-center gap-0.5">
              {t.title} <ChevronRight className="w-3.5 h-3.5 opacity-60" />
            </span>
            <span className="text-[11px] opacity-75">{t.sub}</span>
          </button>
        ))}
      </div>

      <div className="glass-card rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" /> Quick Access
          </span>
          <button onClick={() => onQuick('all')} className="text-sky-300 cursor-pointer">
            See All →
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => onQuick('history')}
            className="glass-card rounded-full py-2 px-2 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-sky-400" /> Chat History
          </button>
          <button
            onClick={() => onQuick('favorites')}
            className="glass-card rounded-full py-2 px-2 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Star className="w-3.5 h-3.5 text-amber-400" /> Favorites
          </button>
          <button
            onClick={() => onQuick('settings')}
            className="glass-card rounded-full py-2 px-2 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-slate-300" /> Settings
          </button>
        </div>
      </div>
    </div>
  );
}

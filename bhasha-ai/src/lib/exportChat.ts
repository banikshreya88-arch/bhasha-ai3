import type { ChatSession } from '../types';

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportChatMarkdown(chat: ChatSession) {
  const md = [
    `# ${chat.title}`,
    '',
    ...chat.messages.map((m) => `## ${m.role === 'user' ? 'You' : 'BHASHA AI'}\n\n${m.content}\n`),
  ].join('\n');
  download(`${chat.title.slice(0, 40).replace(/[^a-z0-9-_]+/gi, '-') || 'chat'}.md`, md, 'text/markdown');
}

export function exportChatJson(chat: ChatSession) {
  download(
    `${chat.title.slice(0, 40).replace(/[^a-z0-9-_]+/gi, '-') || 'chat'}.json`,
    JSON.stringify(chat, null, 2),
    'application/json'
  );
}

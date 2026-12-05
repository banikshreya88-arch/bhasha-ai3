import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';

marked.setOptions({ breaks: true, gfm: true });

export function MarkdownRenderer({ text }: { text: string }) {
  const html = useMemo(() => {
    const raw = marked.parse(text || '') as string;
    const clean = DOMPurify.sanitize(raw);
    const div = document.createElement('div');
    div.innerHTML = clean;
    div.querySelectorAll('pre code').forEach((el) => {
      hljs.highlightElement(el as HTMLElement);
    });
    return div.innerHTML;
  }, [text]);

  return <div className="markdown-body text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} />;
}

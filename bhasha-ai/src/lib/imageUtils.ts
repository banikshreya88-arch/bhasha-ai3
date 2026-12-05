import type { Attachment } from '../types';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('File read failed'));
    reader.readAsDataURL(file);
  });
}

export async function prepareAttachment(
  file: File,
  onProgress?: (pct: number) => void
): Promise<Attachment> {
  onProgress?.(20);
  const rawUrl = await readAsDataUrl(file);
  onProgress?.(60);

  if (file.type.startsWith('image/') && file.type !== 'image/svg+xml') {
    const img = new Image();
    img.src = rawUrl;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Invalid image'));
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
    onProgress?.(100);
    return {
      id: crypto.randomUUID(),
      name: file.name,
      mimeType: 'image/jpeg',
      base64: compressedUrl.split(',')[1] || '',
      previewUrl: compressedUrl,
    };
  }

  onProgress?.(100);
  return {
    id: crypto.randomUUID(),
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    base64: rawUrl.split(',')[1] || '',
  };
}

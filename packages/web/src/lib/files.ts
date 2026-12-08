// Utilitaires navigateur : téléchargement, copie, lecture sécurisée des fichiers importés.
export const MAX_HTML_BYTES = 2 * 1024 * 1024;

export function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** Lecture stricte d'un fichier HTML : extension, taille, encodage UTF-8, absence de contenu binaire. */
export async function readHtmlFile(file: File): Promise<string> {
  if (!/\.(html?|xhtml)$/i.test(file.name)) throw new Error('Seuls les fichiers .html ou .htm sont acceptés.');
  if (file.size > MAX_HTML_BYTES) throw new Error(`Le fichier dépasse la taille maximale de ${MAX_HTML_BYTES / 1024 / 1024} Mo.`);
  const buf = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    throw new Error("Le fichier n'est pas encodé en UTF-8. Enregistrez-le en UTF-8 puis réessayez.");
  }
  if (text.includes('\u0000')) throw new Error('Le fichier semble binaire : ce n’est pas un fichier HTML valide.');
  return text.replace(/^﻿/, '');
}

export const slug = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60) || 'contenu';

export const formatDate = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

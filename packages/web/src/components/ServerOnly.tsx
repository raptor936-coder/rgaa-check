// Écran affiché dans la version statique (GitHub Pages) à la place des analyses qui demandent un serveur.
import { Notice } from './ui.tsx';

export function ServerOnly({ title }: { title: string }) {
  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-2xl font-bold text-bleu">{title}</h1>
      <Notice tone="info" title="Disponible avec une installation de l’outil">
        Cette analyse charge les pages dans un navigateur côté serveur : elle n’est pas disponible dans la version en ligne, qui fonctionne entièrement dans votre navigateur. Installez l’outil sur
        votre poste ou votre serveur (
        <a href="https://github.com/raptor936-coder/rgaa-check#readme" className="text-bleu underline">
          instructions sur GitHub
        </a>
        ) pour l’utiliser, ou{' '}
        <a href="#/html" className="text-bleu underline">
          analysez du code HTML
        </a>
        .
      </Notice>
    </div>
  );
}

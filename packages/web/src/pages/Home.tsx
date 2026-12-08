import { STATIC } from '../lib/mode.ts';

export function Home() {
  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-fond border border-bord p-6 sm:p-10">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-bleu">RGAA Check</h1>
        <p className="mt-3 max-w-3xl text-lg">
          Contrôlez l’accessibilité de vos contenus avant publication. L’outil applique des contrôles automatisés rattachés au RGAA 4.1.2, liste les points à vérifier vous-même et
          propose des corrections prudentes du code HTML, sans jamais modifier votre version d’origine.
        </p>
        <div className={`mt-6 grid gap-4 max-w-5xl ${STATIC ? 'sm:grid-cols-1 max-w-md' : 'sm:grid-cols-3'}`}>
          <a href="#/html" className="card p-5 no-underline hover:border-bleu hover:shadow-md block">
            <span className="block text-xl font-bold text-bleu">Analyser du HTML</span>
            <span className="block mt-1">Collez le code source d’un contenu CKEditor (bouton « Source ») ou chargez un fichier .html.</span>
          </a>
          {!STATIC && (
          <>
          <a href="#/url" className="card p-5 no-underline hover:border-bleu hover:shadow-md block">
            <span className="block text-xl font-bold text-bleu">Analyser une URL</span>
            <span className="block mt-1">Saisissez l’adresse d’une page publique : elle est chargée par un navigateur sur le serveur puis analysée.</span>
          </a>
          <a href="#/site" className="card p-5 no-underline hover:border-bleu hover:shadow-md block">
            <span className="block text-xl font-bold text-bleu">Analyser un site</span>
            <span className="block mt-1">Analysez plusieurs pages en une fois (plan du site, liens d’une page ou liste d’adresses) et obtenez un rapport consolidé.</span>
          </a>
          </>
          )}
        </div>
      </section>
      <section className="grid gap-6 md:grid-cols-3">
        <div>
          <h2 className="text-lg font-bold text-bleu">Ce que fait l’outil</h2>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>Contrôles automatiques axe-core et règles adaptées à Drupal</li>
            <li>Rattachement aux critères RGAA et niveau de confiance</li>
            <li>Corrections conservatrices, à accepter une par une</li>
            <li>Rapport exportable (HTML, JSON, PDF)</li>
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-bold text-bleu">Ce qu’il ne fait pas</h2>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            <li>Il ne délivre pas d’attestation de conformité RGAA</li>
            <li>Il n’invente pas de textes alternatifs</li>
            <li>Il ne change pas les couleurs de marque sans votre validation</li>
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-bold text-bleu">Confidentialité</h2>
          <p className="mt-2">
            L’analyse du HTML se fait entièrement dans votre navigateur. L’historique est conservé sur ce poste uniquement et peut être supprimé à tout moment.
          </p>
        </div>
      </section>
    </div>
  );
}

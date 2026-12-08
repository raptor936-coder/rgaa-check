// Liste des services de mesure d'audience et de publicité bloqués pendant l'analyse d'URL.
import { describe, expect, it } from 'vitest';
import { isTracker } from '../src/trackers.ts';

describe('blocage de la mesure d’audience et de la publicité', () => {
  it('bloque les services rencontrés sur www.esiee-it.fr et les plus courants', () => {
    for (const u of [
      'https://www.googletagmanager.com/gtag/js?id=G-XXXX',
      'https://www.google-analytics.com/g/collect?v=2',
      'https://ad.doubleclick.net/activity;src=1',
      'https://cdn.matomo.cloud/cciparisidf.matomo.cloud/matomo.js',
      'https://cciparisidf.matomo.cloud/matomo.php?idsite=1',
      'https://rdrect-fra1.mkt.dynamics.com/t/x',
      'https://mobile.events.data.microsoft.com/OneCollector/1.0/',
      'https://www.google.com/pagead/1p-user-list/123',
      'https://connect.facebook.net/fr_FR/fbevents.js',
      'https://www.facebook.com/tr?id=1&ev=PageView',
      'https://static.hotjar.com/c/hotjar-1.js',
      'https://www.exemple.fr/sites/all/libraries/matomo.js',
    ])
      expect(isTracker(u), u).toBe(true);
  });

  it('ne bloque pas ce qui fait partie de la page vue par l’utilisateur', () => {
    for (const u of [
      'https://www.esiee-it.fr/fr',
      'https://www.esiee-it.fr/core/misc/drupal.js',
      'https://kit-pro.fontawesome.com/releases/v6/css/pro.min.css',
      'https://fonts.googleapis.com/css2?family=Roboto',
      'https://fonts.gstatic.com/s/roboto/v30/a.woff2',
      'https://code.jquery.com/jquery-3.7.1.min.js',
      'https://www.google.com/recaptcha/api.js',
      'https://www.youtube.com/embed/abc',
      'https://static.addtoany.com/menu/page.js',
      'https://www.facebook.com/esiee.it',
      'https://tarteaucitron.io/load.js',
      'https://notmatomo.cloud.example.fr/x',
    ])
      expect(isTracker(u), u).toBe(false);
  });
});

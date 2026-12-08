/* Script exécuté DANS le document analysé (iframe sandbox ou page chargée par Playwright),
 * après axe-core. Il lance axe et renvoie des résultats sérialisables, chaque élément étant
 * repéré par sa position dans la liste ordonnée des éléments de la racine analysée : cela
 * permet de retrouver l'élément correspondant dans le code source analysé par parse5. */
(function () {
  function pickData(n) {
    var d = {};
    [].concat(n.any || [], n.all || [], n.none || []).forEach(function (c) {
      if (c.data && typeof c.data === 'object') {
        for (var k in c.data) {
          var v = c.data[k];
          if (v == null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') d[k] = v;
        }
      } else if (c.data != null && typeof c.data !== 'function') d[c.id] = String(c.data);
      if (c.message) d['message:' + c.id] = c.message;
    });
    return d;
  }

  window.__rgaaRun = async function (opts) {
    var root = opts.root === 'body' ? document.body : document.documentElement;
    var list = Array.prototype.filter.call(root.getElementsByTagName('*'), function (e) {
      return !e.hasAttribute('data-rgaa-internal');
    });
    var index = new Map();
    list.forEach(function (e, i) { index.set(e, i); });
    if (opts.locale) axe.configure({ locale: opts.locale });
    var rules = {};
    (opts.disableRules || []).forEach(function (id) { rules[id] = { enabled: false }; });
    var context = { exclude: [['[data-rgaa-internal]']] };
    if (opts.root === 'body') context.include = [['body']];
    var res = await axe.run(context, {
      rules: rules,
      resultTypes: ['violations', 'incomplete'],
      elementRef: true,
      selectors: true,
      ancestry: false,
      xpath: false,
      iframes: false,
    });
    function mapRule(r, withNodes) {
      return {
        id: r.id, impact: r.impact, tags: r.tags, help: r.help, description: r.description, helpUrl: r.helpUrl,
        nodes: withNodes ? r.nodes.map(function (n) {
          var idx = null;
          if (n.element) idx = n.element === root ? -1 : (index.has(n.element) ? index.get(n.element) : null);
          return {
            index: idx,
            target: (n.target || []).map(String),
            html: String(n.html || '').slice(0, 600),
            failureSummary: n.failureSummary,
            impact: n.impact,
            data: pickData(n),
          };
        }) : [],
      };
    }
    return {
      axeVersion: axe.version,
      violations: res.violations.map(function (r) { return mapRule(r, true); }),
      incomplete: res.incomplete.map(function (r) { return mapRule(r, true); }),
      passes: res.passes.map(function (r) { return mapRule(r, false); }),
      inapplicable: res.inapplicable.map(function (r) { return mapRule(r, false); }),
      tagSequence: list.map(function (e) { return e.localName; }),
      title: document.title,
      lang: document.documentElement.getAttribute('lang') || '',
    };
  };

  /* Page dédiée /sandbox/frame.html : le parent envoie UNE fois le document à analyser (sans script).
   * Il est construit avec DOMParser (aucun script n'y est exécutable) puis substitué au document
   * courant ; axe-core, déjà chargé, reste disponible. */
  function loadDocument(html) {
    var parsed = new DOMParser().parseFromString(html, 'text/html');
    document.replaceChild(document.adoptNode(parsed.documentElement), document.documentElement);
    // Laisse le temps au rendu (styles, images data:) avant de mesurer visibilité et contrastes.
    var imgs = Array.prototype.slice.call(document.images);
    var pending = imgs.filter(function (i) { return !i.complete; }).map(function (i) {
      return new Promise(function (r) { i.addEventListener('load', r); i.addEventListener('error', r); });
    });
    var frames = new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); });
    var timeout = new Promise(function (r) { setTimeout(r, 1500); });
    return Promise.race([Promise.all(pending.concat([frames, document.fonts ? document.fonts.ready : null])), timeout]);
  }

  if (window.parent && window.parent !== window) {
    var started = false;
    window.addEventListener('message', function (e) {
      if (started || e.source !== window.parent || !e.data || e.data.type !== 'rgaa-start') return;
      started = true;
      var token = e.data.token;
      var reply = function (result) { window.parent.postMessage({ type: 'rgaa-result', token: token, result: result }, '*'); };
      Promise.resolve(typeof e.data.html === 'string' ? loadDocument(e.data.html) : null)
        .then(function () { return window.__rgaaRun(e.data.options); })
        .then(reply, function (err) { reply({ error: String((err && err.message) || err) }); });
    });
    window.parent.postMessage({ type: 'rgaa-ready' }, '*');
  }
})();

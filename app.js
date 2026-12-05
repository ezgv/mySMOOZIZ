/* mySMOOZIZ — écrans et interactions */
(function () {
  'use strict';

  var KEY = 'mysmooziz:profil:v1';
  var VERSION = 'version 2.3';
  var PAGE = 30;
  var MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var SWATCHES = ['#f87217', '#4de800', '#d61e33', '#3ddff3', '#6495ed', '#ffd62e', '#a77bd1', '#e9dcbc'];
  /* Mois du téléphone, relu à chaque affichage. */
  var MONTH = new Date().getMonth();

  var storageNote = null;
  var profile = load();
  var ui = {
    pick: { produce: [], nuts: [], base: null, options: [] },
    composeSort: 'alpha', step: 0, famOff: {},
    ideas: { with: [], query: '', season: false, noMilk: false, noPlant: false, noNuts: false, energy: [], shown: PAGE, scroll: null },
    ing: { sort: 'alpha', month: null, cat: 'fruit', citrus: false },
    form: null,
    recipe: null,
    surprise: null,
    pour: false,
    open: {},
    onboard: { choice: null, draft: null },
    notice: null
  };

  /* ---------- stockage local ---------- */

  function load() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); }
    catch (e) {
      storageNote = 'Ce navigateur ne permet pas d’enregistrer tes réglages. Tes allergies te seront redemandées à chaque ouverture.';
      return Engine.defaultProfile();
    }
    if (raw === null) return Engine.defaultProfile();
    var parsed = null;
    try { parsed = Engine.validateProfile(JSON.parse(raw)); } catch (e) { parsed = null; }
    if (!parsed) {
      storageNote = 'Tes réglages enregistrés sont illisibles. Par sécurité, indique à nouveau tes allergies.';
      return Engine.defaultProfile();
    }
    return parsed;
  }

  function save() {
    try {
      var text = JSON.stringify(profile);
      window.localStorage.setItem(KEY, text);
      if (window.localStorage.getItem(KEY) !== text) throw new Error('non enregistré');
    } catch (e) {
      storageNote = 'Tes réglages n’ont pas pu être enregistrés. Ils seront perdus à la fermeture.';
    }
  }

  /* ---------- petits outils d'affichage ---------- */

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function append(el, children) {
    children.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) append(el, c);
      else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    });
  }

  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'checked' || k === 'value') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    append(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }

  function s(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    append(el, Array.prototype.slice.call(arguments, 2));
    return el;
  }

  function button(label, cls, onclick, extra) {
    return h('button', Object.assign({ type: 'button', class: cls, onclick: onclick }, extra || {}), label);
  }

  function dot(color) {
    var d = h('span', { class: 'dot', 'aria-hidden': 'true' });
    d.style.background = color;
    return d;
  }

  function ing(id) { return Engine.find(id, profile); }
  function has(list, x) { return list.indexOf(x) !== -1; }
  function toggle(list, x) { var i = list.indexOf(x); if (i === -1) list.push(x); else list.splice(i, 1); }
  function byName(a, b) { return a.name.localeCompare(b.name, 'fr'); }
  function de(word) { return (/^[aeiouyéèêàâîïôûh]/i.test(word) ? 'd’' : 'de ') + word; }

  function go(route) {
    if (location.hash === '#/' + route) { render(); window.scrollTo(0, 0); }
    else location.hash = '#/' + route;
  }

  function route() { return location.hash.replace(/^#\//, '') || 'accueil'; }

  /* ---------- pictogrammes ---------- */

  function svgFrom(inner, attrs) {
    var doc = new DOMParser().parseFromString('<svg xmlns="' + SVG_NS + '">' + inner + '</svg>', 'image/svg+xml');
    var el = s('svg', attrs || {});
    Array.prototype.slice.call(doc.documentElement.childNodes).forEach(function (n) { el.appendChild(document.importNode(n, true)); });
    return el;
  }

  /* Pictogramme d'un fruit ou légume ; à défaut, une pastille de sa couleur. */
  function pic(i) {
    if (typeof PICTOS !== 'undefined' && PICTOS[i.id]) return svgFrom(PICTOS[i.id], { viewBox: '0 0 100 100', class: 'pic', 'aria-hidden': 'true', focusable: 'false' });
    return svgFrom('<circle cx="50" cy="52" r="30" fill="' + i.color + '"/>', { viewBox: '0 0 100 100', class: 'pic', 'aria-hidden': 'true', focusable: 'false' });
  }

  function picOf(id) { return pic(ing(id) || { id: id, color: '#ccc' }); }

  /* ---------- verre : chaque couche est un ingrédient, à sa proportion ---------- */

  var glassCount = 0;
  var JAR = 'M38 14 H94 V36 C94 44 108 48 108 62 V178 Q108 198 88 198 H44 Q24 198 24 178 V62 C24 48 38 44 38 36 Z';
  var HANDLE = 'M108 78C134 74 140 90 138 106C136 126 124 140 108 144';
  var STRAWS = ['#e8402a', '#2fb5b0', '#e07ccc', '#f0c800', '#5cc41c'];
  var SLICE = {
    orange: ['#ffb25e', '#ff8a1f', '#ffd9a8'], mandarine: ['#ffb25e', '#ff8a1f', '#ffd9a8'], pamplemousse: ['#ffa0a8', '#ff7f8c', '#ffd0d4'],
    citron: ['#f0c21d', '#ffe14a', '#fff08a'], 'citron-vert': ['#6fb82a', '#a8e04a', '#d6f59a'], kiwi: ['#a67c52', '#8fd14f', '#f2fad0'],
    ananas: ['#e9b000', '#ffe14d', '#fff3a8']
  };
  var GARNISH = ['fraise', 'ananas', 'orange', 'pamplemousse', 'mandarine', 'kiwi', 'citron', 'citron-vert'];

  /* Décoration : un fruit du verre, sinon une tranche d'orange si elle est permise. */
  function garnishFor(recipe) {
    var ids = recipe.items.map(function (i) { return i.id; });
    for (var n = 0; n < GARNISH.length; n++) if (has(ids, GARNISH[n])) return { id: GARNISH[n], fallback: false };
    return Engine.usable('orange', profile) ? { id: 'orange', fallback: true } : null;
  }

  function garnishSvg(g) {
    if (!g) return '';
    if (g.id === 'fraise') {
      return '<g transform="translate(80 -14) scale(.4)"><path d="M50 88C28 76 17 54 24 40C28 31 40 31 50 35C60 31 72 31 76 40C83 54 72 76 50 88Z" fill="#ff3b4e"/><path d="M50 36C44 28 32 28 26 33C34 35 41 38 50 43C59 38 66 35 74 33C68 28 56 28 50 36Z" fill="#3fbf5b"/></g>';
    }
    var c = SLICE[g.id];
    return '<circle cx="100" cy="24" r="18" fill="' + c[0] + '"/><circle cx="100" cy="24" r="14.5" fill="' + c[1] + '"/><circle cx="100" cy="24" r="4.5" fill="' + c[2] + '"/>' +
      '<path d="M100 11V37M87 24H113M91 15L109 33M109 15L91 33" stroke="' + c[2] + '" stroke-width="1.2"/>';
  }

  function glass(recipe, cls, animate) {
    var id = 'verre' + (++glassCount);
    var order = { base: 0, oleagineux: 1, option: 2, legume: 3, fruit: 4 };
    var layers = recipe.items.filter(function (i) { return i.vol > 0; }).slice().sort(function (a, b) {
      return order[ing(a.id).cat] - order[ing(b.id).cat];
    });
    var total = layers.reduce(function (t, i) { return t + i.vol; }, 0);
    var top = 78, bottom = 198, y = bottom;
    var heights = layers.map(function (i) { return Math.max(4, (bottom - top) * i.vol / total); });
    var sum = heights.reduce(function (a, b) { return a + b; }, 0);
    var rects = layers.map(function (item, n) {
      var hh = heights[n] * (bottom - top) / sum;
      y -= hh;
      return '<rect x="0" y="' + y.toFixed(1) + '" width="140" height="' + (hh + 0.6).toFixed(1) + '" fill="' + ing(item.id).color + '"' +
        (animate ? ' class="pour" style="animation-delay:' + (n * 0.16) + 's"' : '') + '/>';
    }).join('');
    var hash = 0;
    for (var k = 0; k < recipe.name.length; k++) hash = (hash * 31 + recipe.name.charCodeAt(k)) % 997;
    var straw = STRAWS[hash % STRAWS.length];
    var inner =
      '<defs><clipPath id="' + id + 'c"><path d="' + JAR + '"/></clipPath>' +
      '<pattern id="' + id + 'p" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(32)"><rect width="12" height="12" fill="#fff"/><rect width="6" height="12" fill="' + straw + '"/></pattern></defs>' +
      '<ellipse cx="66" cy="206" rx="52" ry="7" fill="rgba(60,50,40,.14)"/>' +
      '<path d="' + HANDLE + '" fill="none" stroke="rgba(140,180,196,.75)" stroke-width="9" stroke-linecap="round"/>' +
      '<path d="' + HANDLE + '" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" transform="translate(-1 -1)"/>' +
      '<path d="' + JAR + '" fill="rgba(255,255,255,.5)"/>' +
      '<g transform="rotate(-16 70 70)"><rect x="66" y="-30" width="9" height="180" rx="4.5" fill="url(#' + id + 'p)" stroke="rgba(47,50,55,.15)" stroke-width=".8"/></g>' +
      '<g clip-path="url(#' + id + 'c)"><g opacity=".93">' + rects + '</g><rect x="0" y="' + top + '" width="140" height="5" fill="#fff" opacity=".35"/></g>' +
      '<path d="M33 72L35 170" stroke="#fff" stroke-opacity=".75" stroke-width="5" stroke-linecap="round" fill="none"/>' +
      '<path d="M98 88L98 128" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round" fill="none"/>' +
      '<path d="' + JAR + '" fill="none" stroke="rgba(47,50,55,.38)" stroke-width="2.2"/>' +
      '<path d="M40 22H92M40 28H92M40 34H92" stroke="rgba(47,50,55,.22)" stroke-width="1.6"/>' +
      garnishSvg(garnishFor(recipe));
    return svgFrom(inner, { viewBox: '0 0 160 220', class: 'glass ' + (cls || ''), 'aria-hidden': 'true', focusable: 'false' });
  }

  /* ---------- éléments partagés ---------- */

  var NAV = [
    { r: 'accueil', label: 'Accueil', icon: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', c: '#3f6fd1', bg: '#d6e3fb' },
    { r: 'composer', label: 'Composer', icon: 'M5 4h14l-2 16H7L5 4zm1.5 6h11', c: '#d9560b', bg: '#ffe0c7' },
    { r: 'idees', label: 'Recettes', icon: 'M9 18h6m-5 3h4M12 3a6 6 0 0 0-3.5 10.9c.4.3.5.7.5 1.1h6c0-.4.1-.8.5-1.1A6 6 0 0 0 12 3z', c: '#0b94a8', bg: '#c9f4f9' },
    { r: 'surprise', label: 'Surprise', icon: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z', c: '#d61e33', bg: '#ffd3d8' },
    { r: 'profil', label: 'Profil', icon: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0', c: '#3f6fd1', bg: '#d6e3fb' }
  ];

  function nav(current) {
    return h('nav', { class: 'tabs', 'aria-label': 'Menu principal' }, NAV.map(function (n) {
      var a = h('a', { href: '#/' + n.r, class: 'tab', 'aria-current': current === n.r ? 'page' : null,
        onclick: n.r === 'surprise' ? function (e) { e.preventDefault(); surpriseMe(); } : null },
        s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: n.icon })),
        h('span', {}, n.label));
      a.style.setProperty('--ic', n.c); a.style.setProperty('--bgc', n.bg);
      return a;
    }));
  }

  function logo() {
    var el = h('a', { href: '#/accueil', class: 'logo', 'aria-label': 'mySMOOZIZ, retour à l’accueil' });
    el.appendChild(svgFrom(LOGO.body, { viewBox: '0 0 ' + LOGO.w + ' ' + LOGO.h, 'aria-hidden': 'true', focusable: 'false' }));
    return el;
  }

  function exclusionNames() {
    var e = Engine.exclusions(profile);
    var names = e.keys.filter(function (k) { return k !== 'latex'; }).map(function (k) {
      return Engine.allergenLabel[k].replace(/ \(.*\)/, '');
    });
    if (has(e.keys, 'latex')) names.push('Latex');
    e.items.forEach(function (id) {
      var i = ing(id);
      if (i && !(i.family && has(e.keys, i.family))) names.push(i.name);
    });
    return names.filter(function (n, i) { return names.indexOf(n) === i; });
  }

  function allergyBanner() {
    var names = exclusionNames();
    var e = Engine.exclusions(profile);
    if (!names.length) {
      return h('a', { href: '#/profil', class: 'banner banner-none' }, 'Aucune allergie déclarée. Modifier');
    }
    return h('a', { href: '#/profil', class: 'banner banner-allergy' },
      h('strong', {}, 'Allergies exclues : '), names.map(function (n) { return n.charAt(0).toLowerCase() + n.slice(1); }).join(', ') + '.',
      e.nutRisk && profile.caution ? ' Traces exclues aussi.' : null);
  }

  function segmented(label, options, value, onpick) {
    return h('div', { class: 'segmented', role: 'group', 'aria-label': label }, options.map(function (o) {
      return button([h('span', {}, o.label), o.detail ? h('small', {}, o.detail) : null], 'seg', function () { onpick(o.value); },
        { 'aria-pressed': String(o.value === value), 'data-key': label + o.value });
    }));
  }

  function sizePicker() {
    return segmented('Format', Engine.SIZES.map(function (z) { return { value: z.ml, label: z.label, detail: z.detail }; }),
      profile.size, function (v) {
        profile.size = v; save();
        [ 'recipe', 'surprise' ].forEach(function (k) {
          var r = ui[k];
          if (r && Engine.assertSafe(r, profile)) {
            var key = r.key;
            ui[k] = Engine.build(r.sel, v, profile, r.name);
            ui[k].key = key;
          }
        });
        render();
      });
  }

  function details(key, summary) {
    var el = h('details', { open: ui.open[key] ? true : null }, h('summary', { 'data-key': 'sum' + key }, summary),
      Array.prototype.slice.call(arguments, 2));
    el.addEventListener('toggle', function () { ui.open[key] = el.open; });
    return el;
  }

  /* Section repliée tant que rien n'y est coché ; ouverte d'office sinon. */
  function detailsOpenIf(count, key, summary, content) {
    if (ui.open[key] === undefined && count) ui.open[key] = true;
    return details(key, summary + (count ? ' (' + count + ' coché' + (count > 1 ? 's' : '') + ')' : ''), content);
  }

  function link(url, label) { return h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, label); }

  /* ---------- recette ---------- */

  function advice(recipe) {
    var e = Engine.exclusions(profile);
    var items = recipe.items.map(function (i) { return ing(i.id); });
    var ids = items.map(function (i) { return i.id; });
    var out = [];
    if (e.active) {
      var labels = items.filter(function (i) { return i.label || i.custom; }).map(function (i) { return i.name.toLowerCase(); });
      var frozen = items.filter(function (i) { return i.frozen; }).map(function (i) { return i.name.toLowerCase(); });
      out.push({ strong: true, text: 'Lis l’étiquette de chaque produit acheté, traces comprises' +
        (labels.length ? ' : ' + labels.join(', ') : '') + (frozen.length ? ' (et, si tu les prends surgelés : ' + frozen.join(', ') + ')' : '') +
        '. Rince le blender avant de préparer.' });
    }
    if (has(ids, 'pamplemousse')) out.push({ strong: true, text: 'Pamplemousse : il peut interagir dangereusement avec certains médicaments. En cas de traitement, vérifie la notice ou demande à ton pharmacien.' });
    if (items.some(function (i) { return i.berry && i.frozen; })) out.push({ text: 'Fruits rouges surgelés : la congélation n’élimine pas les virus. Pour une personne fragile, fais-les cuire avant de les mixer.' });
    if (has(ids, 'miel')) out.push({ text: 'Miel : jamais pour un enfant de moins d’un an.' });
    if (has(ids, 'bresil')) out.push({ text: 'Noix du Brésil : très riches en sélénium, ne dépasse pas la quantité indiquée.' });
    if (recipe.sel.base === Engine.NO_BASE) {
      if (!Engine.isJuicy(recipe.sel.produce)) out.push({ text: 'Peu de jus dans ce mélange : ajoute un peu d’eau pour que le blender tourne.' });
      var filled = recipe.items.reduce(function (t, i) { return t + i.vol; }, 0);
      if (filled < recipe.size * 0.9) out.push({ text: 'Sans base, ces quantités (environ ' + (Math.round(filled / 10) * 10) + ' g) ne remplissent pas le format choisi : ajoute un peu d’eau ou choisis une base.' });
      else out.push({ text: 'Sans base, le volume obtenu est une estimation : il varie selon le jus des fruits et légumes.' });
    }
    if ((has(ids, 'lait-vache') || has(ids, 'lait-soja')) && Engine.isAcid(recipe.sel.produce.concat(recipe.sel.options), profile)) out.push({ text: 'Fruits acides avec du lait de vache ou de soja : le mélange peut cailler. Bois-le aussitôt ou change de base.' });
    return out;
  }

  function steps(recipe) {
    var items = recipe.items.map(function (i) { return ing(i.id); });
    var ids = items.map(function (i) { return i.id; });
    var list = ['Lave, épluche et coupe les fruits et légumes. Retire noyaux, pépins et tiges.'];
    var dry = recipe.sel.base === Engine.NO_BASE;
    if (has(ids, 'chia')) list.push('Laisse gonfler les graines de chia 10 minutes dans ' + (dry ? 'un peu d’eau.' : 'une partie du liquide.'));
    if (has(ids, 'cafe')) list.push('Prépare le café à l’avance et laisse-le refroidir.');
    list.push(dry ? 'Mets d’abord les ingrédients les plus juteux au fond du blender, puis ajoute le reste.'
      : 'Verse d’abord le liquide dans le blender, puis ajoute le reste.');
    list.push('Mixe 45 à 60 secondes. Trop épais : ajoute un peu d’eau. Pour plus de fraîcheur : quelques glaçons.');
    return list;
  }

  function calorieLine(recipe, detail) {
    var c = Engine.calories(recipe, profile, table());
    if (c.kcal === null) {
      return h('p', { class: 'kcal kcal-missing', 'aria-live': 'polite' },
        'Calories non calculées : pas de valeur pour ' + c.missing.join(', ').toLowerCase() + '.');
    }
    var n = Math.round(c.kcal / 10) * 10;
    return h('p', { class: 'kcal', 'aria-live': 'polite' },
      h('span', { class: 'kcal-value' }, 'Environ ' + n.toLocaleString('fr-FR') + ' kcal'), ' pour ' + detail);
  }

  function table() { return typeof CALORIES === 'undefined' ? {} : CALORIES; }

  /* Pictogramme ananas, dessiné pour l’application. */
  var PINE = {
    leaves: 'M12 9.2 7.6 6.6l2.9.1L8.3 2.6l2.9 2.3L12 .6l.8 4.3 2.9-2.3-2.2 4.1 2.9-.1z',
    skin: 'M7 12.4l8.8 9M9.8 9.6l7.8 8M6.1 17.2l5.2 5.4M17 12.4l-8.8 9M14.2 9.6l-7.8 8M17.9 17.2l-5.2 5.4'
  };

  function pineapples(level) {
    var list = [];
    for (var i = 0; i < level; i++) {
      list.push(s('svg', { viewBox: '0 0 24 24', class: 'pine', 'aria-hidden': 'true', focusable: 'false' },
        s('path', { class: 'pine-leaves', d: PINE.leaves }),
        s('ellipse', { class: 'pine-body', cx: 12, cy: 15.9, rx: 6.4, ry: 7.6 }),
        s('path', { class: 'pine-skin', d: PINE.skin })));
    }
    return h('span', { class: 'pines' }, list);
  }

  /* note : précision affichée sous la catégorie quand le format choisi n'est pas 33 cl. */
  function energyBadge(sel, note) {
    var e = Engine.energy(sel, profile, table());
    if (!e) return null;
    return h('span', { class: 'energy', 'data-level': e.level }, pineapples(e.level), h('span', {}, e.label),
      note ? h('small', {}, note) : null);
  }

  /* ---------- favoris et partage ---------- */

  function favKey(r) { return r.name + '|' + JSON.stringify(r.sel); }
  function favIndex(r) { for (var n = 0; n < profile.favs.length; n++) if (favKey(profile.favs[n]) === favKey(r)) return n; return -1; }

  function toggleFav(r) {
    var n = favIndex(r);
    if (n === -1) profile.favs.unshift({ name: r.name, sel: { produce: r.sel.produce.slice(), nuts: r.sel.nuts.slice(), base: r.sel.base, options: r.sel.options.slice() } });
    else profile.favs.splice(n, 1);
    save(); render();
  }

  function recipeText(recipe) {
    var volume = Engine.SIZES.filter(function (z) { return z.ml === recipe.size; })[0];
    var c = Engine.calories(recipe, profile, table());
    var lines = [recipe.name, 'Pour ' + volume.detail + (c.kcal === null ? '' : ' · environ ' + (Math.round(c.kcal / 10) * 10) + ' kcal'), '', 'Ingrédients :'];
    recipe.items.forEach(function (item) { lines.push('- ' + ing(item.id).name + ' : ' + Engine.formatQty(item)); });
    lines.push('', 'Préparation :');
    steps(recipe).forEach(function (t, n) { lines.push((n + 1) + '. ' + t); });
    lines.push('', 'Pense à lire l’étiquette de chaque produit et à tenir compte des allergies de la personne qui boit.', 'Recette composée avec mySMOOZIZ : ' + location.href.split('#')[0]);
    return lines.join('\n');
  }

  function shareBar(recipe) {
    var fav = favIndex(recipe) !== -1;
    var text = recipeText(recipe);
    var mail = 'mailto:?subject=' + encodeURIComponent(recipe.name + ' (mySMOOZIZ)') + '&body=' + encodeURIComponent(text);
    return h('div', { class: 'actions', role: 'group', 'aria-label': 'Garder ou partager cette recette' },
      button((fav ? '♥ ' : '♡ ') + (fav ? 'Dans mes favoris' : 'Ajouter aux favoris'), 'act' + (fav ? ' on' : ''), function () { toggleFav(recipe); }, { 'aria-pressed': String(fav), 'data-key': 'fav' }),
      button('Partager', 'act', function () {
        /* Sans menu de partage sur l'appareil, repli sur le courriel. */
        if (navigator.share) navigator.share({ title: recipe.name, text: text }).catch(function () { /* partage annulé */ });
        else window.location.href = mail;
      }, { 'data-key': 'share' }));
  }

  function recipeView(recipe, animate) {
    if (!Engine.assertSafe(recipe, profile)) {
      return h('div', { class: 'empty', role: 'alert' },
        h('h2', {}, 'Cette recette n’est plus compatible'),
        h('p', {}, 'Elle contient un ingrédient exclu par tes allergies, tes goûts ou ta liste.'),
        button('Voir les idées compatibles', 'btn btn-cyan', function () { go('idees'); }));
    }
    var warnings = advice(recipe);
    var volume = Engine.SIZES.filter(function (z) { return z.ml === recipe.size; })[0];
    var volTotal = recipe.items.reduce(function (t, i) { return t + i.vol; }, 0) || 1;
    var deco = garnishFor(recipe);
    return h('article', { class: 'recipe' },
      h('h1', {}, recipe.name),
      shareBar(recipe),
      sizePicker(),
      calorieLine(recipe, volume.detail),
      h('p', { class: 'energy-line' }, energyBadge(recipe.sel, recipe.size === 330 ? null : 'Catégorie établie pour un verre de 33 cl')),
      h('div', { class: 'recipe-body' },
        h('div', {}, glass(recipe, 'glass-' + recipe.size, animate), deco && deco.fallback ? h('p', { class: 'deco' }, 'Décoration : tranche d’orange') : null),
        h('ul', { class: 'quantities', 'aria-label': 'Ingrédients pour ' + volume.detail }, recipe.items.map(function (item) {
          var i = ing(item.id);
          var inS = Engine.inSeason(i, MONTH, SEASONS);
          return h('li', {}, dot(i.color),
            h('span', { class: 'q-name' }, i.name, inS === false ? h('small', {}, i.frozen ? 'hors saison, à prendre surgelé' : 'hors saison') : null),
            h('span', { class: 'q-val' }, Engine.formatQty(item)),
            h('span', { class: 'q-pct' }, item.vol > 0 ? Math.round(item.vol * 100 / volTotal) + ' %' : ''));
        }))),
      recipe.size === 1000 ? h('p', { class: 'hint' }, 'Le grand format correspond à environ 3 verres de 33 cl : à partager ou à répartir.') : null,
      warnings.length ? h('section', { class: 'warnings' }, h('h2', {}, 'Avant de mixer'),
        h('ul', {}, warnings.map(function (w) { return h('li', { class: w.strong ? 'strong' : null }, w.text); }))) : null,
      h('section', {}, h('h2', {}, 'Préparation'), h('ol', { class: 'steps' }, steps(recipe).map(function (t) { return h('li', {}, t); }))),
      h('p', { class: 'hint' }, 'Proportions indicatives. Tu prépares pour quelqu’un d’autre ? Tes réglages ne couvrent que les allergies saisies sur ce téléphone.'));
  }

  function backButton() {
    return button([s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: 'M15 5l-7 7 7 7' })), h('span', {}, 'Retour')],
      'back', function () { window.history.back(); }, { 'data-key': 'back' });
  }

  /* ---------- accueil ---------- */

  function door(cls, title, sub, onclick, iconId) {
    return h('button', { type: 'button', class: 'door ' + cls, onclick: onclick },
      h('span', { class: 'txt' }, h('span', { class: 'big-title' }, title), h('span', {}, sub)),
      h('span', { class: 'ico', 'aria-hidden': 'true' }, picOf(iconId)));
  }

  function homeView() {
    var inSeason = Engine.everyIngredient(profile).filter(function (i) {
      return (i.cat === 'fruit' || i.cat === 'legume') && Engine.inSeason(i, MONTH, SEASONS) === true &&
        Engine.status(i, profile).ok && SEASONS[i.season].length < 12;
    }).sort(byName);
    return h('div', { class: 'home' },
      h('div', { class: 'hero' },
        h('img', { src: 'photo.jpg', alt: 'Quatre smoothies colorés dans des bocaux avec des pailles rayées', width: 780, height: 1040 }),
        h('h1', {}, 'On mixe quoi aujourd’hui ?')),
      h('div', { class: 'doors' },
        door('door-compose', 'Composer mon mélange', 'Fruits, légumes, base, oléagineux…', function () { ui.step = 0; go('composer'); }, 'orange'),
        door('door-ideas', 'Des idées recettes', RECIPES.length + ' recettes', function () { go('idees'); }, 'kiwi'),
        door('door-surprise', 'Surprends-moi !', 'Une recette au hasard', surpriseMe, 'fraise')),
      inSeason.length ? h('section', { class: 'season-strip' },
        h('h2', {}, 'De saison en ' + MONTHS[MONTH]),
        h('ul', {}, inSeason.map(function (i) { return h('li', {}, dot(i.color), i.name); }))) : null,
      h('p', { class: 'home-note' }, 'Définis tes allergies et tes préférences dans ton profil.'));
  }

  /* ---------- composer : une étape par type d'ingrédient ---------- */

  function purgePick() {
    ['produce', 'nuts', 'options'].forEach(function (k) {
      ui.pick[k] = ui.pick[k].filter(function (id) { return Engine.usable(id, profile); });
    });
    var b = ui.pick.base;
    if (b && b !== 'auto' && b !== Engine.NO_BASE && !Engine.usable(b, profile)) ui.pick.base = null;
  }

  /* Familles de couleur : contour des vignettes de « Composer ». */
  var RED_FRUITS = ['cassis', 'cerise', 'fraise', 'framboise', 'groseille', 'mure', 'myrtille'];
  var EXOTIC = ['ananas', 'banane', 'coco', 'datte', 'grenade', 'kaki', 'kiwi', 'litchi', 'mangue', 'passion', 'papaye'];
  var GREENS = ['avocat', 'celeri', 'kale', 'concombre', 'courgette', 'epinard', 'fenouil', 'laitue'];
  var STEPS = [
    { key: 'fruit', label: 'Fruits', next: 'fruits', fams: [['agrume', 'Agrumes'], ['rouge', 'Fruits rouges'], ['exotique', 'Exotiques'], ['fruit', 'Autres']] },
    { key: 'legume', label: 'Légumes', next: 'légumes', fams: [['vert', 'Verts'], ['legume', 'Autres légumes']] },
    { key: 'base', label: 'Base', next: 'base' },
    { key: 'nuts', label: 'Oléagineux', next: 'oléagineux' },
    { key: 'options', label: 'Options', next: 'options' }
  ];

  function tint(i) {
    if (has(GREENS, i.id)) return 'vert';
    if (i.cat !== 'fruit') return i.cat;
    if (i.citrus) return 'agrume';
    return has(RED_FRUITS, i.id) ? 'rouge' : (has(EXOTIC, i.id) ? 'exotique' : 'fruit');
  }

  /* Blocs de texte (base, oléagineux, options) : chaque ligne est remplie. */
  function fitChips() {
    Array.prototype.forEach.call(document.querySelectorAll('.chips.fit'), function (box) {
      Array.prototype.forEach.call(box.querySelectorAll('.brk'), function (b) { b.remove(); });
      var items = Array.prototype.slice.call(box.children);
      items.forEach(function (c) { c.style.flex = ''; });
      var room = box.clientWidth - 1, gap = parseFloat(window.getComputedStyle(box).columnGap) || 0;
      if (room <= 0 || !items.length) return;
      items.forEach(function (c) { c.style.flex = '0 0 auto'; });
      var widths = items.map(function (c) { return Math.min(room, Math.ceil(c.getBoundingClientRect().width)); });
      var cost = [], next = [], n = items.length;
      cost[n] = 0;
      for (var i = n - 1; i >= 0; i--) {
        var sum = -gap;
        cost[i] = Infinity;
        for (var j = i; j < n; j++) {
          sum += gap + widths[j];
          if (sum > room && j > i) break;
          var c = 1e9 + Math.pow(Math.max(0, room - sum), 2) + cost[j + 1];
          if (c < cost[i]) { cost[i] = c; next[i] = j + 1; }
        }
      }
      items.forEach(function (c, k) { c.style.flex = widths[k] + ' 1 ' + widths[k] + 'px'; });
      for (var at = next[0]; at < n; at = next[at]) box.insertBefore(h('span', { class: 'brk', 'aria-hidden': 'true' }), items[at]);
    });
  }

  function chip(i, selected, full, onclick) {
    var st = Engine.status(i, profile);
    var note = null, cls = 'chip tint-' + tint(i);
    if (!st.ok) { note = st.reason; cls += ' chip-' + st.kind; }
    else {
      var season = Engine.inSeason(i, MONTH, SEASONS);
      if (season === true) note = 'de saison';
      else if (season === false) note = i.frozen ? 'surgelé' : 'hors saison';
      if (season === true) cls += ' chip-season';
    }
    return button(h('span', {}, i.name, note ? h('small', {}, note) : null), cls, onclick,
      { 'aria-pressed': String(selected), disabled: !st.ok || (full && !selected), 'data-key': 'chip' + i.id });
  }

  function tile(i, selected, full, onclick) {
    var st = Engine.status(i, profile);
    var note = null, cls = 'tile tint-' + tint(i);
    if (!st.ok) { note = st.reason; cls += ' chip-' + st.kind; }
    else {
      var season = Engine.inSeason(i, MONTH, SEASONS);
      if (season === true) note = 'de saison';
      else if (season === false) note = i.frozen ? 'surgelé' : 'hors saison';
    }
    var b = h('button', { type: 'button', class: cls, onclick: onclick, 'aria-pressed': String(selected),
      disabled: !st.ok || (full && !selected) ? true : null, 'data-key': 'chip' + i.id },
      h('span', { class: 'box' }, pic(i)), h('span', {}, i.name.replace(/ \(.*\)/, ''), note ? h('small', {}, note) : null));
    b.style.setProperty('--sel', i.color + '40');
    return b;
  }

  function composeView() {
    purgePick();
    if (typeof ui.step !== 'number' || ui.step < 0 || ui.step >= STEPS.length) ui.step = 0;
    var step = STEPS[ui.step];
    var all = Engine.everyIngredient(profile).filter(function (i) { return !has(profile.hidden, i.id); });
    var pick = ui.pick;
    var extra = pick.nuts.length + pick.options.length;
    var ready = pick.produce.length > 0;
    var skip = Engine.canSkipBase(pick.produce, extra);
    var juicy = Engine.isJuicy(pick.produce);
    var base = Engine.effectiveBase(pick.base, pick.produce, profile, extra);
    var hasBase = Engine.baseChoices(pick.produce, profile).length > 0;
    var canMix = ready && (hasBase || base !== 'auto');
    var bases = all.filter(function (i) { return i.cat === 'base'; }).sort(byName);

    function sorted(list) {
      list = list.slice().sort(byName);
      if (ui.composeSort === 'season') {
        var rank = function (i) { var v = Engine.inSeason(i, MONTH, SEASONS); return v === true ? 0 : (v === false && i.frozen ? 1 : (v === null ? 2 : 3)); };
        list.sort(function (a, b) { return rank(a) - rank(b) || byName(a, b); });
      }
      return list;
    }
    function mix() {
      var r = Engine.compose(pick, profile.size, profile);
      if (!r) return;
      var names = r.sel.produce.slice(0, 2).map(function (id) { return ing(id).name.replace(/ \(.*\)/, '').toLowerCase(); });
      r.name = 'Mon mélange ' + de(names.join('-'));
      ui.recipe = r; go('recette');
    }
    function chipGroup(key, cap) {
      var list = sorted(all.filter(function (i) { return i.cat === cap; }));
      var chosen = pick[key], full = chosen.length >= Engine.LIMITS[key];
      return h('div', { class: 'chips fit' }, list.map(function (i) {
        return chip(i, has(chosen, i.id), full, function () { toggle(chosen, i.id); render(); });
      }));
    }

    var title, hint, body;
    if (step.key === 'fruit' || step.key === 'legume') {
      var fams = step.fams.filter(function (f) { return all.some(function (i) { return i.cat === step.key && tint(i) === f[0]; }); });
      var off = ui.famOff;
      var list = sorted(all.filter(function (i) { return i.cat === step.key && !off[tint(i)]; }));
      var full = pick.produce.length >= Engine.LIMITS.produce;
      title = 'Choisis tes ingrédients';
      hint = (step.key === 'fruit' ? 'Commence par tes fruits. ' : 'Ajoute des légumes si tu veux. ') + '1 à ' + Engine.LIMITS.produce + ' fruits ou légumes en tout · ' + pick.produce.length + ' choisi' + (pick.produce.length > 1 ? 's' : '') + '.';
      body = [
        fams.length > 1 ? h('div', { class: 'fams', role: 'group', 'aria-label': 'Afficher' }, fams.map(function (f) {
          var l = h('label', { class: 'fam tint-' + f[0] }, h('input', { type: 'checkbox', checked: !off[f[0]], 'data-key': 'fam' + f[0], onchange: function (e) { off[f[0]] = !e.target.checked; render(); } }), f[1]);
          return l;
        })) : null,
        h('div', { class: 'tiles' }, list.map(function (i) { return tile(i, has(pick.produce, i.id), full, function () { toggle(pick.produce, i.id); render(); }); }))];
    } else if (step.key === 'base') {
      title = 'Choisis ta base';
      hint = !pick.produce.length ? 'Choisis d’abord au moins un fruit ou un légume.' : (!skip ? 'Avec un seul ingrédient, une base est nécessaire.' :
        (juicy ? 'Facultative ici : ta sélection contient un ingrédient juteux.' : 'Conseillée ici : ta sélection donne peu de jus. Tu peux t’en passer.'));
      var baseButton = function (value, label) {
        return button(h('span', {}, label), 'chip tint-base', function () { pick.base = value; render(); }, { 'aria-pressed': String(base === value), 'data-key': value });
      };
      body = h('div', { class: 'chips fit' },
        skip ? baseButton(Engine.NO_BASE, 'Sans base') : null,
        baseButton('auto', 'L’appli choisit'),
        bases.map(function (i) { return chip(i, base === i.id, false, function () { pick.base = i.id; render(); }); }));
    } else if (step.key === 'nuts') {
      title = 'Ajoute des oléagineux ou des graines'; hint = 'Facultatif, ' + Engine.LIMITS.nuts + ' maximum.';
      body = chipGroup('nuts', 'oleagineux');
    } else {
      title = 'Ajoute des options'; hint = 'Facultatif, autant que tu veux.';
      body = chipGroup('options', 'option');
    }

    var here = step.key === 'fruit' || step.key === 'legume' ? pick.produce.filter(function (id) { var i = ing(id); return i && i.cat === step.key; }).length :
      (step.key === 'base' ? (pick.base && pick.base !== 'auto' ? 1 : 0) : pick[step.key].length);
    var last = ui.step === STEPS.length - 1;
    var nextLabel = last ? 'Voir mon mélange' : (here ? 'Suivant : ' + STEPS[ui.step + 1].next : 'Passer');
    var total = pick.produce.length + extra + (pick.base && pick.base !== 'auto' ? 1 : 0);
    var noteSoft = ready && skip && !juicy && (base === 'auto' || base === Engine.NO_BASE);

    var bar = h('div', { class: 'steps-bar' },
      noteSoft ? h('p', { class: 'soft', role: 'status' }, 'Sans ingrédient juteux, une base est conseillée. Tu peux t’en passer.') : null,
      ready && !canMix ? h('p', { class: 'no-base', role: 'alert' }, 'Aucune base disponible') : null,
      h('div', { class: 'steps-row' },
        button([s('svg', { viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, s('path', { d: 'M15 5l-7 7 7 7' })), 'Retour'],
          'btn', function () { if (ui.step === 0) go('accueil'); else { ui.step--; render(); window.scrollTo(0, 0); } }, { 'data-key': 'prev' }),
        last ? (canMix ? button('Voir mon mélange', 'btn', mix, { 'data-key': 'mix2' }) : h('span', { class: 'hint' }, 'Choisis au moins un fruit ou un légume'))
          : button(nextLabel, 'btn', function () { ui.step++; render(); window.scrollTo(0, 0); }, { 'data-key': 'next' })),
      ready && canMix && !last ? button('Voir mon mélange (' + total + ' ingrédient' + (total > 1 ? 's' : '') + ')', 'mix-link', mix, { 'data-key': 'mix' }) : null);

    return h('div', { class: 'compose' },
      h('div', { class: 'stepper' }, STEPS.map(function (st, n) {
        return button([h('i', {}), st.label], n === ui.step ? 'on' : (n < ui.step ? 'done' : ''), function () { ui.step = n; render(); window.scrollTo(0, 0); },
          { 'aria-current': n === ui.step ? 'step' : null, 'data-key': 'step' + n });
      })),
      h('h1', {}, title),
      h('div', { class: 'hintrow' }, h('p', { class: 'counter hint' }, hint),
        total ? button('Tout désélectionner', 'link-btn clear', function () { ui.pick = { produce: [], nuts: [], base: null, options: [] }; ui.step = 0; render(); }, { 'data-key': 'clearpick' }) : null),
      step.key === 'fruit' || step.key === 'legume' ? segmented('Tri', [{ value: 'alpha', label: 'De A à Z' }, { value: 'season', label: 'Par saison' }], ui.composeSort, function (v) { ui.composeSort = v; render(); }) : null,
      body,
      h('div', { style: 'height:9rem', 'aria-hidden': 'true' }),
      bar);
  }

  /* ---------- idées ---------- */

  function shortList(sel) {
    return Engine.idsOf(sel).map(function (id) { return ing(id).name.replace(/ \(.*\)/, '').toLowerCase(); });
  }

  function ideaCard(r) {
    var liked = Engine.idsOf(r).some(function (id) { return has(profile.likes, id); });
    var built = Engine.build(r, profile.size, profile, r.name);
    var TINTS = ['#ffe0c7', '#c9f4f9', '#ffd3d8', '#fff3c4', '#e3f6dc'];
    var card = button([glass(built, 'glass-mini'),
      h('span', {}, h('strong', {}, r.name), h('span', {}, shortList(r).join(', ')),
        energyBadge(r),
        liked ? h('small', { class: 'c-orange' }, 'avec ce que tu aimes') : (Engine.recipeInSeason(r, MONTH, profile, SEASONS) ? h('small', { class: 'c-green' }, 'de saison') : null))],
      'card', function () { ui.ideas.scroll = window.scrollY; ui.recipe = built; go('recette'); }, { 'data-key': 'r' + r.name });
    card.style.setProperty('--tint-bg', TINTS[(r.name.length + r.name.charCodeAt(0)) % TINTS.length]);
    return h('li', {}, card);
  }

  /* Ingrédients présents dans les recettes compatibles et pas encore choisis. */
  function suggestions(list) {
    var q = Engine.normalize(ui.ideas.query);
    if (!q) return [];
    var count = {};
    list.forEach(function (r) { Engine.idsOf(r).forEach(function (id) { count[id] = (count[id] || 0) + 1; }); });
    return Object.keys(count).map(ing).filter(function (i) {
      return !has(ui.ideas.with, i.id) && (' ' + Engine.normalize(i.name)).indexOf(' ' + q) !== -1;
    }).sort(byName).slice(0, 8).map(function (i) { return { ing: i, count: count[i.id] }; });
  }

  function ideasView() {
    var f = ui.ideas;
    var list = Engine.ideas(profile);
    f.with = f.with.filter(function (id) { return Engine.usable(id, profile); });
    function changed() { f.shown = PAGE; render(); }
    var filtered = Engine.filterRecipes(list, f, profile, MONTH, SEASONS, table());
    var score = function (r) {
      return Engine.idsOf(r).filter(function (id) { return has(profile.likes, id); }).length * 2 +
        (Engine.recipeInSeason(r, MONTH, profile, SEASONS) ? 1 : 0);
    };
    filtered = filtered.slice().sort(function (a, b) { return score(b) - score(a) || byName(a, b); });
    var hidden = RECIPES.length - list.length;
    var narrowed = f.with.length || f.season || f.noMilk || f.noPlant || f.noNuts || f.energy.length;

    var found = h('div', { class: 'chips suggestions', 'aria-live': 'polite' });
    function fill() {
      var matches = suggestions(Engine.filterRecipes(list, f, profile, MONTH, SEASONS, table()));
      found.replaceChildren();
      append(found, matches.map(function (m) {
        return button([dot(m.ing.color), h('span', {}, m.ing.name, h('small', {}, m.count + (m.count > 1 ? ' recettes' : ' recette')))], 'chip', function () {
          f.with.push(m.ing.id); f.query = ''; changed();
          var field = document.querySelector('[data-key="search"]');
          if (field) field.focus({ preventScroll: true });
        }, { 'data-key': 'add' + m.ing.id });
      }));
      if (f.query.trim() && !matches.length) found.appendChild(h('p', { class: 'hint' }, 'Aucun ingrédient de ce nom dans les recettes affichées.'));
    }
    fill();

    function box(key, label) {
      return h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: f[key], 'data-key': key, onchange: function (e) { f[key] = e.target.checked; changed(); } }),
        h('span', {}, label));
    }

    function energyButton(group, label, spoken) {
      return button([pineapples(group), h('span', {}, label)], 'ebtn', function () { toggle(f.energy, group); changed(); },
        { 'aria-pressed': String(has(f.energy, group)), 'aria-label': spoken, 'data-key': 'energy' + group });
    }

    return h('div', {},
      h('h1', {}, 'Des idées recettes'),
      button('♥ Mes favoris (' + profile.favs.length + ')', 'link-btn fav-link', function () { go('favoris'); }, { 'data-key': 'favlink' }),
      segmented('Filtre', [{ value: false, label: 'Toutes' }, { value: true, label: 'De saison' }], f.season, function (v) { f.season = v; changed(); }),
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Filtres' },
        h('label', { class: 'field' }, 'Filtrer sur un ingrédient',
          h('input', { type: 'search', maxlength: 40, value: f.query, placeholder: 'Ananas, poire, cacao…', autocomplete: 'off', 'data-key': 'search',
            oninput: function (e) { f.query = e.target.value; fill(); } })),
        found,
        f.with.length ? h('div', { class: 'picked' }, h('p', { class: 'hint' }, 'Recettes qui contiennent' + (f.with.length > 1 ? ' à la fois :' : ' :')),
          h('div', { class: 'chips' }, f.with.map(function (id) {
            return button([ing(id).name, h('span', { 'aria-hidden': 'true' }, ' ×')], 'achip picked-chip', function () { toggle(f.with, id); changed(); }, { 'aria-label': 'Ne plus filtrer sur ' + ing(id).name, 'data-key': 'drop' + id });
          }))) : null,
        h('div', { class: 'filter-checks' }, box('noMilk', 'Sans lait'), box('noPlant', 'Sans laits végétaux'), box('noNuts', 'Sans oléagineux')),
        f.noMilk || f.noPlant || f.noNuts ? h('p', { class: 'hint' }, 'Ces cases ne remplacent pas tes réglages d’allergies.') : null,
        h('p', { class: 'legend' }, h('span', {}, 'Énergie pour 1 verre de 33 cl :'),
          h('span', { class: 'legend-scale' }, 'de 1 ', pineapples(1), ' (peu calorique) à 4 ', pineapples(1), ' (très calorique)')),
        h('div', { class: 'efilter', role: 'group', 'aria-label': 'Filtrer par énergie' },
          energyButton(1, 'Peu', 'Peu calorique, un ananas'),
          energyButton(2, 'Moyen', 'Moyennement calorique, deux ananas'),
          energyButton(3, 'Calorique', 'Calorique, trois ananas'),
          energyButton(4, 'Beaucoup', 'Très calorique, quatre ananas'))),
      h('p', { class: 'hint', role: 'status' }, filtered.length + (filtered.length > 1 ? ' recettes' : ' recette') +
        (hidden ? '. ' + hidden + (hidden > 1 ? ' masquées' : ' masquée') + ' selon tes allergies, tes goûts ou tes ingrédients retirés.' : '.')),
      narrowed ? button('Effacer les filtres', 'link-btn', function () { f.with = []; f.query = ''; f.season = false; f.noMilk = false; f.noPlant = false; f.noNuts = false; f.energy = []; changed(); }, { 'data-key': 'reset' }) : null,
      filtered.length ? h('ul', { class: 'cards' }, filtered.slice(0, f.shown).map(ideaCard)) :
        h('div', { class: 'empty' }, h('p', {}, 'Aucune recette ne réunit ces critères. Retire un filtre ou compose ton mélange.'),
          button('Composer mon mélange', 'btn btn-green', function () { go('composer'); })),
      filtered.length > f.shown ? button('Afficher plus de recettes (' + (filtered.length - f.shown) + ' restantes)', 'btn btn-cyan btn-wide', function () { f.shown += PAGE; render(); }, { 'data-key': 'more' }) : null);
  }

  /* ---------- favoris ---------- */

  function favoritesView() {
    var items = profile.favs.map(function (f, n) {
      var built = null;
      try {
        built = Engine.build(f.sel, profile.size, profile, f.name);
        if (!Engine.assertSafe(built, profile)) built = null;
      } catch (err) { built = null; }
      if (!built) {
        return h('li', { class: 'fav-gone' }, h('strong', {}, f.name), h('small', {}, 'N’est plus compatible avec tes allergies, tes goûts ou tes ingrédients retirés.'),
          button('Retirer des favoris', 'link-btn', function () { profile.favs.splice(n, 1); save(); render(); }, { 'data-key': 'favdrop' + n }));
      }
      var liked = false;
      var card = button([glass(built, 'glass-mini'), h('span', {}, h('strong', {}, f.name), h('span', {}, shortList(f.sel).join(', ')), energyBadge(f.sel))],
        'card', function () { ui.recipe = built; go('recette'); }, { 'data-key': 'f' + n });
      card.style.setProperty('--tint-bg', '#ffd3d8');
      return h('li', {}, card);
    });
    return h('div', {}, backButton(), h('h1', {}, 'Mes favoris'),
      items.length ? h('ul', { class: 'cards' }, items) :
        h('div', { class: 'empty' }, h('p', {}, 'Pas encore de favori. Ouvre une recette et touche « Ajouter aux favoris ».'),
          button('Voir les idées recettes', 'btn', function () { go('idees'); })));
  }

  /* ---------- surprise ---------- */

  function surpriseMe() {
    if (!profile.confirmed) return;
    ui.surprise = Engine.surprise(profile, MONTH, SEASONS, Math.random, ui.surprise && ui.surprise.key);
    ui.pour = true;
    go('surprise');
  }

  function surpriseView() {
    if (!ui.surprise || !Engine.assertSafe(ui.surprise, profile)) {
      ui.surprise = Engine.surprise(profile, MONTH, SEASONS);
    }
    if (!ui.surprise) {
      return h('div', { class: 'empty' }, h('h1', {}, 'Pas de surprise possible'),
        h('p', {}, 'Trop d’ingrédients sont exclus pour proposer un mélange. Vérifie tes goûts et tes ingrédients retirés.'),
        button('Voir les ingrédients', 'btn btn-blue', function () { go('profil'); }));
    }
    var animate = ui.pour; ui.pour = false;
    return h('div', {}, recipeView(ui.surprise, animate),
      h('div', { class: 'sticky' }, button('Surprends-moi encore !', 'btn btn-orange btn-wide', surpriseMe)));
  }

  /* ---------- ingrédients ---------- */

  function setAllergy(i, on) {
    if (!on && !window.confirm('Retirer « ' + i.name + ' » de tes allergies ?')) { render(); return; }
    if (on) { if (!has(profile.items, i.id)) profile.items.push(i.id); }
    else {
      profile.items = profile.items.filter(function (x) { return x !== i.id; });
    }
    save(); render();
  }

  function prefer(i, list, other) {
    toggle(profile[list], i.id);
    profile[other] = profile[other].filter(function (x) { return x !== i.id; });
    save(); render();
  }

  function tasteRow(i) {
    var st = Engine.status(i, profile);
    var liked = has(profile.likes, i.id), on = !has(profile.dislikes, i.id);
    var recheck = i.custom && st.reason === 'à revérifier pour tes allergies';
    var byFamily = st.kind === 'allergy';
    var sw = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(on), 'aria-label': i.name + ' : proposé dans mes mélanges',
      'data-key': 'di' + i.id, onclick: function () { prefer(i, 'dislikes', 'likes'); } });
    return h('li', { class: 'trow' },
      h('span', { class: 'pico', 'aria-hidden': 'true' }, pic(i)),
      h('span', { class: 'nm' }, i.name.replace(/ \(.*\)/, ''),
        !on ? h('small', {}, 'Retiré de mes mélanges') : null,
        byFamily ? h('small', { class: 'row-reason' }, 'Exclu, ' + st.reason) : null,
        i.custom ? h('small', {}, 'ajouté par toi · ', button('Modifier', 'link-btn', function () { openForm(i); }), ' · ',
          button('Supprimer', 'link-btn', function () {
            if (!window.confirm('Supprimer définitivement « ' + i.name + ' » ?')) return;
            profile.custom = profile.custom.filter(function (c) { return c.id !== i.id; });
            ['items', 'likes', 'dislikes', 'hidden'].forEach(function (k) { profile[k] = profile[k].filter(function (x) { return x !== i.id; }); });
            save(); render();
          })) : null,
        recheck ? button('Revérifier les allergènes', 'link-btn', function () { openForm(i); }) : null),
      button('♥', 'heart', function () { prefer(i, 'likes', 'dislikes'); }, { 'aria-pressed': String(liked), 'aria-label': 'J’aime ' + i.name, 'data-key': 'li' + i.id }),
      sw);
  }

  function tasteSection() {
    var all = Engine.everyIngredient(profile);
    var visible = all.filter(function (i) { return !has(profile.hidden, i.id) && i.cat === ui.ing.cat; }).sort(byName);
    var removed = all.filter(function (i) { return has(profile.hidden, i.id); }).sort(byName);
    var notice = ui.notice; ui.notice = null;
    var TABS = [['fruit', 'Fruits'], ['legume', 'Légumes'], ['oleagineux', 'Graines'], ['base', 'Laits'], ['option', 'Options']];
    return h('section', { class: 'card-zone', 'aria-labelledby': 'gt' },
      h('h2', { id: 'gt' }, 'Mes goûts'),
      h('p', { class: 'hint' }, 'Retire ce que tu n’aimes pas de tes mélanges. Le cœur met un ingrédient en favori.'),
      notice ? h('p', { class: 'notice', role: 'status' }, notice) : null,
      h('div', { class: 'cat-tabs', role: 'group', 'aria-label': 'Famille' }, TABS.map(function (t) {
        return button(t[1], 'cat', function () { ui.ing.cat = t[0]; render(); }, { 'aria-pressed': String(ui.ing.cat === t[0]), 'data-key': 'cat' + t[0] });
      })),
      h('ul', { class: 'rows' }, visible.map(tasteRow)),
      removed.length ? details('removed', 'Ingrédients retirés (' + removed.length + ')', h('ul', { class: 'removed' }, removed.map(function (i) {
        return h('li', {}, h('span', {}, i.name), button('Remettre', 'link-btn', function () { profile.hidden = profile.hidden.filter(function (x) { return x !== i.id; }); save(); render(); }));
      }))) : null,
      h('div', { style: 'display:flex;justify-content:center' }, button('Ajouter un ingrédient', 'btn', function () { openForm(null); })));
  }

  function openForm(existing) {
    delete ui.open.rareform;
    ui.form = existing ? { id: existing.id, name: existing.name, cat: existing.cat, color: existing.color,
      contains: existing.contains.slice(), madeOf: existing.madeOf.slice(), per: existing.per || 5, unit: existing.unit || 'g', kcal: typeof existing.kcal === 'number' ? String(existing.kcal).replace('.', ',') : '', sure: false, error: null }
      : { id: null, name: '', cat: ui.ing.cat, color: SWATCHES[0], contains: [], madeOf: [], per: 5, unit: 'g', kcal: '', sure: false, error: null };
    go('ajouter');
  }

  function checkList(options, selected, onchange) {
    return h('div', { class: 'checks' }, options.map(function (o) {
      return h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: has(selected, o.value), 'data-key': 'ck' + o.value, onchange: function () { toggle(selected, o.value); if (onchange) onchange(); } }),
        h('span', {}, o.label));
    }));
  }

  function formView() {
    var f = ui.form;
    if (!f) { openForm(null); return h('div'); }
    function dirty() { f.sure = false; render(); }
    var toCheck = function (a) { return { value: a.key, label: a.label }; };
    var keys = ALLERGENS.filter(function (a) { return a.key !== 'latex' && !a.rare; }).map(toCheck);
    keys.splice(8, 0, { value: Engine.UNSPECIFIED_NUT, label: 'Fruit à coque non précisé' });
    var rareKeys = ALLERGENS.filter(function (a) { return a.rare; }).map(toCheck);
    var rareChecked = rareKeys.filter(function (o) { return has(f.contains, o.value); }).length;
    var parts = INGREDIENTS.slice().sort(byName).map(function (i) { return { value: i.id, label: i.name }; });
    return h('form', { class: 'form', onsubmit: function (e) {
        e.preventDefault();
        var name = f.name.trim();
        if (!name) { f.error = 'Donne un nom à l’ingrédient.'; render(); return; }
        if (Engine.everyIngredient(profile).some(function (i) { return i.id !== f.id && Engine.normalize(i.name) === Engine.normalize(name); })) {
          f.error = 'Un ingrédient porte déjà ce nom (regarde aussi les ingrédients retirés).'; render(); return;
        }
        var counted = f.cat === 'option' && f.unit === 'pincee';
        var kcal = counted ? null : Engine.parseKcal(f.kcal);
        if (kcal !== null && isNaN(kcal)) { f.error = 'Calories : indique un nombre entre 0 et 900, ou laisse vide.'; render(); return; }
        if (!f.sure) { f.error = 'Coche la confirmation après avoir vérifié l’étiquette.'; render(); return; }
        var id = f.id || 'perso-' + (profile.nextId++);
        var item = { id: id, name: name, cat: f.cat, color: f.color, custom: true, contains: f.contains.slice(), madeOf: f.madeOf.slice(), verified: [] };
        if (f.cat === 'fruit' || f.cat === 'legume') { item.w = 0.6; item.cap = 80; }
        if (f.cat === 'oleagineux') { item.per = 10; item.cap = 12; }
        if (f.cat === 'option') { item.per = Math.min(Math.max(Number(f.per) || 1, 1), 50); item.unit = f.unit; }
        if (kcal !== null) item.kcal = kcal;
        var at = profile.custom.map(function (c) { return c.id; }).indexOf(id);
        if (at === -1) profile.custom.push(item); else profile.custom[at] = item;
        item.verified = Engine.signature(profile);
        save();
        ui.ing.cat = f.cat; ui.form = null;
        ui.notice = '« ' + name + ' » est enregistré.' + (Engine.allergyReason(item, profile) ? ' Il est exclu de tes recettes à cause de tes allergies.' : '');
        go('profil');
      } },
      h('h1', {}, f.id ? 'Vérifier l’ingrédient' : 'Ajouter un ingrédient'),
      h('label', { class: 'field' }, 'Nom', h('input', { type: 'text', maxlength: 40, value: f.name, 'data-key': 'fname', oninput: function (e) { f.name = e.target.value; f.sure = false; var c = document.getElementById('sure'); if (c) c.checked = false; } })),
      h('label', { class: 'field' }, 'Famille', h('select', { 'data-key': 'fcat', onchange: function (e) { f.cat = e.target.value; render(); } },
        CATEGORIES.map(function (c) { return h('option', { value: c.key, selected: c.key === f.cat }, c.one); }))),
      f.cat === 'option' ? h('div', { class: 'field-pair' },
        h('label', { class: 'field' }, 'Dose pour 33 cl', h('input', { type: 'number', min: 1, max: 50, value: f.per, inputmode: 'numeric', 'data-key': 'fper', oninput: function (e) { f.per = e.target.value; } })),
        h('label', { class: 'field' }, 'Unité', h('select', { 'data-key': 'funit', onchange: function (e) { f.unit = e.target.value; render(); } },
          [['g', 'grammes'], ['ml', 'millilitres'], ['pincee', 'pincées']].map(function (u) { return h('option', { value: u[0], selected: u[0] === f.unit }, u[1]); })))) : null,
      f.cat === 'option' && f.unit === 'pincee' ? null : h('label', { class: 'field' }, 'Calories pour 100 g ou 100 ml (facultatif)',
        h('input', { type: 'text', maxlength: 6, inputmode: 'decimal', value: f.kcal, 'data-key': 'fkcal', oninput: function (e) { f.kcal = e.target.value; } }),
        h('small', {}, 'Valeur en kcal lue sur l’étiquette. Sans elle, les calories des recettes qui l’utilisent ne sont pas calculées.')),
      h('fieldset', {}, h('legend', {}, 'Couleur dans le verre'), h('div', { class: 'swatches' }, SWATCHES.map(function (c, n) {
        var b = button('', 'swatch', function () { f.color = c; render(); }, { 'aria-pressed': String(f.color === c), 'aria-label': 'Couleur ' + (n + 1), 'data-key': 'sw' + n });
        b.style.background = c; return b;
      }))),
      h('fieldset', { class: 'allergen-box' }, h('legend', {}, 'Contient ou peut contenir'),
        h('p', { class: 'hint' }, 'Lis l’étiquette, y compris la mention « traces ». Ne coche rien seulement si aucun de ces allergènes n’y figure.'),
        checkList(keys, f.contains, dirty),
        detailsOpenIf(rareChecked, 'rareform', 'Autres allergènes', checkList(rareKeys, f.contains, dirty)),
        details('madeof', 'Composé aussi d’un ingrédient de la liste', checkList(parts, f.madeOf, dirty))),
      h('label', { class: 'check confirm' },
        h('input', { type: 'checkbox', id: 'sure', checked: f.sure, 'data-key': 'fsure', onchange: function (e) { f.sure = e.target.checked; if (f.error) { f.error = null; render(); } } }),
        h('span', {}, 'J’ai vérifié la composition : ce qui est coché est complet, y compris pour mes allergies.')),
      f.error ? h('p', { class: 'error', role: 'alert' }, f.error) : null,
      h('button', { type: 'submit', class: 'btn btn-green btn-wide' }, 'Enregistrer l’ingrédient'),
      button('Annuler', 'link-btn center', function () { ui.form = null; go('profil'); }));
  }

  /* ---------- allergies et profil ---------- */

  function allergenPicker(target, persist) {
    function chipFor(a) {
      var on = has(target.allergens, a.key);
      var linked = !on && LINKED[a.key] && has(target.allergens, LINKED[a.key]);
      return button([h('span', {}, a.label, linked ? h('small', {}, 'exclu aussi (allergie croisée)') : null)],
        'achip' + (linked ? ' linked' : ''), function () {
          if (on && persist && !window.confirm('Retirer « ' + a.label + ' » de tes allergies ?')) return;
          toggle(target.allergens, a.key); if (persist) save(); render();
        }, { 'aria-pressed': String(on), 'data-key': 'a' + a.key });
    }
    var nuts = ALLERGENS.filter(function (a) { return a.group === 'coque'; });
    var others = ALLERGENS.filter(function (a) { return a.group === 'autre' && !a.rare; });
    var rare = ALLERGENS.filter(function (a) { return a.rare; });
    var rareOn = rare.filter(function (a) { return has(target.allergens, a.key); }).length;
    var allNuts = nuts.every(function (a) { return has(target.allergens, a.key); });
    var parts = Engine.everyIngredient(target.custom ? target : profile).slice().sort(byName);
    return h('div', {},
      h('h3', {}, 'Fruits à coque'),
      h('div', { class: 'chips' },
        button('Tous les fruits à coque', 'achip achip-all', function () {
          if (allNuts && persist && !window.confirm('Retirer tous les fruits à coque de tes allergies ?')) return;
          nuts.forEach(function (a) { if (allNuts) target.allergens = target.allergens.filter(function (k) { return k !== a.key; }); else if (!has(target.allergens, a.key)) target.allergens.push(a.key); });
          if (persist) save(); render();
        }, { 'aria-pressed': String(allNuts), 'data-key': 'allnuts' }),
        nuts.map(chipFor)),
      h('h3', {}, 'Lait, arachide, soja, gluten…'),
      h('div', { class: 'chips' }, others.map(chipFor)),
      detailsOpenIf(rareOn, 'rare', 'Autres allergènes', h('div', {},
        h('p', { class: 'hint' }, 'Absents des ingrédients fournis. À cocher pour qu’ils soient écartés des ingrédients que tu ajoutes.'),
        h('div', { class: 'chips' }, rare.map(chipFor)))),
      details('precise', 'Un fruit, un légume ou un autre ingrédient précis' + (target.items.length ? ' (' + target.items.length + ' coché' + (target.items.length > 1 ? 's' : '') + ')' : ''),
        h('div', { class: 'checks' }, parts.map(function (i) {
          return h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: has(target.items, i.id), 'data-key': 'p' + i.id, onchange: function (e) {
              if (!e.target.checked && persist && !window.confirm('Retirer « ' + i.name + ' » de tes allergies ?')) { render(); return; }
              toggle(target.items, i.id); if (persist) save(); render();
            } }), h('span', {}, i.name));
        }))),
      h('p', { class: 'hint' }, 'Ton allergène n’apparaît nulle part ? L’application ne peut pas le prendre en compte : ne te fie pas à ses propositions pour celui-là.'));
  }

  function onboardingView() {
    var o = ui.onboard;
    if (!o.draft) o.draft = { allergens: profile.allergens.slice(), items: profile.items.slice(), custom: profile.custom };
    var count = o.draft.allergens.length + o.draft.items.length;
    function finish() {
      profile.allergens = o.choice === 'yes' ? o.draft.allergens : [];
      profile.items = o.choice === 'yes' ? o.draft.items : [];
      profile.confirmed = true; storageNote = null; save();
      ui.onboard = { choice: null, draft: null }; ui.open = {};
      go('accueil');
    }
    return h('div', { class: 'onboarding' },
      storageNote ? h('p', { class: 'error', role: 'alert' }, storageNote) : null,
      h('h1', {}, 'D’abord, tes allergies'),
      h('p', {}, 'Elles sont exclues de toutes les propositions. Elles restent sur ce téléphone et ne sont envoyées à personne.'),
      h('div', { class: 'choices', role: 'group', 'aria-label': 'As-tu des allergies ?' },
        button('J’ai une ou plusieurs allergies', 'choice choice-yes', function () { o.choice = 'yes'; render(); }, { 'aria-pressed': String(o.choice === 'yes'), 'data-key': 'yes' }),
        button('Je n’ai aucune allergie connue', 'choice', function () { o.choice = 'no'; render(); }, { 'aria-pressed': String(o.choice === 'no'), 'data-key': 'no' })),
      o.choice === 'yes' ? allergenPicker(o.draft, false) : null,
      o.choice ? h('div', { class: 'safety' },
        h('p', {}, 'L’application ne remplace ni un avis médical ni la lecture des étiquettes. Une trace peut suffire à provoquer une réaction grave.'),
        button(o.choice === 'no' ? 'Confirmer : aucune allergie' : (count ? 'Enregistrer mes allergies' : 'Coche au moins une allergie'),
          'btn btn-green btn-wide', finish, { disabled: o.choice === 'yes' && !count })) : null);
  }

  function installHelp() {
    return h('div', {},
      h('h3', {}, 'iPhone (Safari)'),
      h('ol', {}, h('li', {}, 'Ouvre le lien dans Safari.'), h('li', {}, 'Touche le bouton Partager.'), h('li', {}, 'Choisis « Sur l’écran d’accueil », puis « Ajouter ».')),
      h('p', { class: 'hint' }, 'Sur iPhone, l’icône ajoutée peut avoir sa propre mémoire : saisis tes allergies depuis cette icône et vérifie le bandeau en haut de l’écran.'),
      h('h3', {}, 'Android (Chrome)'),
      h('ol', {}, h('li', {}, 'Ouvre le lien dans Chrome.'), h('li', {}, 'Touche le menu à trois points.'), h('li', {}, 'Choisis « Ajouter à l’écran d’accueil » ou « Installer l’application ».')));
  }

  function SOURCES_LIST() {
    return h('ul', {},
          h('li', {}, 'Calories : Anses. 2025. Table de composition nutritionnelle des aliments Ciqual 2025. ', link('https://doi.org/10.57745/RDMHWY', 'https://doi.org/10.57745/RDMHWY'), '.'),
          h('li', {}, 'Le total est indicatif, arrondi à la dizaine et calculé sur les quantités affichées (1 ml compté pour 1 g). Les pincées, feuilles et gouttes ne sont pas comptées. La valeur réelle varie selon la maturité des fruits et les marques.'),
          h('li', {}, 'Valeurs retenues : lait de vache demi-écrémé, fromage blanc à 2-3 % de matière grasse, boisson à la noix de coco (et non le lait de coco de cuisine), chocolat noir à 70 % de cacao, noix de cajou et pistaches grillées sans sel. Lait de noisette, absent de la table Ciqual : moyenne indicative de 50 kcal pour 100 ml (les étiquettes varient selon les marques, d’environ 29 à 69 kcal).'),
          h('li', {}, 'Sirop d’agave : énergie non renseignée dans Ciqual, calculée à partir de ses glucides, protéines et lipides avec les coefficients du règlement (UE) n° 1169/2011, soit environ 318 kcal pour 100 g.'),
          h('li', {}, 'Catégories d’énergie, pour un verre de 33 cl (sur la valeur arrondie à la dizaine) : jusqu’à 100 kcal peu calorique, de 101 à 200 kcal moyennement calorique, de 201 à 300 kcal calorique, plus de 300 kcal très calorique.',
            h('ul', {},
              h('li', {}, '100 kcal pour 33 cl représentent environ 30 kcal pour 100 ml.'),
              h('li', {}, '200 kcal pour 33 cl représentent environ 61 kcal pour 100 ml.'),
              h('li', {}, '300 kcal pour 33 cl représentent environ 91 kcal pour 100 ml.')),
            'Ce sont des seuils pratiques de comparaison, pas des catégories nutritionnelles officielles.'),
          h('li', {}, 'Recettes : noms et dosages propres à mySMOOZIZ, recettes non goûtées. Les associations de fruits et légumes ont été relevées le 25/11/2026 sur des recettes publiées, notamment ', link('https://www.750g.com/recettes-boissons/smoothies/fruits/', '750g'), ', ', link('https://www.demotivateur.fr/food/recettes/categorie/smoothie', 'Demotivateur'), ' et ', link('https://www.vorwerk.com/fr/fr/c/vorwerk/astuces-recettes/blog/thermomix/recettes-quotidien/recette-de-smoothie', 'Vorwerk'), '. La liste complète est dans le fichier SOURCES.md.'),
          h('li', {}, 'Saisons : ADEME, ', link('https://github.com/incubateur-ademe/impactco2', 'projet Impact CO2'), ' (version de novembre 2026).'),
          h('li', {}, 'Allergènes : ', link('https://www.efsa.europa.eu/luFR/safe2eat/food-allergens', 'EFSA, les 14 allergènes de l’UE'), '.'),
          h('li', {}, 'Fruits à coque : ', link('https://www.larevuedupraticien.fr/article/allergies-aux-fruits-coque', 'La Revue du praticien'), '.'),
          h('li', {}, 'Allergies croisées : ', link('https://www.msdmanuals.com/fr/accueil/troubles-immunitaires/r%C3%A9actions-allergiques-et-autres-troubles-d-hypersensibilit%C3%A9/allergie-alimentaire', 'Manuel MSD'), '.'),
          h('li', {}, 'Pamplemousse : ', link('https://www.sante.fr/decryptage/nos-reponses/faut-il-vraiment-eviter-le-pamplemousse-lorsquon-prend-des-medicaments', 'Santé.fr'), '.'),
          h('li', {}, 'Urgence : ', link('https://www.has-sante.fr/jcms/c_1695744/', 'Haute Autorité de santé'), '.'));
  }

  function profileView() {
    var e = Engine.exclusions(profile);
    var cross = [];
    if (has(e.keys, 'cajou') || has(e.keys, 'pistache')) cross.push('Noix de cajou et pistache sont exclues ensemble.');
    if (has(e.keys, 'noix') || has(e.keys, 'pecan')) cross.push('Noix et noix de pécan sont exclues ensemble.');
    if (has(e.keys, 'latex') || ['banane', 'kiwi', 'avocat'].some(function (x) { return has(profile.items, x); })) cross.push('Latex, banane, kiwi et avocat peuvent se croiser. Coche ceux qui te concernent après avis de ton allergologue.');
    var tip = ui.open.tipcaution;

    return h('div', {},
      h('h1', {}, 'Mon profil'),
      h('section', { class: 'card-zone allergy-zone', 'aria-labelledby': 'al' }, h('h2', { id: 'al' }, 'Mes allergies'),
        h('p', { class: 'hint' }, 'Exclues de toutes les recettes, sans exception.'),
        allergenPicker(profile, true),
        cross.length ? h('ul', { class: 'cross' }, cross.map(function (t) { return h('li', {}, t); })) : null,
        details('pollen', 'Allergie au pollen de bouleau ?', h('p', {}, 'Elle s’accompagne parfois de réactions à la pomme, l’amande, la carotte, le céleri, la cerise, la noisette, le kiwi, la pêche, la poire et la prune. L’application ne les exclut pas d’office : coche ceux qui te concernent.')),
        h('div', { class: 'emergency' }, h('strong', {}, 'Réaction grave ? '), 'Utilise l’adrénaline auto-injectable si elle t’est prescrite et appelle le ',
          h('a', { href: 'tel:15' }, '15'), ' ou le ', h('a', { href: 'tel:112' }, '112'), '.')),
      tasteSection(),
      h('section', { class: 'card-zone', 'aria-labelledby': 'rg' }, h('h2', { id: 'rg' }, 'Réglages'),
        h('h3', {}, 'Taille de verre par défaut'), sizePicker(),
        e.nutRisk ? h('div', {},
          h('div', { class: 'trow' },
            h('span', { class: 'nm' }, 'Exclure aussi les produits à risque de traces',
              h('span', { class: 'info' }, button('i', '', function () { ui.open.tipcaution = !ui.open.tipcaution; render(); },
                { 'aria-label': 'Explication', 'aria-expanded': String(!!tip), title: 'Pourquoi ce réglage ?', 'data-key': 'tipbtn' }))),
            h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!!profile.caution), 'aria-label': 'Exclure aussi les produits à risque de traces', 'data-key': 'caution',
              onclick: function () {
                var turnOn = !profile.caution;
                if (!turnOn && !window.confirm('Désactiver cette protection ? Des oléagineux susceptibles de contenir des traces pourront être proposés.')) return;
                profile.caution = turnOn; save(); render();
              } })),
          tip ? h('p', { class: 'info-text', role: 'status' }, 'Si tu es allergique à l’arachide ou à un fruit à coque, les autres fruits à coque, leurs laits, le chocolat et le cacao sont aussi exclus, car ils peuvent contenir des traces. Les graines de chia restent proposées.') : null) : null),
      h('section', { class: 'card-zone' }, details('install', 'Mettre mySMOOZIZ sur l’écran d’accueil', installHelp()),
        details('privacy', 'Mes données', h('p', {}, 'Allergies, goûts et ingrédients ajoutés sont enregistrés uniquement dans ce navigateur. Chaque personne a les siens. Ils ne se synchronisent pas entre appareils et disparaissent si tu effaces les données du navigateur.'),
          h('p', {}, 'Le site est hébergé par GitHub, qui enregistre l’adresse IP des visiteurs pour des raisons de sécurité. Tes allergies ne lui sont pas transmises.')),
        details('sources', 'Sources', SOURCES_LIST())),
      button('Effacer toutes mes données', 'btn btn-red', function () {
        if (!window.confirm('Effacer allergies, goûts et ingrédients ajoutés sur ce téléphone ?')) return;
        try { window.localStorage.removeItem(KEY); } catch (err) { /* rien à effacer */ }
        location.hash = ''; location.reload();
      }),
      h('p', { class: 'hint' }, 'mySMOOZIZ, ' + VERSION));
  }

  /* ---------- rendu ---------- */

  var VIEWS = {
    accueil: homeView, composer: composeView, idees: ideasView, favoris: favoritesView, surprise: surpriseView,
    ingredients: profileView, ajouter: formView, profil: profileView,
    recette: function () {
      if (!ui.recipe) return ideasView();
      return h('div', {}, backButton(), recipeView(ui.recipe, false));
    }
  };

  function render() {
    var app = document.getElementById('app');
    var focus = document.activeElement && document.activeElement.getAttribute && document.activeElement.getAttribute('data-key');
    var y = window.scrollY;
    MONTH = new Date().getMonth();
    var r = route();
    if (!VIEWS[r]) r = 'accueil';
    var content, chrome = profile.confirmed;
    try { content = chrome ? VIEWS[r]() : onboardingView(); }
    catch (err) {
      console.error(err);
      content = h('div', { class: 'empty', role: 'alert' }, h('h1', {}, 'Affichage impossible'),
        h('p', {}, 'Par sécurité, aucune recette n’est montrée. Fermez puis rouvrez l’application.'));
    }
    app.replaceChildren(
      h('header', { class: 'top' }, logo()),
      chrome && storageNote ? h('p', { class: 'error', role: 'alert' }, storageNote) : '',
      chrome ? allergyBanner() : '',
      h('main', {}, content),
      chrome && r !== 'composer' ? nav(r === 'favoris' || r === 'recette' ? 'idees' : r) : '');
    fitChips();
    window.scrollTo(0, y);
    if (focus) {
      var el = app.querySelector('[data-key="' + focus + '"]');
      if (el) el.focus({ preventScroll: true });
    }
  }

  window.addEventListener('hashchange', function () {
    render();
    /* Retour d'une recette : on revient à l'endroit de la liste. */
    var back = route() === 'idees' ? ui.ideas.scroll : null;
    if (route() !== 'recette') ui.ideas.scroll = null;
    window.scrollTo(0, back || 0);
  });
  /* Appli restée ouverte d'un mois sur l'autre : mise à jour au retour à l'écran. */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && new Date().getMonth() !== MONTH) render();
  });
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || e.key === null) { profile = load(); render(); }
  });

  render();

  window.addEventListener('resize', fitChips);
  if (document.fonts) {
    document.fonts.ready.then(fitChips);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fitChips);
  }

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () { /* l'appli reste utilisable en ligne */ });
  }
})();

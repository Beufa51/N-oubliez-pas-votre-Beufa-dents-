/* Collection de cartes, journal des brossages (matin / soir, séries) et rendu des cartes.
   Tout reste sur le téléphone (localStorage). Exposé sur window.BeufaJeu. */
(() => {
  "use strict";

  /* ---------- les cartes du jour : une par jour, avec un thème par mois ----------
     Beufa dents (une de ses poses) + un objet du thème + un chapeau + une déco, sur les couleurs du mois.
     Le 1er décembre on gagne la carte du 1er décembre, etc. ; l'album montre chaque mois comme un calendrier. */
  const MOIS = [
    { nom: "janvier", theme: "Nouvel An", c: [["#1d3557", "#a8dadc"], ["#3a0ca3", "#f0c3ff"]], chapeaux: ["🎩", "", "👑", ""], decos: ["🎆", "✨", "🎇", "🥂"],
      objets: "🎉 La fête|🎆 Le feu d'artifice|🥳 Bonne année|🎊 Les cotillons|⏰ Minuit pile|🍾 Le champagne des grands|🥤 Le cocktail des petits|🎈 Les ballons|👑 La galette des rois|🎁 Les étrennes|📅 Le nouveau calendrier|📝 Les bonnes résolutions|🎶 La chanson du Nouvel An|🕺 La danse|🪩 La boule disco|🎺 La trompette|🥁 Le tambour|🌟 L'étoile du 1er janvier|⛄ Le bonhomme de neige|🧣 L'écharpe|🧤 Les gants|❄️ Le flocon|☕ Le chocolat chaud|🍊 La clémentine|📸 La photo de famille|🎲 Le jeu de société|🧩 Le puzzle|💌 La carte de vœux|🌙 La nuit étoilée|🐉 Le dragon du Nouvel An chinois|🧧 L'enveloppe rouge" },
    { nom: "février", theme: "Ski", c: [["#0077b6", "#caf0f8"], ["#48cae4", "#ffffff"]], chapeaux: ["", "⛑️", "🧢", ""], decos: ["❄️", "🏔️", "🌨️", "⛷️"],
      objets: "⛷️ Le skieur|🏂 Le snowboard|🎿 Les skis|🛷 La luge|⛸️ Les patins|🏔️ La montagne|🚡 Le téléphérique|🚠 Le télésiège|⛄ Le bonhomme de neige|❄️ Le flocon|🧤 Les gants|🧣 L'écharpe|🥽 Le masque de ski|🏅 La médaille|🏆 La coupe|🧀 La raclette|🫕 La fondue|☕ Le chocolat chaud|🥞 Les crêpes de la Chandeleur|💘 La Saint-Valentin|🎭 Le carnaval|🐧 Le pingouin|🦌 Le cerf|🐻‍❄️ L'ours polaire|🦊 Le renard des neiges|🌨️ La tempête de neige|🏠 Le chalet|🔥 Le feu de cheminée|🗻 Le sommet|🌄 Le lever de soleil" },
    { nom: "mars", theme: "Printemps", c: [["#2d6a4f", "#d8f3dc"], ["#52b788", "#fff3b0"]], chapeaux: ["👒", "", "🧢", ""], decos: ["🌸", "🌱", "🦋", "🌼"],
      objets: "🌷 La tulipe|🌼 La marguerite|🌸 Le cerisier en fleur|🌱 La pousse|🦋 Le papillon|🐝 L'abeille|🐞 La coccinelle|🐌 L'escargot|🐛 La chenille|🐦 L'oiseau|🪺 Le nid|🌈 L'arc-en-ciel|☔ Le parapluie|🌦️ La giboulée|🪁 Le cerf-volant|🚲 Le vélo|🍀 Le trèfle porte-bonheur|🌳 L'arbre|🐸 La grenouille|🦔 Le hérisson|🐇 Le lapin|🐣 Le poussin|🌻 Le tournesol|🍓 La fraise|🥕 La carotte|💐 Le bouquet|🐿️ L'écureuil|☀️ Le soleil|🌿 La feuille|🪴 La plante|🎨 La peinture" },
    { nom: "avril", theme: "Pâques", c: [["#9d4edd", "#ffe5ec"], ["#ff8fab", "#fff1b8"]], chapeaux: ["🐰", "", "👒", ""], decos: ["🥚", "🌸", "🐣", "🍫"],
      objets: "🥚 L'œuf de Pâques|🐰 Le lapin de Pâques|🐣 Le poussin|🍫 Le chocolat|🧺 Le panier|🔔 Les cloches|🐔 La poule|🐟 Le poisson d'avril|🌷 La tulipe|🌸 La fleur|🦆 Le canard|🐑 L'agneau|🥕 La carotte|🍬 Le bonbon|🎀 Le ruban|🎨 L'œuf peint|🪺 Le nid|🌳 La chasse aux œufs|🦋 Le papillon|🌈 L'arc-en-ciel|☔ La pluie d'avril|🐝 L'abeille|🍰 Le gâteau|🥐 Le croissant|🧁 Le cupcake|🎁 La surprise|🐤 Le petit poussin|🍭 La sucette|🌞 Le soleil de Pâques|🪻 La jacinthe" },
    { nom: "mai", theme: "Au jardin", c: [["#4f772d", "#ecf39e"], ["#90be6d", "#fefae0"]], chapeaux: ["👒", "", "🧢", ""], decos: ["🌻", "🐝", "🌿", "☀️"],
      objets: "🌻 Le tournesol|🍓 La fraise|🥕 La carotte|🍅 La tomate|🥬 La salade|🫛 Les petits pois|🌽 Le maïs|🪴 Le pot de fleurs|💧 L'arrosoir|🧑‍🌾 Le jardinier|🐝 L'abeille|🐞 La coccinelle|🐌 L'escargot|🪱 Le ver de terre|🦋 Le papillon|🐦 Le merle|🌳 Le pommier|🍒 Les cerises|🌹 La rose|🌷 Le muguet du 1er mai|🏡 La cabane|🪺 Le nichoir|🦔 Le hérisson|🐸 La grenouille|🪷 Le nénuphar|🥒 Le concombre|🍋 Le citron|🫐 Les myrtilles|🌾 Le blé|🚜 Le tracteur|🧺 Le pique-nique" },
    { nom: "juin", theme: "Plage", c: [["#0096c7", "#ffe8a3"], ["#00b4d8", "#fff5d6"]], chapeaux: ["🕶️", "👒", "🧢", ""], decos: ["🌊", "☀️", "🐚", "🌴"],
      objets: "🏖️ La plage|🌊 La vague|🏄 Le surf|🐚 Le coquillage|🦀 Le crabe|🐠 Le poisson|🐬 Le dauphin|🐙 La pieuvre|🦈 Le requin|🐳 La baleine|⛱️ Le parasol|🩴 Les tongs|🕶️ Les lunettes de soleil|🍦 La glace|🍉 La pastèque|🥥 La noix de coco|🌴 Le palmier|⛵ Le voilier|🚤 Le bateau|🏝️ L'île|🪣 Le seau|🏰 Le château de sable|🤿 Le masque de plongée|🐢 La tortue|⭐ L'étoile de mer|🦞 Le homard|🪸 Le corail|🎶 La fête de la musique|🍹 Le jus de fruit|🌅 Le coucher de soleil" },
    { nom: "juillet", theme: "Vacances", c: [["#f77f00", "#fcbf49"], ["#e63946", "#ffd6a5"]], chapeaux: ["🕶️", "🧢", "👒", ""], decos: ["☀️", "✈️", "🎆", "🌴"],
      objets: "✈️ L'avion|🧳 La valise|🗺️ La carte|🧭 La boussole|🚗 La voiture|🚂 Le train|🚢 Le paquebot|🏕️ Le camping|🎢 Les montagnes russes|🎡 La grande roue|🎠 Le manège|🎆 Le feu d'artifice du 14 juillet|🇫🇷 Le 14 Juillet|🍦 La glace|🍧 Le sorbet|🏊 La piscine|🤽 Le water-polo|🛟 La bouée|🚴 Le Tour de France|📸 L'appareil photo|🗼 La tour Eiffel|🏰 Le château|🦒 La girafe du zoo|🐘 L'éléphant|🦁 Le lion|🌻 Le champ de tournesols|🍑 La pêche|🍉 La pastèque|🎒 Le sac à dos|🌞 Le grand soleil|📮 La carte postale" },
    { nom: "août", theme: "Camping", c: [["#6a4c2a", "#e9d5a7"], ["#386641", "#f2e8cf"]], chapeaux: ["🧢", "👒", "", "🪖"], decos: ["🌲", "⛺", "🌙", "🔥"],
      objets: "⛺ La tente|🔥 Le feu de camp|🍢 Les brochettes|🌭 La saucisse grillée|🍡 Les chamallows grillés|🔦 La lampe torche|🌲 La forêt|🏞️ La rivière|🎣 La pêche|🛶 Le canoë|🥾 La randonnée|🗻 La montagne|🦉 Le hibou|🦊 Le renard|🦌 Le cerf|🐿️ L'écureuil|🐻 L'ours|🦝 Le raton laveur|🌙 La lune|⭐ L'étoile filante|🌌 La voie lactée|🔭 Le télescope|🧭 La boussole|🗺️ La carte au trésor|🎸 La guitare|🪵 Le bois|🍄 Le champignon|🫐 Les myrtilles|🦗 Le grillon|🐸 La grenouille|🌄 Le petit matin" },
    { nom: "septembre", theme: "La rentrée", c: [["#3a506b", "#b8c7da"], ["#f4a261", "#fff1d6"]], chapeaux: ["🎓", "🧢", "", "👒"], decos: ["📚", "✏️", "🍎", "🍂"],
      objets: "🎒 Le cartable|✏️ Le crayon|🖍️ Les crayons de couleur|📐 L'équerre|📏 La règle|✂️ Les ciseaux|📚 Les livres|📓 Le cahier|🖊️ Le stylo|🧮 Le boulier|🔬 Le microscope|🧪 L'expérience|🌍 Le globe|🎨 La peinture|🎵 La musique|⚽ Le foot à la récré|🏀 Le basket|🚌 Le bus scolaire|🍎 La pomme|🥪 Le goûter|🧃 Le jus de pomme|🏫 L'école|👩‍🏫 La maîtresse|🔤 L'alphabet|🔢 Les chiffres|🧩 Le puzzle|💡 La bonne idée|📎 Le trombone|🍇 Le raisin|🍂 La feuille d'automne" },
    { nom: "octobre", theme: "Halloween", c: [["#ff6d00", "#ffd8a8"], ["#5a189a", "#ffb703"]], chapeaux: ["🎃", "🧙", "", "🎩"], decos: ["🦇", "🕸️", "🌕", "👻"],
      objets: "🎃 La citrouille|👻 Le fantôme|🦇 La chauve-souris|🕷️ L'araignée|🕸️ La toile|🧙 La sorcière|🧹 Le balai|🍬 Les bonbons|🍭 La sucette|🍫 Le chocolat|🐈‍⬛ Le chat noir|🦉 Le hibou|🌕 La pleine lune|🏚️ La maison hantée|💀 Le squelette rigolo|🧛 Le vampire|🧟 Le zombie|🧌 Le troll|🔮 La boule de cristal|🪄 La baguette magique|🕯️ La bougie|🍂 Les feuilles mortes|🍁 La feuille d'érable|🌰 La châtaigne|🍄 Le champignon|🍏 La pomme d'amour|🎭 Le déguisement|🗝️ La clé mystère|📜 Le grimoire|🐺 Le loup-garou|🌙 La nuit d'Halloween" },
    { nom: "novembre", theme: "Automne", c: [["#bc6c25", "#fefae0"], ["#9c6644", "#ede0d4"]], chapeaux: ["🧢", "", "👒", "🎩"], decos: ["🍂", "🍁", "🌧️", "🍄"],
      objets: "🍂 Les feuilles mortes|🍁 La feuille d'érable|🌰 La châtaigne|🍄 Le champignon|🦔 Le hérisson|🐿️ L'écureuil|🦊 Le renard|🦉 La chouette|🌧️ La pluie|☔ Le parapluie|🥾 Les bottes|🧥 Le manteau|🧣 L'écharpe|🍎 La pomme|🍐 La poire|🎃 Le potiron|🥧 La tarte|🍲 La soupe|☕ Le chocolat chaud|🫖 La tisane|📖 L'histoire du soir|🧶 Le tricot|🕯️ La bougie|🌫️ Le brouillard|🌬️ Le vent|🪁 Le cerf-volant|🐻 L'ours qui hiberne|🦢 Le cygne|🌳 Le grand chêne|🍇 Les vendanges" },
    { nom: "décembre", theme: "Noël", c: [["#c1121f", "#fdf0d5"], ["#2d6a4f", "#ffe8e8"]], chapeaux: ["🎅", "", "👑", "🎩"], decos: ["❄️", "⭐", "✨", "🔔"],
      objets: "🎄 Le sapin|🎁 Le cadeau|🦌 Le renne|🛷 Le traîneau|⛄ Le bonhomme de neige|🔔 La clochette|⭐ L'étoile du sapin|🕯️ La bougie|🧦 La chaussette|🍪 Les biscuits|🥛 Le verre de lait|🍬 Le sucre d'orge|🍫 Le calendrier de l'Avent|🎅 Le Père Noël|🤶 La Mère Noël|🧝 Le lutin|❄️ Le flocon|🏠 La cheminée|🎶 Les chants de Noël|🎀 Le ruban|🧸 L'ours en peluche|🚂 Le petit train|🪀 Le yoyo|🥁 Le tambour|🌟 La bonne étoile|🏔️ Le pôle Nord|🐻‍❄️ L'ours polaire|🐧 Le pingouin|🍰 La bûche de Noël|✉️ La lettre au Père Noël|🎆 Le réveillon" }
  ];
  const POSES_CARTE = ["pouce", "main-levee", "coeur", "mains-hanches", "pointe-du-doigt", "pensif", "bras-croises"];
  const nbJoursMois = (a, m) => new Date(a, m + 1, 0).getDate();
  function carteDuJour(d = new Date()) {
    const a = d.getFullYear(), m = d.getMonth(), j = d.getDate(), t = MOIS[m];
    const objets = t.objets.split("|"), o = objets[(j - 1) % objets.length], k = o.indexOf(" ");
    const [c1, c2] = t.c[j % t.c.length];
    return { id: cleJour(d), annee: a, mois: m, jour: j, date: (j === 1 ? "1er" : j) + " " + t.nom, theme: t.theme,
      nom: o.slice(k + 1), objet: o.slice(0, k), pose: POSES_CARTE[(j * 3 + m) % POSES_CARTE.length],
      chapeau: t.chapeaux[(j + m) % t.chapeaux.length], deco: t.decos[j % t.decos.length], c1, c2 };
  }
  // toutes les cartes d'un mois (pour l'album-calendrier)
  const cartesDuMois = (a, m) => Array.from({ length: nbJoursMois(a, m) }, (_, i) => carteDuJour(new Date(a, m, i + 1)));
  const themeDuMois = m => MOIS[m];
  const IMG = p => `assets/mascotte/png/pose-${p}.png`;

  /* ---------- profils : plusieurs personnes sur le même téléphone ----------
     { actif: id, liste: [{ id, prenom, age }] } ; chaque profil a son propre journal. */
  const CLE_PROFILS = "beufa-profils";
  const lireBrut = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const ecrireBrut = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  function profils() {
    let p = lireBrut(CLE_PROFILS);
    if (!p || !Array.isArray(p.liste)) {
      p = { actif: null, liste: [] };
      // reprise de l'ancienne version (un seul prénom, un seul journal)
      const ancienPrenom = lireBrut("beufa-prenom"), ancienJournal = lireBrut("beufa-journal");
      if (ancienPrenom || ancienJournal) {
        const id = "p" + Date.now().toString(36);
        p.liste.push({ id, prenom: String(ancienPrenom || "Moi").slice(0, 16), age: null });
        p.actif = id;
        if (ancienJournal) ecrireBrut("beufa-journal-" + id, ancienJournal);
        try { localStorage.removeItem("beufa-journal"); localStorage.removeItem("beufa-prenom"); } catch (e) {}
      }
      ecrireBrut(CLE_PROFILS, p);
    }
    if (!p.liste.some(x => x.id === p.actif)) p.actif = p.liste[0] ? p.liste[0].id : null;
    return p;
  }
  const profilActif = () => { const p = profils(); return p.liste.find(x => x.id === p.actif) || null; };
  function choisirProfil(id) { const p = profils(); if (p.liste.some(x => x.id === id)) { p.actif = id; ecrireBrut(CLE_PROFILS, p); } }
  function enregistrerProfil({ id, prenom, age }) {
    const p = profils();
    let x = id && p.liste.find(y => y.id === id);
    if (!x) { x = { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }; p.liste.push(x); }
    x.prenom = String(prenom || "").trim().slice(0, 16) || "Moi";
    x.age = Number.isFinite(age) ? age : null;
    p.actif = x.id; ecrireBrut(CLE_PROFILS, p);
    return x;
  }
  function supprimerProfil(id) {
    const p = profils();
    p.liste = p.liste.filter(x => x.id !== id);
    if (p.actif === id) p.actif = p.liste[0] ? p.liste[0].id : null;
    ecrireBrut(CLE_PROFILS, p);
    try { localStorage.removeItem("beufa-journal-" + id); } catch (e) {}
  }
  // derniers réglages choisis (mode, durée, caméra, photos), retenus pour chaque utilisateur
  function reglerProfil(id, r) {
    const p = profils(), x = p.liste.find(y => y.id === id);
    if (!x) return;
    x.reglages = Object.assign({}, x.reglages, r); ecrireBrut(CLE_PROFILS, p);
  }
  // au-dessus de 16 ans, Beufa change de ton
  const estAdulte = (x = profilActif()) => !!x && x.age > 16;

  /* ---------- journal (celui du profil actif) ---------- */
  const cle = () => "beufa-journal-" + ((profilActif() || {}).id || "invite");
  function lire() {
    let j = lireBrut(cle());
    j = j && typeof j === "object" ? j : {};
    j.jours = j.jours || {}; j.cartes = j.cartes || {};
    j.microbes = j.microbes || 0; j.brossages = j.brossages || 0; j.record = j.record || 0;
    return j;
  }
  function ecrire(j) { ecrireBrut(cle(), j); }

  const cleJour = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const veille = d => { const x = new Date(d); x.setDate(x.getDate() - 1); return x; };
  const moment = (d = new Date()) => (d.getHours() >= 4 && d.getHours() < 15 ? "matin" : "soir");

  // nombre de jours d'affilée avec au moins un brossage (aujourd'hui compris, ou jusqu'à hier)
  function serie(j = lire(), auj = new Date()) {
    let d = j.jours[cleJour(auj)] ? auj : veille(auj), n = 0;
    while (j.jours[cleJour(d)]) { n++; d = veille(d); }
    return n;
  }
  // la série qu'on aura après le brossage en cours
  function serieApres(j = lire(), auj = new Date()) {
    return j.jours[cleJour(auj)] ? serie(j, auj) : (j.jours[cleJour(veille(auj))] ? serie(j, auj) : 0) + 1;
  }

  // la carte gagnée aujourd'hui : celle du jour
  const choisirCarte = () => carteDuJour(new Date());

  // enregistre un brossage terminé ; renvoie ce qu'il y a à fêter
  function enregistrer({ carte, microbes }) {
    const j = lire(), auj = new Date(), k = cleJour(auj);
    const jour = j.jours[k] = j.jours[k] || {};
    jour[moment(auj)] = true;
    j.brossages++; j.microbes += microbes || 0;
    const nouvelle = !j.cartes[carte.id];
    j.cartes[carte.id] = (j.cartes[carte.id] || 0) + 1;
    const s = serie(j, auj);
    j.record = Math.max(j.record, s);
    ecrire(j);
    return { nouvelle, serie: s, exemplaires: j.cartes[carte.id], deuxFois: jour.matin && jour.soir };
  }

  /* ---------- rendu d'une carte ---------- */
  function carteEl(c, { cachee = false, compte = 0 } = {}) {
    const d = document.createElement("div");
    d.className = "carte-beufa" + (cachee ? " cachee" : "");
    d.style.setProperty("--c1", c.c1); d.style.setProperty("--c2", c.c2);
    const fig = document.createElement("div"); fig.className = "beufa-fig";
    const im = new Image(); im.src = IMG(c.pose); im.alt = ""; fig.appendChild(im);
    if (c.chapeau && !cachee) { const h = document.createElement("span"); h.className = "chapeau"; h.textContent = c.chapeau; fig.appendChild(h); }
    d.appendChild(fig);
    if (!cachee) {
      const o = document.createElement("span"); o.className = "objet"; o.textContent = c.objet; d.appendChild(o);
      const e = document.createElement("span"); e.className = "deco"; e.textContent = c.deco; d.appendChild(e);
    }
    const n = document.createElement("div"); n.className = "carte-nom"; n.textContent = cachee ? "?" : c.nom; d.appendChild(n);
    if (c.date) { const r = document.createElement("span"); r.className = "carte-date"; r.textContent = c.jour; d.appendChild(r); }
    if (compte > 1) { const x = document.createElement("span"); x.className = "carte-compte"; x.textContent = "×" + compte; d.appendChild(x); }
    d.setAttribute("role", "img"); d.setAttribute("aria-label", cachee ? `Carte du ${c.date} pas gagnée` : `${c.nom}, carte du ${c.date}`);
    return d;
  }

  window.BeufaJeu = {
    carteDuJour, cartesDuMois, themeDuMois, lire, serie, serieApres, choisirCarte, enregistrer, carteEl, cleJour, moment,
    profils, profilActif, choisirProfil, enregistrerProfil, supprimerProfil, estAdulte, reglerProfil
  };
})();

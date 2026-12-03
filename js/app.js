(() => {
  "use strict";

  /* ---------- réglages ---------- */
  const PAUSE_TOUTES_LES = 30;   // secondes de brossage entre deux pauses
  const PAUSE_DUREE = 3;         // secondes de pause
  // ?vitesse=10 accélère le temps (pratique pour tester)
  const VITESSE = Math.max(1, Number(new URLSearchParams(location.search).get("vitesse")) || 1);
  const DET = window.BeufaDetection;   // détection du brossage (js/detection.js)
  const INC = window.BeufaIncrustation; // la personne détourée dans le décor (js/incrustation.js)
  /* Détection du brossage : coupée un temps (trop lourde avec le détourage en direct), remise avec la fenêtre caméra.
     false = le brossage suit le schéma, chrono normal, pas de « Ma brosse ». */
  const DETECTION_BROSSAGE = true;

  const ZONES = ["Haut gauche", "Haut droite", "Bas droite", "Bas gauche"];
  const FACES = ["Face extérieure", "Face intérieure", "Surface de mastication"];
  const IMG = p => `assets/mascotte/png/pose-${p}.png`;
  const ASTUCES = [
    "Petits cercles doux sur le devant des dents",
    "Passe derrière les dents, tout doucement",
    "Petits va-et-vient sur le dessus des dents"
  ];
  const TOUTES_POSES = ["pouce", "coeur", "main-levee", "pointe-du-doigt", "pensif", "bras-croises", "mains-hanches"];
  /* ---------- deux tons : enfant, et adulte (au-dessus de 16 ans) ---------- */
  const TONS = {
    enfant: {
      // mini-défis lancés à chaque changement de zone (faisables en brossant)
      defis: [
        "Brosse en faisant les gros yeux !", "Brosse sur un seul pied !", "Petits cercles comme un robot : bip, bip !",
        "Brosse en dansant !", "Brosse en faisant un clin d'œil !", "Brosse au ralenti, tout doux !",
        "Lève les sourcils en brossant !", "Brosse en marchant sur place !", "Brosse en faisant le dos rond comme un chat !"
      ],
      bravos: ["Super !", "Bien joué !", "Continue comme ça !", "Tu gères !", "Ça brille déjà !"],
      reactions: ["Trop bien !", "Magnifique !", "Quelle star !", "Top photo !", "On est trop beaux !"],
      bulles: ["Dents de star !", "Équipe Beufa !", "On brille !", "Trop stylé !", "Sourire XXL !"],
      microbes: "microbes vaincus",
      fin: (n, carte, nouvelle) => ` Tu as vaincu ${n} microbes, et tu gagnes la carte ${carte}${nouvelle ? "" : ", encore elle"} !`,
      serie: n => ` ${n} jours d'affilée, continue !`
    },
    adulte: {
      defis: [
        "Brosse avec ta main gauche… ou droite, l'autre quoi !", "Brosse comme dans une pub de dentifrice, regard caméra.",
        "Équilibre sur un pied, version yoga.", "Lève un sourcil, façon agent secret.", "Quelques squats en brossant, pourquoi pas ?",
        "Petits cercles lents : c'est ta méditation du jour.", "Dos droit, épaules basses : posture de champion.",
        "Brosse en fredonnant ta chanson préférée dans ta tête.", "Fixe ton reflet avec un air très sérieux."
      ],
      bravos: ["Impeccable.", "Belle technique.", "Rien à redire.", "Travail de pro.", "Ton dentiste serait fier."],
      reactions: ["Photo de couverture !", "Classe.", "On dirait une pub !", "Parfait.", "Celle-là, on l'encadre."],
      bulles: ["Sourire de pub !", "Duo de choc", "Brossage validé", "La classe", "Team Beufa"],
      microbes: "bactéries éliminées",
      fin: (n, carte, nouvelle) => ` ${n} bactéries éliminées. ${nouvelle ? "Nouvelle carte" : "Encore une fois la carte"} : ${carte}.`,
      serie: n => ` ${n} jours d'affilée, belle régularité.`
    }
  };
  const ton = () => TONS[window.BeufaJeu.estAdulte() ? "adulte" : "enfant"];
  const hasard = t => t[Math.floor(Math.random() * t.length)];

  /* ---------- mode Beufa dents : gabarits de montage ----------
     Chaque pose = image de la mascotte (le geste à faire) + photo détourée du créateur
     (facultative : assets/createur/<id>.png, sinon la mascotte prend sa place)
     + côté où se tient le partenaire (l'utilisateur se place de l'autre côté). */
  const POSE_PREP = 4;            // la pose expliquée en plein écran (s)
  /* Placement : caméra visible, la tête dans l'ovale. Avec la détection du visage, des consignes en direct
     (« Recule », « Va à droite »…) et le 3-2-1 ne démarre que quand on est bien placé depuis PLACE_OK s
     (au plus tôt après PLACE_MIN s, au plus tard après PLACE_MAX s). Sans détection : PLACE_SANS s. */
  const PLACE_MIN = 2, PLACE_OK = 1, PLACE_MAX = 12, PLACE_SANS = 7;
  const POSE_COMPTE = 3;          // 3-2-1 avant la photo (s)
  const POSE_APRES = 1.8;         // aperçu de la photo + réaction de Beufa (s)
  /* photo : où est la tête du créateur sur sa photo détourée (assets/createur/<id>.webp)
       tete = [haut des cheveux, menton, centre horizontal] en fraction de l'image ;
     et comment la placer sur la photo de l'utilisateur (unités = hauteur de la photo) :
       hh = hauteur de sa tête, top = haut de sa tête, dx = distance du bord à son visage.
     Sa photo est toujours collée en bas (le corps est coupé par le bord, comme sur une vraie photo).
     Avec une photo du créateur, l'utilisateur fait l'AUTRE MOITIÉ du geste (consigne), guidé par l'ombre
     du créateur et une cible (cible = point de sa photo où l'utilisateur doit mettre la main, en fraction).
     geste = consigne sans le créateur (pauses du mode Classique, ou photo absente). */
  const POSES_BEUFA = [
    { id: "high-five", nom: "High five", contour: true, video: 34, mascotte: "main-levee", cote: "droite", emoji: "✋",
      consigne: "Tape dans ma main : high five !", geste: "Lève la main : high five !",
      cible: { x: .153, y: 0.186, texte: "ta main ici" },
      photo: { tete: [0.06, 0.285, .637], hh: .24, top: .15, dx: .17 }, bouche: [0.582, 0.234, 0.088],
      main: { x: .153, y: 0.186, taille: .0844, contact: "paume" } },
    { id: "check-poing", nom: "Check", contour: true, video: 37, mascotte: "main-levee", cote: "droite", emoji: "👊",
      consigne: "Ton poing contre le mien : check !", geste: "Tends ton poing : check !",
      cible: { x: .137, y: 0.401, texte: "ton poing ici" },
      photo: { tete: [0.079, 0.308, .692], hh: .24, top: .15, dx: .17 }, bouche: [0.621, 0.255, 0.113],
      main: { x: .137, y: 0.401, taille: .1353, contact: "poing" } },
    { id: "pouce", nom: "Victoire", contour: true, video: 28, mascotte: "pouce", cote: "droite", emoji: "✌️",
      consigne: "Double V comme moi, et ton plus beau sourire !", geste: "Pouce en l'air !",
      photo: { tete: [.239, .394, .57], hh: .24, top: .15, dx: .17, entier: true }, bouche: [0.573, 0.354, 0.064] },
    { id: "cool", nom: "Cool", contour: true, video: 32, mascotte: "pouce", cote: "droite", emoji: "🤙",
      consigne: "Fais le signe « cool » comme moi !", geste: "Fais le signe cool !",
      photo: { tete: [0.139, 0.326, .438], hh: .24, top: .15, dx: .17 }, bouche: [0.472, 0.279, 0.081] },
    { id: "coeur", nom: "Cœur", contour: true, video: 33, mascotte: "coeur", cote: "droite", emoji: "🫶",
      consigne: "Fais un cœur avec tes mains, comme moi !", geste: "Fais un cœur avec tes mains",
      photo: { tete: [0.189, 0.362, .338], hh: .24, top: .15, dx: .17, entier: true }, bouche: [0.375, 0.319, 0.084] },
    { id: "pointe", nom: "Montre du doigt", contour: true, video: 34, mascotte: "pointe-du-doigt", cote: "droite", emoji: "👉",
      consigne: "Montre-moi du doigt !", geste: "Montre-moi du doigt !",
      photo: { tete: [0.097, 0.309, .66], hh: .24, top: .15, dx: .17 }, bouche: [0.607, 0.258, 0.089] },
    { id: "pensif", nom: "Pensif", contour: true, video: 32, mascotte: "pensif", cote: "droite", emoji: "🤔",
      consigne: "Main au menton, l'air pensif, comme moi !", geste: "Prends l'air pensif…",
      photo: { tete: [.23, .392, .647], hh: .24, top: .15, dx: .17 }, bouche: [0.613, 0.348, 0.058] },
    { id: "bras-croises", nom: "Bras croisés", contour: true, video: 37, mascotte: "bras-croises", cote: "droite", emoji: "💪",
      consigne: "Croise les bras, l'air sûr de toi, comme moi !", geste: "Croise les bras, l'air sûr de toi",
      photo: { tete: [0.043, 0.236, .468], hh: .24, top: .15, dx: .17, entier: true }, bouche: [0.473, 0.188, 0.081] },
    { id: "mains-hanches", nom: "Tape dans mes mains", video: 30, mascotte: "mains-hanches", cote: "droite", emoji: "🙌",
      consigne: "Mains à plat au-dessus des miennes : tape dedans !", geste: "Mains sur les hanches, en champion !",
      cible: { x: .213, y: 0.597, texte: "tes mains ici" },
      photo: { tete: [0.11, 0.307, .736], hh: .24, top: .15, dx: .17 }, bouche: [0.688, 0.263, 0.063],
      main: { x: .213, y: 0.656, taille: .0858, contact: "dessous" } },
    { id: "tada", nom: "Ta-da !", contour: true, video: 20, mascotte: "mains-hanches", cote: "droite", emoji: "🎉",
      consigne: "Mains ouvertes comme moi : ta-da !", geste: "Mains ouvertes : ta-da !",
      photo: { tete: [.324, .481, .425], hh: .24, top: .15, dx: .17, entier: true }, bouche: [.431, .441, .064] }
  ];
  // la consigne à donner : l'autre moitié du geste s'il y a la photo du créateur, sinon le geste simple
  const consigneDe = p => p.createur ? p.consigne : (p.geste || p.consigne);
  // proportions communes au cadre-guide (CSS) et au montage (canvas)
  const PART = { mascotteH: .76, bas: .08, marge: .02 };
  POSES_BEUFA.forEach(p => {
    p.imgMascotte = new Image(); p.imgMascotte.src = IMG(p.mascotte);
    if (!p.photo) return;
    const c = new Image();
    c.onload = () => {
      p.createur = c;
      // côtés coupés par le bord de sa vidéo (le bras sort de l'image filmée) : seuls ceux-là seront fondus
      try {
        const k = document.createElement("canvas"); k.width = 40; k.height = 80;
        const g = k.getContext("2d", { willReadFrequently: true }); g.drawImage(c, 0, 0, 40, 80);
        const col = x => { const d = g.getImageData(x, 0, 1, 80).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; return n > 2; };
        p.bordG = col(0); p.bordD = col(39);
        // largeur réelle de son corps dans l'image (pour ne jamais couper ses mains)
        let x0 = 40, x1 = 0;
        for (let x = 0; x < 40; x++) if (col(x)) { x0 = Math.min(x0, x); x1 = x + 1; }
        p.corps = x1 > x0 ? [x0 / 40, x1 / 40] : [0, 1];
      } catch (e) {}
    };
    c.src = `assets/createur/${p.id}.webp`;
    if (p.contour) { p.imgContour = new Image(); p.imgContour.src = `assets/createur/contour-${p.id}.webp`; }
  });
  /* vidéos du créateur (tools/videos.py) : p.video images (12/s) au même cadrage que sa photo fixe, qui est la
     dernière image. Chargées au début du brossage, seulement pour les poses tirées. */
  const VIDEO_FPS = 12;
  function chargerVideo(p) {
    if (!p.video || p.images) return;
    p.images = Array.from({ length: p.video }, (_, k) => { const i = new Image(); i.src = `assets/createur/video/${p.id}/${String(k).padStart(2, "0")}.webp`; return i; });
  }
  /* contour de la pose de l'utilisateur (= photo du créateur en miroir), calé sur l'ovale de la tête.
     OVALE = le même ovale que le CSS (.cadre.avec-createur .cadre-tete) ; ratio = largeur / hauteur de la photo.
     Renvoie des fractions : x, w de la largeur ; y, h de la hauteur. */
  const OVALE = { top: .13, h: .36, marge: .04 };
  function ovaleDe(p, ratio) {
    const w = OVALE.h * .75 / ratio;
    return { x: p.cote === "droite" ? OVALE.marge : 1 - OVALE.marge - w, y: OVALE.top, w, h: OVALE.h };
  }
  function placeContour(p, ratio) {
    const [t, m, cx] = p.photo.tete, o = ovaleDe(p, ratio), img = p.imgContour;
    const h = OVALE.h * .8 / (m - t), w = h * img.naturalWidth / img.naturalHeight / ratio;
    return { x: o.x + o.w / 2 - (1 - cx) * w, y: OVALE.top + OVALE.h * .08 - t * h, w, h };
  }
  const pct = r => `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%`;
  const avecContour = p => p.createur && p.contour && p.imgContour && p.imgContour.naturalWidth;
  // place du créateur sur une photo W×H (en px) : sa tête à peu près à la taille de celle de l'utilisateur
  /* visage (facultatif) = tête de l'utilisateur mesurée sur sa photo ({ haut, h } en fraction de la hauteur) :
     le créateur prend alors la MÊME taille de tête, à la même hauteur ; sinon la taille prévue pour l'ovale. */
  /* main (facultatif) = la main de l'utilisateur mesurée sur sa photo ({ x, y, taille }, fractions ; taille en
     fraction de la hauteur). Pour les poses avec contact (p.main), le créateur est mis à l'échelle pour que SA main
     ait la même taille, et placé pour que les deux mains se touchent (poing contre poing, paume contre paume,
     ou ses paumes juste sous les mains de l'utilisateur). */
  const TAILLE_CREATEUR = .9;   // sa tête = 90 % de celle de l'utilisateur (un pas derrière lui)
  function placeCreateur(p, W, H, visage, main) {
    const c = p.createur, [t, m, cx] = p.photo.tete, ratio = c.naturalWidth / c.naturalHeight;
    const hh = visage ? Math.max(.12, Math.min(.28, visage.h * TAILLE_CREATEUR)) : p.photo.hh;   // plafond : jamais trop zoomé
    const top = visage ? Math.max(.04, Math.min(.4, visage.haut)) : p.photo.top;
    const dx = Math.min(.3, p.photo.dx * hh / p.photo.hh);   // plus grand = un peu plus loin du bord
    // sa tête à la hauteur de celle de l'utilisateur ; si le bas de sa photo n'atteint pas le bord, il est fondu
    // echelle < 1 : pose large (bras ouverts) montrée plus petite pour tenir dans l'image
    let h = hh * H / (m - t) * (p.photo.echelle || 1), y = top * H - t * h;
    let w = h * ratio;
    let x = (p.cote === "droite" ? W - dx * H : dx * H) - cx * w;
    if (p.photo.colle) x = p.cote === "droite" ? W - w : 0;   // toute la largeur de sa vidéo visible
    const [b0, b1] = p.corps || [0, 1];
    if (p.photo.entier) {                                    // pose large : il tient en entier dans la largeur
      const bw = (b1 - b0) * w, lim = W * .7;   // il tient dans les 70 % de droite : la gauche est pour l'utilisateur
      if (bw > lim) { const k = lim / bw, yt = y + t * h; h *= k; w *= k; y = yt - t * h; }
      x = W * .98 - b1 * w;                                  // collé à droite, sans rien couper
    }
    // ce qui est tendu vers l'utilisateur (main, poing, doigt) ne sort jamais de l'image
    const bord = W * .02;
    if (p.cote === "droite" && x + b0 * w < bord) x = bord - b0 * w;
    if (p.cote === "gauche" && x + b1 * w > W - bord) x = W - bord - b1 * w;
    if (p.main && main) {
      const pm = p.main, hv = h;
      h = Math.max(hv * .8, Math.min(hv * 1.2, main.taille * H / pm.taille));   // même taille de main (sans exagérer)
      const sens = p.cote === "droite" ? 1 : -1, tm = main.taille * H;
      // point de contact visé : à côté du poing, contre la paume, ou juste sous les mains
      const cxv = main.x * W + (pm.contact === "poing" ? sens * tm * .95 : pm.contact === "paume" ? sens * tm * .35 : 0);
      const cyv = main.y * H + (pm.contact === "dessous" ? tm * .9 : 0);
      w = h * ratio; x = cxv - pm.x * w; y = cyv - pm.y * h;
      // sa tête ne doit pas tomber loin sous celle de l'utilisateur : on remonte (contact un peu décalé au pire)
      const yt = y + t * h, ytMax = (visage ? visage.haut + visage.h * .5 : .3) * H, ytMin = .03 * H;
      if (yt > ytMax) y -= yt - ytMax;
      if (y + t * h < ytMin) y += ytMin - (y + t * h);   // sa tête toujours dans l'image
      // son visage doit rester dans l'image : sinon on le ramène (les mains se chevauchent un peu)
      const vx = x + cx * w, lim = W * .2;   // son visage entier dans l'image
      if (p.cote === "droite" && vx > W - lim) x -= vx - (W - lim);
      if (p.cote === "gauche" && vx < lim) x += lim - vx;
    }
    // jamais « en l'air » : si le bas de sa vidéo n'atteint pas le bas de la photo, on le descend (jusqu'à 25 %
    // de la hauteur) ; s'il en reste un peu, le bas est fondu
    if (y + h < H) y += Math.min(H - (y + h), H * .25);
    return { x, y, w, h, tx: x + cx * w, ty: y + t * h, th: (m - t) * h, flotte: y + h < H - 2 };
  }
  // même place, en % d'une scène au format de la photo (studio, révélation)
  function stylePlace(p, ratio, visage) {
    const r = placeCreateur(p, ratio, 1, visage);
    return `left:${r.x / ratio * 100}%;top:${r.y * 100}%;width:${r.w / ratio * 100}%;height:${r.h * 100}%;right:auto;bottom:auto`;
  }

  /* hauteur réelle visible de l'écran (iPhone se trompe parfois sur 100dvh, surtout après un rechargement :
     bouton du bas trop bas) */
  const majHauteur = () => document.documentElement.style.setProperty("--hauteur", (window.visualViewport ? visualViewport.height : innerHeight) + "px");
  majHauteur();
  window.addEventListener("resize", majHauteur);
  window.addEventListener("orientationchange", () => setTimeout(majHauteur, 300));
  if (window.visualViewport) visualViewport.addEventListener("resize", majHauteur);

  /* ---------- éléments ---------- */
  const $ = s => document.querySelector(s);
  const ecrans = { demarrage: $("#ecran-demarrage"), intro: $("#ecran-intro"), accueil: $("#ecran-accueil"), brossage: $("#ecran-brossage"), fin: $("#ecran-fin"), album: $("#ecran-album") };
  const JEU = window.BeufaJeu;
  const elTemps = $("#temps"), elAnneau = $("#anneau"), elZone = $("#zone-nom"), elFace = $("#face-nom");
  const elPoints = [...document.querySelectorAll("#points i")];
    const elMascotte = $("#mascotte"), elAstuce = $("#astuce"), elBouche = $("#bouche");
  const elPause = $("#pause"), elPauseCompte = $("#pause-compte"), elPauseSuite = $("#pause-suite");
  const CIRC = 2 * Math.PI * 52;

  /* ---------- état ---------- */
  let duree = 120;
  let phase = "demarrage";         // demarrage | intro | accueil | prepa | brosse | pause | fin
  let ecoule = 0, tPause = 0, pauses = [], iPause = 0, nbPhotos = 2, typeBrosse = "manuelle";
  let derniereZone = -1, dernierPoint = -1, derniere = 0, raf = 0, verrou = null, poseIdx = 0;
  let mode = "classique", poses = [], photos = [], poseActuelle = null, cliche = false, finale = false, seance = false, restePhotos = 0;
  let parBloc = 1, debutBloc = false, premiere = false;   // photos par moment (milieu / fin), première pose du moment

  function montrer(nom) {
    Object.entries(ecrans).forEach(([k, el]) => el.classList.toggle("actif", k === nom));
    // pendant le brossage : on coupe les animations de fond (paillettes, étoiles, flou) pour laisser la place à la caméra
    document.body.classList.toggle("en-brossage", nom === "brossage");
  }

  /* ---------- réglages gardés sur le téléphone ---------- */
  function lireReglage(cle, defaut) {
    try { const v = localStorage.getItem("beufa-" + cle); return v === null ? defaut : JSON.parse(v); } catch (e) { return defaut; }
  }
  function ecrireReglage(cle, v) { try { localStorage.setItem("beufa-" + cle, JSON.stringify(v)); } catch (e) {} }

  /* ---------- sons, voix & vibration ---------- */
  let audio, sonActif = lireReglage("son", true);
  function bip(freq = 660, dur = .12, delai = 0) {
    if (!sonActif) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delai;
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .02);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + .02);
    } catch (e) { /* pas de son, tant pis */ }
  }
  const vibrer = m => { try { navigator.vibrate && navigator.vibrate(m); } catch (e) {} };

  // Beufa parle avec la voix du téléphone (aucun fichier son, rien n'est envoyé)
  const synthese = window.speechSynthesis;
  let voixFr = null;
  function choisirVoix() {
    try {
      const v = synthese.getVoices();
      voixFr = v.find(x => /^fr[-_]FR/i.test(x.lang)) || v.find(x => /^fr/i.test(x.lang)) || null;
    } catch (e) {}
  }
  if (synthese) { choisirVoix(); synthese.addEventListener && synthese.addEventListener("voiceschanged", choisirVoix); }
  function parler(texte, urgent = true) {
    if (!sonActif || !synthese || !texte) return;
    if (phase === "prepa" || phase === "brosse" || phase === "pause" || phase === "fin") return;   // pas de voix pendant le brossage ni à la fin (demande du créateur)
    try {
      if (urgent) synthese.cancel();
      const u = new SpeechSynthesisUtterance(texte.replace(/…/g, "."));
      u.lang = "fr-FR"; if (voixFr) u.voice = voixFr;
      u.rate = 1.05; u.pitch = 1.25;
      synthese.speak(u);
    } catch (e) {}
  }
  function taire() { try { synthese && synthese.cancel(); } catch (e) {} }
  // à appeler pendant un appui : débloque le son et la voix (iPhone)
  function debloquerSon() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume && audio.resume(); } catch (e) {}
    try { if (synthese && sonActif) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; synthese.speak(u); } } catch (e) {}
  }

  function majBoutonsSon() {
    document.querySelectorAll(".btn-son").forEach(b => {
      b.textContent = sonActif ? "🔊" : "🔇";
      b.setAttribute("aria-pressed", String(sonActif));
      b.setAttribute("aria-label", sonActif ? "Couper le son" : "Remettre le son");
    });
  }
  document.addEventListener("click", e => {
    if (!e.target.closest(".btn-son")) return;
    sonActif = !sonActif; ecrireReglage("son", sonActif); majBoutonsSon();
    if (sonActif) { debloquerSon(); bip(660, .1); } else taire();
    majMusique();
  });
  majBoutonsSon();

  /* ---------- utilisateurs : prénom + âge, gardés sur le téléphone ---------- */
  let prenom = "";
  const COULEURS = ["#14b8c4", "#ff7aa2", "#f5a623", "#7c4dff", "#2e9d4f", "#e63946"];
  function majProfils() {
    const P = window.BeufaJeu.profils(), act = window.BeufaJeu.profilActif();
    prenom = act ? act.prenom : "";
    const box = $("#profils"); box.innerHTML = "";
    P.liste.forEach((x, i) => {
      const b = document.createElement("button"); b.type = "button";
      b.className = "profil" + (x.id === P.actif ? " actif" : ""); b.dataset.id = x.id;
      b.setAttribute("aria-pressed", String(x.id === P.actif));
      const a = document.createElement("span"); a.className = "avatar"; a.style.background = COULEURS[i % COULEURS.length];
      a.textContent = (x.prenom[0] || "?").toUpperCase();
      const n = document.createElement("span"); n.className = "profil-nom"; n.textContent = x.prenom;
      const g = document.createElement("small"); g.textContent = x.age ? `${x.age} ans` : "âge ?";
      b.append(a, n, g);
      if (x.id === P.actif) { const e = document.createElement("span"); e.className = "profil-edit"; e.textContent = "✏️"; e.setAttribute("aria-hidden", "true"); b.append(e); }
      box.appendChild(b);
    });
    const plus = document.createElement("button"); plus.type = "button"; plus.className = "profil ajouter";
    plus.innerHTML = '<span class="avatar">+</span><span class="profil-nom">Ajouter</span>';
    box.appendChild(plus);
    if (typeof majSuivi === "function") majSuivi();
    majSalut(act); appliquerReglages();
  }
  function majSalut(act) {
    const h = new Date().getHours(), nom = act ? " " + act.prenom : "";
    const adulte = window.BeufaJeu.estAdulte(act);
    const moment = h < 11 ? (adulte ? `Bonjour${nom} ! Un brossage pour bien démarrer ?` : `Coucou${nom} ! On réveille ces dents ?`)
      : h < 18 ? (adulte ? `Salut${nom} ! Deux minutes de brillance ?` : `Salut${nom} ! On chasse les microbes ?`)
      : (adulte ? `Bonsoir${nom} ! Le brossage du soir, et au lit.` : `Bonsoir${nom} ! On brosse avant dodo ?`);
    $("#salut").textContent = moment.replace(/ ([?!])/g, "\u00a0$1");
  }
  $("#profils").addEventListener("click", e => {
    const b = e.target.closest(".profil"); if (!b) return;
    if (b.classList.contains("ajouter")) return ouvrirFiche(null);
    if (b.classList.contains("actif")) return ouvrirFiche(window.BeufaJeu.profilActif());
    window.BeufaJeu.choisirProfil(b.dataset.id); majProfils(); bip(660, .06);
  });

  // fiche : prénom + âge ; au-dessus de 16 ans, le ton change
  const elFiche = $("#fiche"), elFichePrenom = $("#fiche-prenom"), elFicheAge = $("#fiche-age");
  let ficheId = null, apresFiche = null;
  function majTon() {
    const a = parseInt(elFicheAge.value, 10);
    $("#fiche-ton").textContent = !a ? "" : a > 16 ? "🎩 Beufa dents prendra un ton adulte." : "🎈 Beufa dents prendra un ton rigolo pour enfant.";
  }
  function ouvrirFiche(x, suite = null) {
    ficheId = x ? x.id : null; apresFiche = suite;
    const aucun = !window.BeufaJeu.profils().liste.length;
    $("#fiche-titre").textContent = x ? `Profil de ${x.prenom}` : aucun ? "Qui se brosse les dents ?" : "Nouveau brosseur";
    elFichePrenom.value = x ? x.prenom : "";
    elFicheAge.value = x && x.age ? x.age : "";
    $("#fiche-supprimer").hidden = !x;
    $("#fiche-annuler").hidden = aucun;
    $("#fiche-erreur").hidden = true;
    majTon(); elFiche.hidden = false;
    setTimeout(() => (x && !x.age ? elFicheAge : elFichePrenom).focus(), 50);
  }
  function fermerFiche() { elFiche.hidden = true; }
  elFicheAge.addEventListener("input", majTon);
  [elFichePrenom, elFicheAge].forEach(i => i.addEventListener("input", () => { $("#fiche-erreur").hidden = true; }));
  $("#age-moins").addEventListener("click", () => { elFicheAge.value = Math.max(1, (parseInt(elFicheAge.value, 10) || 8) - 1); majTon(); });
  $("#age-plus").addEventListener("click", () => { elFicheAge.value = Math.min(120, (parseInt(elFicheAge.value, 10) || 7) + 1); majTon(); });
  $("#fiche-annuler").addEventListener("click", fermerFiche);
  $("#fiche-supprimer").addEventListener("click", () => {
    const x = window.BeufaJeu.profilActif();
    if (!x || !confirm(`Supprimer le profil de ${x.prenom}, avec son album et ses séries ?`)) return;
    window.BeufaJeu.supprimerProfil(x.id); fermerFiche(); majProfils();
    if (!window.BeufaJeu.profils().liste.length) ouvrirFiche(null);
  });
  $("#fiche-form").addEventListener("submit", e => {
    e.preventDefault();
    const nom = elFichePrenom.value.trim(), age = parseInt(elFicheAge.value, 10);
    const err = !nom ? "Il manque le prénom." : !(age >= 1 && age <= 120) ? "Il manque l'âge." : "";
    if (err) { const p = $("#fiche-erreur"); p.textContent = err; p.hidden = false; return; }
    window.BeufaJeu.enregistrerProfil({ id: ficheId, prenom: nom, age });
    fermerFiche(); majProfils(); bip(784, .08);
    if (apresFiche) { const f = apresFiche; apresFiche = null; f(); }
  });

  const avecPrenom = (debut, fin = "") => prenom ? `${debut} ${prenom}${fin}` : `${debut}${fin}`;

  const ZONES_VOIX = ["en haut à gauche", "en haut à droite", "en bas à droite", "en bas à gauche"];
  const FACES_VOIX = ["le devant des dents", "derrière les dents", "le dessus des dents"];

  /* ---------- écran qui reste allumé ---------- */
  async function garderEcran() {
    try { if ("wakeLock" in navigator) verrou = await navigator.wakeLock.request("screen"); } catch (e) {}
  }
  function lacherEcran() { try { verrou && verrou.release(); } catch (e) {} verrou = null; }

  /* ---------- accueil ---------- */
  function choisir(groupe, bouton) {
    groupe.querySelectorAll(".option").forEach(b => b.classList.toggle("actif", b === bouton));
  }
  function retenir(r) { const x = window.BeufaJeu.profilActif(); if (x) window.BeufaJeu.reglerProfil(x.id, r); }
  $("#choix-duree").addEventListener("click", e => {
    const b = e.target.closest(".option"); if (!b) return;
    choisir($("#choix-duree"), b); duree = Number(b.dataset.duree); retenir({ duree });
  });
  $("#choix-mode").addEventListener("click", e => {
    const b = e.target.closest(".option"); if (!b || b.disabled) return;
    choisir($("#choix-mode"), b); mode = b.dataset.mode; retenir({ mode }); majModeCamera();
  });
  /* ---------- décor du brossage ----------
     Deux sortes de décors :
     - ceux de l'appli : assets/decors/<id>.webp (portrait ~1080×1920), proposés seulement si l'image existe ;
     - les « miens » : choisis dans la galerie du téléphone (bouton +), réduits puis gardés dans le téléphone
       (IndexedDB), jamais envoyés nulle part. Communs à tous les utilisateurs du téléphone ; le choix, lui,
       est retenu par utilisateur. Appuyer sur un décor perso déjà choisi propose de le supprimer. */
  const DECORS = [
    { id: "champignons", nom: "Pays des champignons" },
    { id: "volcan",      nom: "Volcan" },
    { id: "neige",       nom: "Village enneigé" },
    { id: "montagne",    nom: "Montagne" },
    { id: "lagon",       nom: "Lagon" }
  ];
  const DECOR_DEFAUT = "lagon";   // plus de décor sans image (le « Plateau télé » empêchait la photo côte à côte)
  let decor = DECOR_DEFAUT;
  const elEcranDecor = $("#ecran-decor"), elGrille = $("#grille-decors"), elFichierDecor = $("#fichier-decor");
  // grandes vignettes : un appui = ce décor + on démarre
  function majDecors() {
    elGrille.innerHTML = "";
    DECORS.filter(d => d.src).forEach(d => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tuile-decor" + (d.id === decor ? " actif" : "");
      b.dataset.decor = d.id; b.setAttribute("aria-label", "Décor : " + d.nom);
      b.style.backgroundImage = `url("${d.src}")`;
      b.innerHTML = `<span>${d.nom}</span>${d.perso ? '<em class="suppr" role="button" aria-label="Supprimer ce décor">✕</em>' : ""}`;
      elGrille.appendChild(b);
    });
    const plus = document.createElement("button");
    plus.type = "button"; plus.className = "tuile-decor plus";
    plus.innerHTML = "<i>＋</i><span>Ma photo</span>";
    plus.addEventListener("click", () => elFichierDecor.click());
    elGrille.appendChild(plus);
    appliquerDecor();
  }
  // le décor choisi (ou, s'il n'existe plus, le premier disponible)
  const decorActuel = () => DECORS.find(x => x.id === decor && x.src) || DECORS.find(x => x.id === DECOR_DEFAUT && x.src) || DECORS.find(x => x.src);
  function appliquerDecor() {
    const d = decorActuel();
    ecrans.brossage.style.backgroundImage = d ? `linear-gradient(180deg, rgba(13,18,80,.15), rgba(13,18,80,.35)), url("${d.src}")` : "";
    ecrans.brossage.classList.toggle("avec-decor", !!d);
  }
  function ouvrirChoixDecor() {
    const qui = window.BeufaJeu.profilActif();
    if (!qui || !qui.age) return ouvrirFiche(qui, ouvrirChoixDecor);
    majDecors(); elEcranDecor.hidden = false;
    const a = elGrille.querySelector(".actif"); if (a) a.scrollIntoView({ block: "nearest" });
  }
  $("#decor-retour").addEventListener("click", () => { elEcranDecor.hidden = true; });
  DECORS.forEach(d => {
    const u = `assets/decors/${d.id}.webp`, i = new Image();
    i.onload = () => { d.src = u; if (!elEcranDecor.hidden) majDecors(); }; i.src = u;
  });

  // décors perso : petite base IndexedDB « beufa-decors »
  function baseDecors() {
    return new Promise((ok, ko) => {
      try {
        const r = indexedDB.open("beufa-decors", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("decors", { keyPath: "id" });
        r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
      } catch (e) { ko(e); }
    });
  }
  async function operation(mode, f) {
    const db = await baseDecors();
    return new Promise((ok, ko) => {
      const t = db.transaction("decors", mode), st = t.objectStore("decors"), r = f(st);
      t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error);
    });
  }
  function ajouterDecorPerso(x) {
    DECORS.push({ id: x.id, nom: "Mon décor", src: URL.createObjectURL(x.blob), perso: true });
  }
  operation("readonly", st => st.getAll())
    .then(liste => { (liste || []).sort((a, b) => a.date - b.date).forEach(ajouterDecorPerso); appliquerDecor(); })
    .catch(() => {});
  // image de la galerie -> réduite (2000 px max) -> gardée
  elFichierDecor.addEventListener("change", async () => {
    const f = elFichierDecor.files && elFichierDecor.files[0]; elFichierDecor.value = "";
    if (!f) return;
    try {
      const img = await createImageBitmap(f);
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));
      const x = { id: "perso-" + Date.now(), blob, date: Date.now() };
      await operation("readwrite", st => st.put(x));
      ajouterDecorPerso(x); decor = x.id; retenir({ decor }); majDecors();
    } catch (e) { alert("Impossible d'ajouter cette image comme décor."); }
  });
  elGrille.addEventListener("click", async e => {
    const b = e.target.closest(".tuile-decor"); if (!b || !b.dataset.decor) return;
    const d = DECORS.find(x => x.id === b.dataset.decor);
    if (e.target.closest(".suppr")) {
      if (!confirm("Supprimer ce décor de ton téléphone ?")) return;
      await operation("readwrite", st => st.delete(d.id)).catch(() => {});
      URL.revokeObjectURL(d.src); DECORS.splice(DECORS.indexOf(d), 1);
      if (decor === d.id) { decor = DECOR_DEFAUT; retenir({ decor }); }
      return majDecors();
    }
    decor = d.id; retenir({ decor }); appliquerDecor();
    elEcranDecor.hidden = true; demarrer();
  });

  // la brosse ne compte que pour la détection (donc avec la caméra)
  $("#choix-brosse").addEventListener("click", e => {
    const b = e.target.closest(".option"); if (!b) return;
    choisir($("#choix-brosse"), b); typeBrosse = b.dataset.brosse; retenir({ brosse: typeBrosse });
  });
  $("#choix-photos").addEventListener("click", e => {
    const b = e.target.closest(".option"); if (!b) return;
    choisir($("#choix-photos"), b); nbPhotos = Number(b.dataset.photos); retenir({ photos: nbPhotos });
  });
  // le mode Beufa dents a toujours besoin de la caméra : la rubrique Caméra laisse place au nombre de photos (2 par défaut)
  let cameraChoisie = false;
  function majModeCamera() {
    const beufa = mode === "beufa";
    $("#bloc-camera").hidden = beufa; $("#bloc-photos").hidden = !beufa;
    cameraVoulue = beufa || cameraChoisie;
    $("#bloc-brosse").hidden = !(DETECTION_BROSSAGE && cameraVoulue);   // « Ma brosse » ne sert qu'à la détection
  }
  // remet les derniers choix de l'utilisateur actif
  function appliquerReglages() {
    const x = window.BeufaJeu.profilActif(), r = (x && x.reglages) || {};
    mode = r.mode === "beufa" ? "beufa" : "classique";
    duree = r.duree === 60 ? 60 : 120;
    cameraChoisie = !!r.camera;
    nbPhotos = r.photos === 4 ? 4 : 2;
    typeBrosse = r.brosse === "electrique" ? "electrique" : "manuelle";
    decor = r.decor && r.decor !== "plateau" ? r.decor : DECOR_DEFAUT; appliquerDecor();
    choisir($("#choix-brosse"), $(`#choix-brosse [data-brosse="${typeBrosse}"]`));
    choisir($("#choix-mode"), $(`#choix-mode [data-mode="${mode}"]`));
    choisir($("#choix-duree"), $(`#choix-duree [data-duree="${duree}"]`));
    choisir($("#choix-camera"), $(`#choix-camera [data-camera="${cameraChoisie ? 1 : 0}"]`));
    choisir($("#choix-photos"), $(`#choix-photos [data-photos="${nbPhotos}"]`));
    majModeCamera();
  }


  /* ---------- caméra miroir ---------- */
  const elScene = $("#scene"), elCamera = $("#camera"), elToast = $("#toast");
  let cameraVoulue = false, flux = null, toastT = 0;

  $("#choix-camera").addEventListener("click", e => {
    const b = e.target.closest(".option"); if (!b) return;
    choisir($("#choix-camera"), b); cameraChoisie = b.dataset.camera === "1"; retenir({ camera: cameraChoisie }); majModeCamera();
  });

  function toast(msg) {
    elToast.textContent = msg; elToast.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { elToast.hidden = true; }, 5000);
  }

  async function lancerCamera() {
    elToast.hidden = true;
    if (!cameraVoulue) return;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("indisponible");
      flux = await navigator.mediaDevices.getUserMedia({
        // pas de format imposé : le téléphone donne son image entière, dans le sens où on le tient
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false
      });
      elCamera.srcObject = flux;
      await elCamera.play().catch(() => {});
      elScene.classList.add("avec-camera", "vue-miroir"); elScene.classList.remove("vue-schema");
      // analyse du brossage (worker) : aussi pour garder le visage centré dans la fenêtre caméra
      if (DETECTION_BROSSAGE || decorActuel()) DET.prechauffer();
      if (decorActuel()) INC.prechauffer();            // détourage pour mettre l'utilisateur dans le décor
      if (mode === "beufa") DET.prechaufferPhotos();   // visage (placement, taille) et mains (contact) des photos
    } catch (e) {
      stopperCamera();
      toast(mode === "beufa"
        ? "Caméra indisponible ou refusée : pas de photos cette fois, on brosse quand même !"
        : "Caméra indisponible ou refusée : on brosse sans caméra.");
    }
  }

  function stopperCamera() {
    if (flux) flux.getTracks().forEach(t => t.stop());
    flux = null; elCamera.srcObject = null; DET.arreter(); INC.arreter(); elScene.classList.remove("fenetre", "incruste");
    elScene.classList.remove("avec-camera", "vue-miroir", "vue-schema");
  }

  // appui sur la petite vue = on l'agrandit
  function echanger(e) {
    if (!elScene.classList.contains("avec-camera")) return;
    const petite = elScene.classList.contains("vue-miroir") ? elBouche : elCamera;
    if (e.currentTarget !== petite) return;
    elScene.classList.toggle("vue-miroir"); elScene.classList.toggle("vue-schema");
  }
  elBouche.addEventListener("click", echanger);
  elCamera.addEventListener("click", echanger);

  /* ---------- dessin de la bouche ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const RX = 100, RY = 108, CX = 150, CY_HAUT = 162, CY_BAS = 178, PAS = (Math.PI / 2) / 6;
  const DENT_L = [22, 22, 23, 25, 26, 26], DENT_H = [34, 33, 31, 29, 28, 28];
  // zone -> arcade, angle de la dent la plus proche du centre, sens vers le fond
  const QUARTS = [
    { cy: CY_HAUT, t0: 1.5 * Math.PI, sens: -1 },   // haut gauche
    { cy: CY_HAUT, t0: 1.5 * Math.PI, sens: +1 },   // haut droite
    { cy: CY_BAS,  t0: .5 * Math.PI,  sens: -1 },   // bas droite
    { cy: CY_BAS,  t0: .5 * Math.PI,  sens: +1 }    // bas gauche
  ];
  const pt = (q, theta, dr = 0) => {
    const cy = QUARTS[q].cy, nx = Math.cos(theta) / RX, ny = Math.sin(theta) / RY, nn = Math.hypot(nx, ny);
    const n = { x: nx / nn, y: ny / nn };
    return { x: CX + RX * Math.cos(theta) + n.x * dr, y: cy + RY * Math.sin(theta) + n.y * dr, n };
  };
  const dents = [[], [], [], []];
  let brosse;

  function dessinerBouche() {
    const sv = elBouche;
    el("rect", { x: 2, y: 8, width: 296, height: 324, rx: 34, class: "carte-bouche" }, sv);

    // dents : contour bleu, fond blanc
    QUARTS.forEach((Q, q) => {
      for (let i = 0; i < 6; i++) {
        const th = Q.t0 + Q.sens * (i + .5) * PAS, P = pt(q, th);
        const w = DENT_L[i], h = DENT_H[i];
        const g = el("g", { class: "dent", transform: `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)}) rotate(${(Math.atan2(P.n.y, P.n.x) * 180 / Math.PI).toFixed(1)})` }, sv);
        const r = el("rect", { x: -h / 2, y: -w / 2, width: h, height: w, rx: 7 }, g);
        if (i >= 3) el("rect", { x: -4.5, y: -4.5, width: 9, height: 9, rx: 2.5, class: "motif" }, g);   // dessus des molaires
        dents[q].push({ r, etat: "", P });
      }
    });
    // un microbe sur chaque dent ; le dernier de chaque zone (molaire du fond) est le chef
    const calque = el("g", { class: "microbes" }, sv);
    QUARTS.forEach((Q, q) => dents[q].forEach((d, i) => {
      const chef = i === 5;
      const g = el("g", { transform: `translate(${d.P.x.toFixed(1)} ${d.P.y.toFixed(1)})` }, calque);
      const m = el("g", { class: "microbe" + (chef ? " chef" : "") }, g);
      m.style.animationDelay = (-Math.random() * 1.2).toFixed(2) + "s";
      const r = chef ? 11 : 8;
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + .3;
        el("circle", { cx: (Math.cos(a) * r).toFixed(1), cy: (Math.sin(a) * r).toFixed(1), r: chef ? 3.4 : 2.6, class: "m-pic" }, m);
      }
      el("circle", { r, class: "m-corps" }, m);
      [-1, 1].forEach(sx => {
        el("circle", { cx: sx * r * .36, cy: -r * .18, r: r * .3, class: "m-oeil" }, m);
        el("circle", { cx: sx * r * .36 + .6, cy: -r * .12, r: r * .14, class: "m-pupille" }, m);
      });
      el("path", { d: `M${-r * .35} ${r * .32} Q0 ${r * .62} ${r * .35} ${r * .32}`, class: "m-bouche" }, m);
      if (chef) el("path", { d: "M-8 -10 L-8 -17 L-4 -13 L0 -19 L4 -13 L8 -17 L8 -10 Z", class: "m-couronne" }, m);
      d.m = m; d.g = g;
    }));
    el("text", { x: 150, y: 176, "text-anchor": "middle", class: "bouche-txt" }, sv).textContent = "comme dans un miroir";

    // brosse bleue (manche vers +x, poils côté -y)
    brosse = el("g", { id: "brosse" }, sv);
    el("rect", { x: 10, y: -4.5, width: 72, height: 9, rx: 4.5, class: "br-corps" }, brosse);
    el("rect", { x: -17, y: -5.5, width: 32, height: 11, rx: 5, class: "br-corps" }, brosse);
    for (let k = 0; k < 6; k++) el("rect", { x: -15 + k * 5.2, y: -16, width: 3.2, height: 11, rx: 1.6, class: "br-poil" }, brosse);
  }

  function majBouche(z, zp, face) {
    for (let q = 0; q < 4; q++) {
      for (let i = 0; i < 6; i++) {
        // les dents de la zone sont nettoyées l'une après l'autre (un microbe éliminé toutes les ~5 s en 2 min)
        const c = q < z ? 1 : q > z ? 0 : Math.max(0, Math.min(1, zp * 6.2 - i));
        const etat = c >= .98 ? "fait" : q === z ? "actif" : "";
        const d = dents[q][i];
        if (q === z) { vieMicrobes[i] = 1 - c; const sc = (.45 + .55 * (1 - c)).toFixed(2); if (d.sc !== sc) { d.sc = sc; d.g.setAttribute("transform", `translate(${d.P.x.toFixed(1)} ${d.P.y.toFixed(1)}) scale(${sc})`); } }
        if (d.etat !== etat) {
          d.etat = etat; d.r.setAttribute("class", etat);
          if (etat === "fait" && (phase === "brosse" || phase === "pause")) { tuerMicrobe(d, i === 5); exploserSchema(d, i === 5); }
        }
      }
    }
    // la brosse balaie la zone active
    const Q = QUARTS[z];
    const v = .06 + .88 * (.5 + .5 * Math.sin(ecoule * 2.4));
    const th = Q.t0 + Q.sens * v * (Math.PI / 2);
    const dr = face === 0 ? 27 : face === 1 ? -27 : 4;
    const P = pt(z, th, dr);
    const sgn = face === 1 ? 1 : -1;                       // poils vers les dents
    const bx = P.n.x * sgn, by = P.n.y * sgn;
    const a = Math.atan2(bx, -by) * 180 / Math.PI + Math.sin(ecoule * 45) * 3;
    brosse.setAttribute("transform", `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)}) rotate(${a.toFixed(1)})`);
    tirerSchema();
  }

  /* le schéma garde juste ses petits confettis quand une dent est propre (les tirs sont dans l'arène) */
  const tirsSchema = [], eclatsSchema = [];
  let derniereImage = 0, calqueTirs = null;
  function tirerSchema() {
    const maintenant = performance.now() / 1000, dt = Math.min(.1, derniereImage ? maintenant - derniereImage : 0);
    derniereImage = maintenant;
    for (let k = eclatsSchema.length - 1; k >= 0; k--) {
      const e = eclatsSchema[k]; e.vie -= dt * 1.8; e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 220 * dt;
      if (e.vie <= 0) { e.el.remove(); eclatsSchema.splice(k, 1); continue; }
      e.el.setAttribute("cx", e.x.toFixed(1)); e.el.setAttribute("cy", e.y.toFixed(1)); e.el.setAttribute("opacity", Math.min(1, e.vie * 2).toFixed(2));
    }
  }
  function exploserSchema(d, chef) {
    if (!calqueTirs) calqueTirs = el("g", { class: "tirs" }, elBouche);
    const coul = ["#ffd166", "#ff7aa2", "#8fe3ea", "#fff", "#3ddc84"];
    for (let k = 0; k < (chef ? 18 : 11); k++) {
      const a = Math.random() * 7, v = 40 + Math.random() * 70;
      eclatsSchema.push({ el: el("circle", { r: (1.6 + Math.random() * 2).toFixed(1), fill: coul[k % coul.length] }, calqueTirs),
        x: d.P.x, y: d.P.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, vie: 1 });
    }
  }

  dessinerBouche();

  /* ---------- microbes vaincus ---------- */
  const elScore = $("#score");
  let microbes = 0;
  function remettreMicrobes() {
    microbes = 0; elScore.textContent = "🦠 0";
    dents.forEach(z => z.forEach(d => { d.m.classList.remove("mort"); d.g.querySelectorAll(".m-pop").forEach(n => n.remove()); }));
  }
  function tuerMicrobe(d, chef) {
    if (d.m.classList.contains("mort")) return;
    d.m.classList.add("mort"); microbes++;
    elScore.textContent = "🦠 " + microbes;
    elScore.classList.remove("bump"); void elScore.offsetWidth; elScore.classList.add("bump");
    const t = el("text", { y: -14, "text-anchor": "middle", class: "m-pop" + (chef ? " chef" : "") }, d.g);
    t.textContent = chef ? "CHEF K.O. !" : "POP !";
    if (chef) { bip(988, .08); bip(1319, .08, .08); bip(1568, .14, .16); vibrer(80); }
    else { bip(1300, .04); bip(650, .05, .03); }
  }

  /* ---------- brossage ---------- */
  async function demarrer() {
    const qui = window.BeufaJeu.profilActif();
    if (!qui || !qui.age) return ouvrirFiche(qui, demarrer);
    $("#btn-demarrer").disabled = true;
    debloquerSon();
    if (mode === "beufa") pleinEcran(true);
    stopperCamera(); await lancerCamera();
    $("#btn-demarrer").disabled = false;
    if (avecPhotos()) return ouvrirPrepa();
    lancerBrossage();
  }

  /* ---------- installation (mode Beufa dents) ---------- */
  const elPrepa = $("#prepa"), elPrepaVideo = $("#prepa-video"), elPrepaCadre = $("#prepa-cadre");
  function ouvrirPrepa() {
    phase = "prepa"; montrer("brossage"); volumeFond(); jouerFond();
    elPrepaVideo.srcObject = flux; elPrepaVideo.play().catch(() => {});
    elPrepa.hidden = false; placer(elPrepa, elPrepaVideo, elPrepaCadre); garderEcran(); suivrePrepa();
    parler("Pose ton téléphone debout devant toi, et recule un peu, pour qu'on voie ta tête et tes deux mains. Quand tu es prêt, appuie sur le bouton !");
  }
  // installation : dire quand la caméra magique (détection des photos) est prête (1er lancement : ~18 Mo)
  let prepaT = 0;
  function suivrePrepa() {
    clearInterval(prepaT);
    const el = $("#prepa-etat");
    const maj = () => {
      const ok = DET.etat.photos;
      el.textContent = ok ? "✅ Caméra magique prête !" : "⏳ Je prépare la caméra magique… (la 1re fois, ça peut prendre un moment)";
      el.classList.toggle("ok", ok);
      if (ok || elPrepa.hidden) clearInterval(prepaT);
    };
    maj(); prepaT = setInterval(maj, 500);
  }
  function fermerPrepa() { elPrepa.hidden = true; elPrepaVideo.srcObject = null; }
  elPrepaVideo.addEventListener("loadedmetadata", () => placer(elPrepa, elPrepaVideo, elPrepaCadre));
  $("#btn-pret").addEventListener("click", () => { debloquerSon(); fermerPrepa(); lancerBrossage(); });

  function lancerBrossage() {
    ecoule = 0; tPause = 0; iPause = 0; derniereZone = -1;
    /* mode Beufa dents (choix du créateur) : la moitié des photos à mi-brossage (une seule pause), l'autre moitié à la fin,
       la dernière étant le « sourire brillant » (V + toutes dents dehors). « 2 photos » = 1 au milieu + 1 à la fin ;
       « 4 photos » = 2 + 2. Mode Classique : pauses « Fais comme moi » toutes les 30 s. */
    pauses = avecPhotos() ? [duree / 2] : [1, 2, 3].map(k => k * PAUSE_TOUTES_LES).filter(t => t < duree); dernierPoint = -1; poseIdx = 0;
    parBloc = Math.max(1, Math.round(nbPhotos / 2));
    finale = false; seance = false; restePhotos = 0; poseActuelle = null; photos = []; viderGalerie();
    const sourire = POSES_BEUFA.find(p => p.id === "pouce");
    const autres = melanger(POSES_BEUFA.filter(p => p.photo && p !== sourire)).concat(melanger(POSES_BEUFA.filter(p => !p.photo)));
    poses = avecPhotos() ? autres.slice(0, Math.max(0, 2 * parBloc - 1)).concat([sourire]) : autres;
    const imposees = new URLSearchParams(location.search).get("poses");   // test : ?poses=tada,pouce
    if (imposees && avecPhotos()) poses = imposees.split(",").map(id => POSES_BEUFA.find(p => p.id === id)).filter(Boolean);
    if (avecPhotos()) poses.forEach(chargerVideo);
    elMascotte.src = IMG("mains-hanches");
    fermerPose(); elPause.hidden = true;
    phase = "brosse";
    montrer("brossage");
    garderEcran();
    bip(523, .15); bip(784, .2, .16);
    parler(`${avecPrenom("C'est parti", " !")} On commence ${ZONES_VOIX[0]}, ${FACES_VOIX[0]}.`);
    volumeFond(); jouerFond();
    defiJusqua = 0; elMascotte.classList.remove("saute");
    remettreMicrobes(); preparerMystere();
    vieMicrobes.fill(1); tirsSchema.splice(0).forEach(t => t.el.remove());
    arene.microbes.length = arene.tirs.length = arene.eclats.length = arene.textes.length = 0; arene.rires = 0;
    { const W = elScene.clientWidth || 360, H = elScene.clientHeight || 600; for (let n = 0; n < 3; n++) nouveauMicrobe(W, H); }
    if (flux && DETECTION_BROSSAGE) DET.demarrer(elCamera, typeBrosse);
    if (flux && decorActuel()) INC.demarrer(elCamera);
    attente = sansVisage = mauvaisCote = 0; coteDit = -1; relanceA = 2; visageA = 3;
    derniere = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
    majAffichage();
  }

  function pleinEcran(oui) {
    try {
      const d = document, el = d.documentElement;
      if (oui && !d.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
      if (!oui && d.fullscreenElement && d.exitFullscreen) d.exitFullscreen().catch(() => {});
    } catch (e) {}
  }

  function arreter() {
    pleinEcran(false);
    cancelAnimationFrame(raf); lacherEcran(); stopperCamera(); phase = "accueil"; taire();
    fermerPose(); fermerPrepa(); elPause.hidden = true; montrer("accueil"); jouerFond();
  }

  const avecPhotos = () => mode === "beufa" && !!flux;

  function boucle(now) {
    const dtR = Math.max(0, Math.min(.25, (now - derniere) / 1000)), dt = dtR * VITESSE;
    derniere = now;
    if (enPauseMenu) { raf = requestAnimationFrame(boucle); return; }   // menu pause : tout est figé
    suivreDetection(dtR);
    if (phase === "brosse") {
      ecoule += dt * vitesseBrossage();   // façon Pokémon Smile : le temps n'avance que si on brosse
      if (ecoule >= duree) {
        if (!avecPhotos()) return terminer();
        ecoule = duree; seance = true; restePhotos = parBloc; debutBloc = true; commencerPause();   // photos de fin
      } else if (iPause < pauses.length && ecoule >= pauses[iPause]) {
        if (avecPhotos()) { restePhotos = parBloc; debutBloc = true; }   // photos du milieu
        commencerPause();
      }
    } else if (phase === "pause") {
      tPause += dt;
      if (poseActuelle && !cliche && compteA !== null && tPause >= compteA + POSE_COMPTE) { prendrePhoto(); clicA = tPause; }
      if (poseActuelle ? cliche && tPause >= clicA + POSE_APRES : tPause >= PAUSE_DUREE) {
        if (poseActuelle && --restePhotos > 0) commencerPause();       // pose suivante du même moment
        else if (seance) return terminer();
        else finirPause();
      }
    }
    majAffichage();
    majStudioPerso();
    majArene(dtR);
    raf = requestAnimationFrame(boucle);
  }
  // studio : l'utilisateur détouré, dessiné par-dessus Beufa (Beufa est derrière lui, comme sur la photo finale)
  function majStudioPerso() {
    const c = $("#studio-perso");
    const on = phase === "pause" && etapePose === "photo" && elPartenaire.classList.contains("apparu") && INC.etat.image;
    c.hidden = !on; if (!on) return;
    const W = Math.round(Math.min(480, elCadre.clientWidth)), H = Math.round(W * elCadre.clientHeight / Math.max(1, elCadre.clientWidth));
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    INC.dessinerSeul(c);
  }

  function indexZone() { return Math.max(0, Math.min(3, Math.floor(ecoule / (duree / 4)))); }

  // écrire un texte seulement s'il change (évite de refaire le style à chaque image)
  const ecrire = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  function majAffichage() {
    const reste = Math.max(0, Math.ceil(duree - ecoule));
    ecrire(elTemps, `${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, "0")}`);
    elAnneau.style.strokeDashoffset = String(CIRC * (ecoule / duree));

    const z = indexZone();
    const dureeZone = duree / 4;
    const p = Math.min(2, Math.floor(((ecoule - z * dureeZone) / dureeZone) * 3));
    ecrire(elZone, ZONES[z]);
    ecrire(elFace, FACES[p]);
    elPoints.forEach((d, i) => d.classList.toggle("on", i <= p));
    // en mode Beufa dents, on prévient avant chaque photo
    const avantPhoto = avecPhotos() && phase === "brosse" &&
      ((iPause < pauses.length && pauses[iPause] - ecoule < 5) || duree - ecoule < 5);
    const enDefi = !avantPhoto && ecoule < defiJusqua;
    ecrire(elAstuce, avantPhoto ? "📸 Prépare-toi : photo avec Beufa dans un instant !" : enDefi ? "⭐ Défi : " + defiActuel : ASTUCES[p]);
    elAstuce.classList.toggle("alerte", avantPhoto);
    if (avantPhoto && avecPhotos() && duree - ecoule < 5) ecrire(elAstuce, "🎉 Presque fini ! Ensuite : photo avec Beufa 📸");
    elAstuce.classList.toggle("defi", enDefi);
    if (avantPhoto && !alerteDite) { alerteDite = true; parler("Prépare-toi, photo avec Beufa dans 5 secondes !"); }
    if (!avantPhoto && phase === "brosse") alerteDite = false;
    majBouche(z, Math.max(0, Math.min(1, (ecoule - z * dureeZone) / dureeZone)), p);

    let zoneAnnoncee = false;
    if (z !== derniereZone) {
      zoneAnnoncee = derniereZone !== -1;
      for (let k = 0; k < z; k++) devoiler(k);
      if (derniereZone !== -1 && phase === "brosse") {
        bip(740, .12); vibrer(120);
        defiActuel = hasard(ton().defis); defiJusqua = ecoule + Math.min(8, duree / 12);
        parler(`Maintenant, ${ZONES_VOIX[z]} ! Défi : ${defiActuel}`);
        animerMascotte();
      }
      derniereZone = z;
    }
    if (p !== dernierPoint) {
      if (dernierPoint !== -1 && phase === "brosse" && z === derniereZone) {
        bip(520, .06);
        if (!zoneAnnoncee && !avantPhoto) parler(`${hasard(ton().bravos)} ${FACES_VOIX[p][0].toUpperCase() + FACES_VOIX[p].slice(1)} !`);
        if (!zoneAnnoncee) animerMascotte();
      }
      dernierPoint = p;
    }
    if (phase === "pause") {
      if (poseActuelle) {
        if (tPause >= POSE_PREP && etapePose === "demo") passerEnPhoto();
        if (etapePose === "photo" && compteA === null && !cliche) { if (apparuA === null) placement(); else suivreGeste(); }
        const n = compteA === null || cliche ? 0 : Math.ceil(compteA + POSE_COMPTE - tPause);
        if (n !== dernierCompte) {
          dernierCompte = n;
          elStudioCompte.textContent = n > 0 ? String(n) : "";
          if (n > 0) elCadre.classList.remove("placement");
          if (n > 0) {
            bip(600, .08); vibrer(40); parler(String(n));
            elStudioCompte.classList.remove("pop"); void elStudioCompte.offsetWidth; elStudioCompte.classList.add("pop");
            rejouer(elPartenaire, "battement");
          }
        }
      } else {
        elPauseCompte.textContent = String(Math.max(1, Math.ceil(PAUSE_DUREE - tPause)));
      }
    }
  }
  let dernierCompte = 0, alerteDite = false, defiActuel = "", defiJusqua = 0;

  /* ---------- mode créateur (menu ⚙️ Options > « Prendre mes photos de pose ») ----------
     Le créateur prend ses photos de pose avec la caméra avant, téléphone debout, dans le même cadre que
     l'utilisateur (son ovale à son côté, celui de l'utilisateur en gris), en miroir comme les photos de
     l'utilisateur. Il les enregistre puis les envoie pour le détourage (tools/createur.py). */
  const CONSIGNES_CREATEUR = {
    "high-five": "Main levée, paume tournée vers l'ovale gris, à hauteur de visage.",
    "check-poing": "Poing tendu vers l'ovale gris, coude plié, à mi-distance (pas vers l'objectif).",
    "pouce": "V de la victoire, l'autre main sur la hanche.",
    "coeur": "Demi-cœur avec tes mains, tourné vers l'ovale gris.",
    "pointe": "Montre la caméra du doigt, l'air complice.",
    "pensif": "Main au menton, l'air pensif, tourné vers l'ovale gris.",
    "bras-croises": "De profil, bras croisés, ton dos tourné vers l'ovale gris.",
    "mains-hanches": "Paumes vers le haut, mains tendues vers l'ovale gris à hauteur de ventre."
  };
  const elCreateur = $("#ecran-createur"), elCrVideo = $("#createur-video"), elCrApercu = $("#createur-apercu");
  let crFlux = null, crPose = null, crCompte = 0, crBlob = null;
  const elOptions = $("#options");
  $("#btn-options").addEventListener("click", () => { elOptions.hidden = false; });
  $("#options-fermer").addEventListener("click", () => { elOptions.hidden = true; });
  elOptions.addEventListener("click", e => { if (e.target === elOptions) elOptions.hidden = true; });
  $("#btn-createur").addEventListener("click", () => {
    elOptions.hidden = true;
    const l = $("#createur-liste"); l.innerHTML = "";
    POSES_BEUFA.forEach(p => {
      const b = document.createElement("button"); b.type = "button"; b.className = "tuile-decor pose";
      b.innerHTML = `<i>${p.emoji || "📸"}</i><span>${p.nom}${p.createur ? " ✓" : ""}</span>`;
      b.addEventListener("click", () => ouvrirCrStudio(p));
      l.appendChild(b);
    });
    $("#createur-studio").hidden = true; l.hidden = false; elCreateur.hidden = false; arreterFond();
  });
  function fermerCrStudio() {
    clearInterval(crCompte); if (crFlux) crFlux.getTracks().forEach(t => t.stop()); crFlux = null; elCrVideo.srcObject = null;
    $("#createur-studio").hidden = true; $("#createur-liste").hidden = false;
  }
  $("#createur-retour").addEventListener("click", () => { fermerCrStudio(); elCreateur.hidden = true; jouerFond(); });
  $("#createur-fermer").addEventListener("click", fermerCrStudio);
  async function ouvrirCrStudio(p) {
    crPose = p; crBlob = null;
    $("#createur-liste").hidden = true; $("#createur-studio").hidden = false;
    $("#createur-consigne").textContent = `${p.nom} — ${CONSIGNES_CREATEUR[p.id] || ""}`;
    elCrApercu.hidden = true; $("#createur-go").hidden = false; $("#createur-garder").hidden = true; $("#createur-refaire").hidden = true;
    $("#createur-cadre").className = `cadre createur-cote-${p.cote}`;
    try {
      crFlux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false });
      elCrVideo.srcObject = crFlux; await elCrVideo.play().catch(() => {});
    } catch (e) { $("#createur-consigne").textContent = "Caméra indisponible."; }
  }
  elCrVideo.addEventListener("loadedmetadata", () => placer($("#createur-boite"), elCrVideo, $("#createur-cadre")));
  $("#createur-go").addEventListener("click", () => {
    let n = 10; $("#createur-go").hidden = true; elCrApercu.hidden = true;
    const el = $("#createur-compte"); el.textContent = n; bip(600, .08);
    clearInterval(crCompte);
    crCompte = setInterval(() => {
      n--;
      if (n > 0) { el.textContent = n; bip(n <= 3 ? 880 : 600, .08); return; }
      clearInterval(crCompte); el.textContent = ""; crPhoto();
    }, 1000);
  });
  function crPhoto() {
    const v = elCrVideo, c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext("2d"); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(v, 0, 0);   // en miroir, comme l'utilisateur
    bip(1200, .05); vibrer(60);
    c.toBlob(b => {
      crBlob = b; elCrApercu.src = URL.createObjectURL(b); elCrApercu.hidden = false;
      $("#createur-garder").hidden = false; $("#createur-refaire").hidden = false;
    }, "image/jpeg", .95);
  }
  $("#createur-refaire").addEventListener("click", () => { elCrApercu.hidden = true; $("#createur-go").hidden = false; $("#createur-garder").hidden = true; $("#createur-refaire").hidden = true; });
  $("#createur-garder").addEventListener("click", async () => {
    if (!crBlob) return;
    const nom = `createur-${crPose.id}-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}.jpg`;
    const f = new File([crBlob], nom, { type: "image/jpeg" });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) return await navigator.share({ files: [f], title: nom }); } catch (e) { if (e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(crBlob); a.download = nom; a.click();
  });

  /* ---------- placement guidé dans le studio photo ---------- */
  let compteA = null, clicA = 0, okDepuis = 0, dernierePlace = 0, placeMsg = "";
  function placement() {
    if (videoFinA === null) return;                 // la vidéo du créateur joue encore
    const t = tPause - videoFinA;
    if (!DET.etat.photos) {                       // pas de détection : temps fixe
      if (t >= PLACE_SANS) apparaitre();
      return;
    }
    const maintenant = performance.now();
    if (maintenant - dernierePlace < 150) return;
    const dtR = Math.min(.5, (maintenant - (dernierePlace || maintenant)) / 1000);
    dernierePlace = maintenant;
    const v = DET.visage(elStudioVideo), ov = elCadre.querySelector(".cadre-tete"), co = elCadre.getBoundingClientRect(), r = ov.getBoundingClientRect();
    let msg, ok = false;
    if (!v || !co.width) msg = "Mets ta tête dans l'ovale";
    else {
      const ocx = (r.left + r.width / 2 - co.left) / co.width, ocy = (r.top + r.height / 2 - co.top) / co.height, ovh = r.height / co.height;
      const fx = 1 - v.cx, fy = v.haut + v.h / 2, taille = v.h / ovh;     // l'écran est en miroir
      const tolX = .09, tolY = .1;
      if (taille > 1.12) msg = "👣 Recule un peu";
      else if (taille < .62) msg = "👣 Approche-toi";
      else if (fx < ocx - tolX) msg = "➡️ Va vers la droite";
      else if (fx > ocx + tolX) msg = "⬅️ Va vers la gauche";
      else if (fy < ocy - tolY) msg = "⬇️ Baisse-toi un peu";
      else if (fy > ocy + tolY) msg = "⬆️ Monte un peu";
      else { msg = "✅ Parfait ! Fais la pose"; ok = true; }
    }
    okDepuis = ok ? okDepuis + dtR : 0;
    elCadre.classList.toggle("bien-place", ok);
    if (msg !== placeMsg) { placeMsg = msg; elStudioCompte.textContent = msg; if (ok) { bip(880, .08); vibrer(30); } }
    if ((ok && okDepuis >= PLACE_OK && t >= PLACE_MIN) || t >= PLACE_MAX) apparaitre();
  }

  /* ---------- apparition en direct + photo déclenchée par le geste ----------
     Bien placé : l'ombre devient le vrai créateur, à la taille de la tête de l'utilisateur (mesurée en direct).
     Poses avec contact : la photo part toute seule quand la main de l'utilisateur touche celle du créateur
     (« CHECK ! ») ; sinon, au bout de ATTENTE_GESTE s, un 3-2-1. Autres poses : 3-2-1 peu après l'apparition. */
  const ATTENTE_GESTE = 9;   // s pour toucher sa main avant le 3-2-1
  const TEXTE_GESTE = { poing: "👊 Touche mon poing !", paume: "✋ Tape dans ma main !", dessous: "🙌 Tape dans mes mains !" };
  const CRI_GESTE = { poing: "💥 CHECK !", paume: "💥 TOPE LÀ !", dessous: "💥 BIEN JOUÉ !" };
  let apparuA = null, visageLive = null, gesteA = 0;
  function ratioStudio() { const v = elStudioVideo; return v.videoWidth ? v.videoWidth / v.videoHeight : 3 / 4; }
  function apparaitre() {
    const p = poseActuelle;
    apparuA = tPause; okDepuis = 0;
    elCadre.classList.remove("placement", "bien-place");
    if (!p.createur) return commencerCompte();       // Beufa (pas de photo du créateur) : 3-2-1 direct
    elCadre.classList.add("geste");                  // consignes de geste en texte (pas en gros chiffres)
    $("#contour").hidden = true;
    if (!p.video || !p.images) {                     // photo fixe : il apparaît maintenant
      elPartenaire.classList.add("apparu"); rejouer(elPartenaire, "surgit");
      elBulle.textContent = hasard(["Coucou, c'est moi, Beufa !", "Surprise, c'est moi !", "Me voilà !"]); elBulle.classList.remove("reaction"); rejouer(elBulle, "pop");
      bip(784, .1); bip(1047, .12, .1); bip(1319, .16, .2); vibrer([40, 30, 80]);
    } else bip(880, .08);
    elStudioCompte.textContent = p.main ? TEXTE_GESTE[p.main.contact] : p.video ? "😄 Fais comme moi… ou invente ta pose !" : "😄 Prends la pose avec moi !";
    rejouer(elStudioCompte, "pop");
  }
  function suivreGeste() {
    const p = poseActuelle, t = tPause - apparuA;
    // sans contact : le temps de prendre la pose (plus long après une vidéo), puis 3-2-1
    if (!p.createur || !p.main || !DET.etat.photos) { if (t >= (p.video ? 4 : 2)) commencerCompte(); return; }
    if (t >= ATTENTE_GESTE) return commencerCompte();
    const maintenant = performance.now();
    if (maintenant - gesteA < 200) return;
    gesteA = maintenant;
    const ratio = ratioStudio(), v = DET.visage(elStudioVideo);
    if (v) {                                          // le créateur suit la taille de la tête de l'utilisateur
      visageLive = { haut: v.haut, h: v.h, cx: 1 - v.cx };
      elPartenaire.style.cssText = stylePlace(p, ratio, visageLive);
    }
    const r = placeCreateur(p, ratio, 1, visageLive);
    const px = (r.x + p.main.x * r.w) / ratio, py = r.y + p.main.y * r.h;   // sa main (fractions de l'image)
    const touche = DET.mains(elStudioVideo).some(m => {
      const ux = 1 - m.x, uy = m.y, dx = (ux - px) * ratio, dy = uy - py, seuil = Math.max(.07, m.taille * 1.3);
      return p.main.contact === "dessous" ? Math.abs(dx) < seuil * 1.2 && dy < 0 && dy > -seuil * 2.2 : Math.hypot(dx, dy) < seuil;
    });
    if (touche) {                                     // contact : photo tout de suite
      elStudioCompte.textContent = CRI_GESTE[p.main.contact]; rejouer(elStudioCompte, "pop");
      prendrePhoto(); clicA = tPause;
    }
  }
  function commencerCompte() {
    compteA = tPause; elCadre.classList.remove("placement", "bien-place", "geste"); elStudioCompte.textContent = "";
  }

  /* ---------- détection du brossage (js/detection.js), façon Pokémon Smile ----------
     Le chrono s'arrête si Beufa voit ton visage mais pas de brossage (après 1,2 s de tolérance) ;
     au bout de 8 s il repart doucement, pour ne jamais bloquer si la détection se trompe.
     Visage introuvable ou détection indisponible : le chrono avance normalement. */
  const DEBUG = new URLSearchParams(location.search).has("debug");
  const elDet = $("#detecteur"), elMousse = $("#mousse-bouche"), gM = elMousse.getContext("2d");
  let attente = 0, sansVisage = 0, mauvaisCote = 0, coteDit = -1, relanceA = 2, visageA = 3, conseilJusqua = 0, conseil = "";
  const bulles = []; let mousseSale = false;
  const RELANCES = {
    enfant: ["Hé ! Je ne te vois pas brosser !", "Allez, la brosse bouge !", "Les microbes en profitent, brosse !", "Le temps s'arrête si tu ne brosses pas !"],
    adulte: ["Le chrono attend que tu brosses.", "On reprend le brossage ?", "Pas de brossage, pas de chrono."]
  };
  const detActive = () => DETECTION_BROSSAGE && flux && DET.etat.statut === "pret";
  function vitesseBrossage() {
    if (!detActive() || attente < 1.2) return 1;
    return attente > 8 ? .5 : 0;
  }
  function suivreDetection(dtR) {
    const d = DET.etat, actif = phase === "brosse" && detActive();
    if (actif) {
      attente = d.visage && !d.brosse ? attente + dtR : 0;
      sansVisage = d.visage ? 0 : sansVisage + dtR;
      if (attente < 1.2) relanceA = 2;
      else if (attente >= relanceA) { relanceA = attente + 7; parler(hasard(RELANCES[window.BeufaJeu.estAdulte() ? "adulte" : "enfant"]), false); vibrer(60); }
      if (sansVisage < 1) visageA = 3;
      else if (sansVisage >= visageA) { visageA = sansVisage + 12; parler("Je ne vois pas ta bouche ! Mets ta tête bien face au téléphone.", false); }
      // côté brossé (approximatif) : seulement face extérieure et dessus des dents, et sans insister
      const z = indexZone(), p = Math.min(2, Math.floor(((ecoule - z * duree / 4) / (duree / 4)) * 3));
      const attendu = ZONES[z].includes("gauche") ? "gauche" : "droite";
      if (d.brosse && d.cote && p !== 1) mauvaisCote = d.cote !== attendu ? mauvaisCote + dtR : Math.max(0, mauvaisCote - dtR);
      if (mauvaisCote > 3 && coteDit !== z * 3 + p) {
        coteDit = z * 3 + p; mauvaisCote = 0;
        conseil = `👉 Plutôt à ${attendu} !`; conseilJusqua = performance.now() + 3500;
        parler(`Plutôt à ${attendu} !`, false);
      }
    }
    // pastille : ce que Beufa voit
    const montrerPastille = DETECTION_BROSSAGE && flux && phase === "brosse" && d.statut !== "eteint" && d.statut !== "indisponible";
    let txt = "", cls = "detecteur";
    if (montrerPastille) {
      if (performance.now() < conseilJusqua) { txt = conseil; cls += " conseil"; }
      else if (sansVisage > 1) { txt = "🙈 Je ne vois pas ta bouche"; cls += " perdu"; }
      else if (attente >= 1.2) { txt = "⏸ Brosse pour avancer !"; cls += " attend"; }
      // tout va bien : rien à afficher (moins d'infos à l'écran)
    }
    elDet.hidden = !txt;
    if (elDet.textContent !== txt) elDet.textContent = txt;
    if (elDet.className !== cls) elDet.className = cls;
    dessinerMousse(dtR, actif);
    majFenetre();
  }
  /* place de la vidéo dans l'écran, mise en cache : la lire à chaque image forçait le navigateur à refaire
     la mise en page (audit). Recalculée seulement si la vidéo change de taille ou de vue. */
  let boiteVid = null;
  const boiteCam = () => boiteVid || (boiteVid = { ew: elCamera.offsetWidth, eh: elCamera.offsetHeight, ol: elCamera.offsetLeft, ot: elCamera.offsetTop });
  if (window.ResizeObserver) new ResizeObserver(() => { boiteVid = null; }).observe(elCamera);
  window.addEventListener("resize", () => { boiteVid = null; });
  new MutationObserver(() => { boiteVid = null; }).observe(elScene, { attributes: true, attributeFilter: ["class"] });

  // incrustation : le canvas couvre l'image entière de la caméra, le détourage dessine la personne dedans
  function majIncruste(v) {
    const { ew, eh, ol, ot } = boiteCam(), sc = Math.min(ew / v.videoWidth, eh / v.videoHeight);
    const dw = v.videoWidth * sc, dh = v.videoHeight * sc, k = Math.min(1.5, window.devicePixelRatio || 1);
    const W = Math.round(Math.min(480, dw * k)), H = Math.round(W * dh / dw);
    if (elFenetre.width !== W || elFenetre.height !== H) { elFenetre.width = W; elFenetre.height = H; }
    const x = ol + (ew - dw) / 2, st = `left:${x}px;top:${ot}px;width:${dw}px;height:${dh}px`;
    if (elFenetre.dataset.st !== st) { elFenetre.dataset.st = st; elFenetre.style.cssText = st; }
    incGeo = { x, y: ot, w: dw, h: dh };
    INC.dessiner(elFenetre);
  }

  /* fenêtre caméra posée sur le décor (sans détourage) : un canvas bordé de néon, un peu plus petit que l'image
     de la caméra pour que le décor se voie autour. Le visage (mesuré une fois par seconde) est gardé au centre :
     zoom si on est loin ou trop près du bord, et la fenêtre glisse sur le décor pour suivre la tête. Lissé. */
  const elFenetre = $("#fenetre-cam"), gF = elFenetre.getContext("2d");
  const HAUT_FEN = 44;    // place au-dessus de la fenêtre pour la pastille de détection (px)
  const TAILLE_FEN = .7;                        // taille de la fenêtre par rapport à l'image entière
  let recadre = null, mesureA = 0, fenGeo = null;             // x, y, t : coin et taille du morceau d'image montré ; dx : glissement
  let incGeo = null;
  function majFenetre() {
    const v = elCamera;
    const visible = !!(flux && decorActuel() && elScene.classList.contains("vue-miroir") && (phase === "brosse" || phase === "pause") && v.videoWidth);
    // la personne dans le décor dès que le détourage est prêt ; sinon (en attendant, ou s'il est impossible) la fenêtre
    const inc = visible && INC.etat.statut === "pret" && INC.etat.image;
    elScene.classList.toggle("incruste", inc);
    elScene.classList.toggle("fenetre", visible && !inc);
    if (inc) { recadre = null; fenGeo = null; return majIncruste(v); }
    incGeo = null;
    if (!visible) { recadre = null; fenGeo = null; return; }
    const { ew, eh, ol, ot } = boiteCam(), sc = Math.min(ew / v.videoWidth, eh / v.videoHeight);
    const fw = v.videoWidth * sc * TAILLE_FEN, fh = v.videoHeight * sc * TAILLE_FEN, k = Math.min(1.5, window.devicePixelRatio || 1);
    const W = Math.round(Math.min(480, fw * k)), H = Math.round(W * fh / fw);   // 480 px suffisent et allègent
    if (elFenetre.width !== W || elFenetre.height !== H) { elFenetre.width = W; elFenetre.height = H; }
    const st = `left:${ol + (ew - fw) / 2}px;top:${ot + HAUT_FEN}px;width:${fw}px;height:${fh}px`;
    if (elFenetre.dataset.st !== st) { elFenetre.dataset.st = st; elFenetre.style.cssText = st; }   // pas de mise en page à chaque image
    if (!recadre) recadre = { x: 0, y: 0, t: 1, dx: 0, cible: { x: 0, y: 0, t: 1, dx: 0 } };
    const maintenant = performance.now();
    if (maintenant - mesureA > 1000) {             // dernière position du visage donnée par l'analyse (worker)
      mesureA = maintenant;
      const f = DET.etat.visage ? DET.etat.cadre : null;
      if (f) {
        const t = Math.max(.55, Math.min(1, f.h / .34));            // la tête fait ~34 % de la hauteur de la fenêtre
        const x = Math.max(0, Math.min(1 - t, f.cx - t / 2));
        const y = Math.max(0, Math.min(1 - t, f.haut + f.h / 2 - .4 * t));
        const xf = 1 - (f.cx - x) / t;                             // le visage dans la fenêtre (en miroir)
        const marge = (ew - fw) / 2 + 4;                           // la fenêtre reste dans l'écran
        const dx = Math.max(-marge, Math.min(marge, (.5 - xf) * fw));
        recadre.cible = { x, y, t, dx };
      }
    }
    const c = recadre.cible, a = .06;
    for (const q of ["x", "y", "t", "dx"]) recadre[q] += (c[q] - recadre[q]) * a;
    elFenetre.style.transform = `translateX(${recadre.dx.toFixed(1)}px)`;   // glissement sans mise en page
    fenGeo = { x: ol + (ew - fw) / 2 + recadre.dx, y: ot + HAUT_FEN, fw, fh, rx: recadre.x, ry: recadre.y, t: recadre.t };
    const vw = v.videoWidth, vh = v.videoHeight;
    gF.setTransform(-1, 0, 0, 1, W, 0);                            // miroir
    gF.drawImage(v, recadre.x * vw, recadre.y * vh, recadre.t * vw, recadre.t * vh, 0, 0, W, H);
  }
  // bulles de mousse sur la bouche quand on brosse (+ zones analysées en mode ?debug)
  const vieMicrobes = [1, 1, 1, 1, 1, 1];   // vie des microbes de la zone en cours (taille sur le schéma)

  /* ---------- l'arène aux microbes (façon Pokémon Smile) ----------
     Des microbes se baladent au milieu de l'écran (pas sur le visage). Quand on brosse, Beufa dents leur tire
     dessus : ils clignotent puis éclatent en confettis (« POP ! »). Quand on ne brosse pas, ils reviennent de
     plus en plus nombreux et grossissent en ricanant. */
  const elArene = $("#arene"), gA = elArene.getContext("2d");
  const arene = { microbes: [], tirs: [], eclats: [], textes: [], tirA: 0, naissA: 0, sale: false, rires: 0 };
  const AR = { max: 8, tirToutes: .3, coups: 5 };
  /* zone de balade : avec la caméra, la bande du milieu de l'écran (sous le visage, au-dessus du schéma) ;
     sans caméra, l'intérieur de l'anneau des dents du grand schéma */
  function zoneArene(W, H) {
    if (elScene.classList.contains("avec-camera")) return { x0: W * .1, x1: W * .9, y0: H * .4, y1: H * .63, r: Math.min(W, H) };
    const b = $("#bouche").getBoundingClientRect(), sr = elScene.getBoundingClientRect();
    if (!b.width) return { x0: W * .25, x1: W * .75, y0: H * .3, y1: H * .55, r: Math.min(W, H) * .8 };
    const x = b.left - sr.left, y = b.top - sr.top;
    return { x0: x + b.width * .3, x1: x + b.width * .7, y0: y + b.height * .32, y1: y + b.height * .68, r: b.width * .75 };
  }
  function nouveauMicrobe(W, H, x, y) {
    const Z = zoneArene(W, H), r = Z.r * (.03 + Math.random() * .015);
    arene.microbes.push({ x: x ?? Z.x0 + Math.random() * (Z.x1 - Z.x0), y: y ?? Z.y0 + Math.random() * (Z.y1 - Z.y0),
      vx: (Math.random() - .5) * W * .25, vy: (Math.random() - .5) * H * .08, r, taille: 0, coups: 0, flash: 0, ph: Math.random() * 7,
      chef: Math.random() < .12, forme: Array.from({ length: 9 }, () => Math.random() - .5),
      taches: Array.from({ length: 4 }, () => [Math.random() * 7, Math.random() * .55, .12 + Math.random() * .12]),
      couleur: ["#6fbf2e", "#8fc42a", "#4fae3c", "#a3b82a"][Math.floor(Math.random() * 4)] });
  }
  /* microbe façon « pub pour savon » : petite boule visqueuse irrégulière, couverte de cils, avec des taches */
  function dessinerGerme(g, m, t) {
    const r = m.r * m.taille * (m.chef ? 1.35 : 1), c = m.chef ? "#7a3fa0" : m.couleur, ph = t * 3 + m.ph, n = m.forme.length;
    const ray = a => { const u = (a / (Math.PI * 2) * n + n) % n, k = Math.floor(u), f = u - k;
      const o = m.forme[k] * (1 - f) + m.forme[(k + 1) % n] * f; return r * (1 + o * .28 + Math.sin(ph + a * 3) * .04); };
    g.save(); g.translate(m.x, m.y); g.rotate(m.ph + Math.sin(ph * .3) * .3);
    if (m.chef) {
      const h = g.createRadialGradient(0, 0, r * .8, 0, 0, r * 1.9);
      h.addColorStop(0, "rgba(122,63,160,.45)"); h.addColorStop(1, "rgba(122,63,160,0)");
      g.fillStyle = h; g.beginPath(); g.arc(0, 0, r * (1.8 + Math.sin(ph * 2) * .1), 0, 7); g.fill();
    }
    // cils tout autour
    g.strokeStyle = c; g.lineWidth = Math.max(1, r * .07); g.lineCap = "round"; g.beginPath();
    for (let k = 0; k < 26; k++) {
      const a = k / 26 * Math.PI * 2, R = ray(a), l = r * (.22 + Math.sin(ph * 2 + k) * .06), d = Math.sin(ph * 2 + k * 1.7) * .25;
      g.moveTo(Math.cos(a) * R * .97, Math.sin(a) * R * .97); g.lineTo(Math.cos(a + d * .3) * (R + l), Math.sin(a + d * .3) * (R + l));
    }
    g.stroke();
    // corps
    g.beginPath();
    for (let k = 0; k <= 36; k++) { const a = k / 36 * Math.PI * 2, R = ray(a); k ? g.lineTo(Math.cos(a) * R, Math.sin(a) * R) : g.moveTo(Math.cos(a) * R, Math.sin(a) * R); }
    g.closePath();
    const gr = g.createRadialGradient(-r * .35, -r * .35, r * .05, 0, 0, r * 1.2);
    gr.addColorStop(0, "rgba(255,255,230,.9)"); gr.addColorStop(.3, c); gr.addColorStop(1, "rgba(20,40,5,.95)");
    g.fillStyle = gr; g.fill();
    g.strokeStyle = m.flash > 0 ? "#fff" : "rgba(15,35,5,.8)"; g.lineWidth = Math.max(1.2, r * (m.flash > 0 ? .16 : .07)); g.stroke();
    // taches et petites bulles à l'intérieur
    g.fillStyle = "rgba(25,50,5,.45)";
    for (const [a, d, s] of m.taches) { g.beginPath(); g.arc(Math.cos(a) * d * r, Math.sin(a) * d * r, s * r, 0, 7); g.fill(); }
    g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-r * .35, -r * .4, r * .18, r * .1, -.6, 0, 7); g.fill();
    g.restore();
  }
  function eclater(m) {
    // éclatement : onde de choc + gouttelettes de la couleur du microbe (pas de confettis)
    const c = m.chef ? "#7a3fa0" : m.couleur;
    for (let k = 0; k < (m.chef ? 22 : 12); k++) {
      const a = Math.random() * 7, v = m.r * (3 + Math.random() * 5);
      arene.eclats.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - m.r, r: m.r * (.08 + Math.random() * .12), c, vie: 1 });
    }
    arene.textes.push({ x: m.x, y: m.y, onde: true, r: m.r * (m.chef ? 1.4 : 1), vie: 1 });
    bip(m.chef ? 220 : 320, .06); bip(160, .08, .04);
  }
  function majArene(dtR) {
    const actif = phase === "brosse";
    if (!actif && !arene.eclats.length && !arene.textes.length) {
      if (arene.sale) { gA.setTransform(1, 0, 0, 1, 0, 0); gA.clearRect(0, 0, elArene.width, elArene.height); arene.sale = false; }
      if (phase !== "brosse" && phase !== "pause") arene.microbes.length = arene.tirs.length = 0;
      return;
    }
    arene.sale = true;
    const W = elScene.clientWidth, H = elScene.clientHeight, k = Math.min(2, window.devicePixelRatio || 1);
    if (elArene.width !== Math.round(W * k) || elArene.height !== Math.round(H * k)) { elArene.width = Math.round(W * k); elArene.height = Math.round(H * k); }
    gA.setTransform(k, 0, 0, k, 0, 0); gA.clearRect(0, 0, W, H);
    const t = performance.now() / 1000;
    const brosse = actif && vitesseBrossage() > 0 && (!detActive() || DET.etat.brosse) && attente < 1.2;
    if (actif) {
      // naissances : rares quand on brosse, de plus en plus quand on ne brosse pas
      // en brossant : toujours quelques microbes à viser (on a le temps de les voir avant qu'ils éclatent)
      const cadence = brosse ? (arene.microbes.length < 2 ? 1 : 2.6) : Math.max(1.1, 2 - arene.rires * .06);
      if (t - arene.naissA > cadence && arene.microbes.length < AR.max) {
        const Z = zoneArene(W, H), cam = elScene.classList.contains("avec-camera");
        arene.naissA = t; nouveauMicrobe(W, H, cam ? (Math.random() < .5 ? -W * .05 : W * 1.05) : Z.x0 + Math.random() * (Z.x1 - Z.x0));
        if (!brosse) arene.rires++;
      }
      if (brosse) arene.rires = 0;
      // tirs de Beufa dents (en bas à droite) vers le microbe le plus proche
      if (brosse && arene.microbes.length && t - arene.tirA > AR.tirToutes) {
        arene.tirA = t;
        const mr = elMascotte.getBoundingClientRect(), sr = elScene.getBoundingClientRect();
        const ox = mr.width ? mr.left - sr.left + mr.width * .45 : W * .85, oy = mr.height ? mr.top - sr.top + mr.height * .08 : H * .8;
        const cible = arene.microbes.filter(m => m.taille > .6).sort((a, b) => b.coups - a.coups)[0];
        if (cible) arene.tirs.push({ x0: ox, y0: oy, m: cible, t: 0 });
      }
    }
    // microbes : balade dans la zone, grossissent si on ne brosse pas
    const Z = zoneArene(W, H), lx = Z.x1 - Z.x0;
    elArene.classList.toggle("dessus", !elScene.classList.contains("avec-camera"));
    for (const m of arene.microbes) {
      m.taille = Math.min(brosse ? 1 : 1.35, m.taille + dtR * (m.taille < 1 ? 2.5 : .08));
      m.flash = Math.max(0, m.flash - dtR);
      m.vx += (Math.random() - .5) * W * .6 * dtR; m.vy += (Math.random() - .5) * H * .2 * dtR;
      m.vx = Math.max(-lx * .4, Math.min(lx * .4, m.vx)); m.vy = Math.max(-H * .1, Math.min(H * .1, m.vy));
      m.x += m.vx * dtR; m.y += m.vy * dtR;
      if (m.x < Z.x0 && m.vx < 0 || m.x > Z.x1 && m.vx > 0) m.vx = -m.vx * .8 + (m.x < Z.x0 ? 1 : -1) * lx * .05;
      if (m.y < Z.y0 && m.vy < 0 || m.y > Z.y1 && m.vy > 0) m.vy = -m.vy * .8 + (m.y < Z.y0 ? 1 : -1) * H * .02;
      dessinerGerme(gA, m, t);
    }
    // tirs : étoiles lumineuses
    gA.save(); gA.shadowColor = "#2ee6ff"; gA.shadowBlur = 10;
    for (let i = arene.tirs.length - 1; i >= 0; i--) {
      const s = arene.tirs[i]; s.t += dtR / .3;
      if (!arene.microbes.includes(s.m)) { arene.tirs.splice(i, 1); continue; }
      if (s.t >= 1) {
        arene.tirs.splice(i, 1); s.m.flash = .1; s.m.coups++;
        if (s.m.coups >= (s.m.chef ? AR.coups + 3 : AR.coups)) { eclater(s.m); arene.microbes.splice(arene.microbes.indexOf(s.m), 1); }
        continue;
      }
      const x = s.x0 + (s.m.x - s.x0) * s.t, y = s.y0 + (s.m.y - s.y0) * s.t - Math.sin(s.t * Math.PI) * H * .05;
      gA.fillStyle = "#fff"; gA.beginPath(); gA.arc(x, y, Math.max(4, W * .012), 0, 7); gA.fill();
    }
    gA.restore();
    // gouttelettes et ondes de choc
    for (let i = arene.eclats.length - 1; i >= 0; i--) {
      const e = arene.eclats[i]; e.vie -= dtR * 1.6; e.x += e.vx * dtR; e.y += e.vy * dtR; e.vy += H * .6 * dtR;
      if (e.vie <= 0) { arene.eclats.splice(i, 1); continue; }
      gA.globalAlpha = Math.min(.9, e.vie * 1.5); gA.fillStyle = e.c; gA.beginPath(); gA.arc(e.x, e.y, e.r * (.6 + e.vie * .4), 0, 7); gA.fill();
    }
    for (let i = arene.textes.length - 1; i >= 0; i--) {
      const o = arene.textes[i]; o.vie -= dtR * 2.2;
      if (o.vie <= 0) { arene.textes.splice(i, 1); continue; }
      gA.globalAlpha = o.vie * .8; gA.strokeStyle = "#e8fbff"; gA.lineWidth = Math.max(1.5, o.r * .12 * o.vie);
      gA.beginPath(); gA.arc(o.x, o.y, o.r * (1 + (1 - o.vie) * 1.8), 0, 7); gA.stroke();
    }
    gA.globalAlpha = 1;
  }

  function dessinerMousse(dtR, actif) {
    const d = DET.etat, v = elCamera, miroir = elScene.classList.contains("vue-miroir");
    const voir = actif && miroir && v.videoWidth;
    elMousse.hidden = !voir;
    if (!voir) { bulles.length = 0; return; }
    const { ew, eh, ol, ot } = boiteCam(), k = Math.min(2, window.devicePixelRatio || 1);
    if (elMousse.width !== Math.round(ew * k) || elMousse.height !== Math.round(eh * k)) { elMousse.width = Math.round(ew * k); elMousse.height = Math.round(eh * k); }
    const st = `left:${ol}px;top:${ot}px;width:${ew}px;height:${eh}px`;
    if (elMousse.dataset.st !== st) { elMousse.dataset.st = st; elMousse.style.cssText = st; }
    if (!bulles.length && !(d.brosse && d.bouche) && !DEBUG) {   // rien à dessiner : on ne touche pas au canvas
      if (mousseSale) { gM.setTransform(1, 0, 0, 1, 0, 0); gM.clearRect(0, 0, elMousse.width, elMousse.height); mousseSale = false; }
      return;
    }
    mousseSale = true;
    // image entière (contain) collée en haut, en miroir
    const sc = Math.min(ew / v.videoWidth, eh / v.videoHeight), dw = v.videoWidth * sc, ox = (ew - dw) / 2;
    // point de l'image brute -> écran ; avec la fenêtre caméra, on suit son recadrage, son zoom et son glissement
    const f = elScene.classList.contains("fenetre") && fenGeo, inc = elScene.classList.contains("incruste") && incGeo;
    const ecran = inc
      ? (nx, ny) => { const q = INC.ecran(nx, ny); return { x: inc.x - ol + q.x * inc.w, y: inc.y - ot + q.y * inc.h }; }
      : f
      ? (nx, ny) => ({ x: f.x - ol + (1 - (nx - f.rx) / f.t) * f.fw, y: f.y - ot + (ny - f.ry) / f.t * f.fh })
      : (nx, ny) => ({ x: ox + (1 - nx) * dw, y: ny * v.videoHeight * sc });
    gM.setTransform(k, 0, 0, k, 0, 0); gM.clearRect(0, 0, ew, eh);
    if (DEBUG && d.brosse && d.bouche) {          // bulles de mousse : seulement en mode réglage (trop envahissantes)
      const c = ecran(d.bouche.x, d.bouche.y), L = d.bouche.l * (inc ? inc.w * INC.zoom() : f ? f.fw / f.t : dw);
      if (Math.random() < .6) for (let i = 0; i < 1; i++) bulles.push({ x: c.x + (Math.random() - .5) * L * .7, y: c.y + (Math.random() - .3) * L * .25,
        r: L * (.03 + Math.random() * .06), vx: (Math.random() - .5) * L * .6, vy: -L * (.3 + Math.random() * .5), vie: 1 });
    }
    for (let i = bulles.length - 1; i >= 0; i--) {
      const b = bulles[i]; b.vie -= dtR * 1.1; b.x += b.vx * dtR; b.y += b.vy * dtR;
      if (b.vie <= 0) { bulles.splice(i, 1); continue; }
      gM.globalAlpha = Math.min(1, b.vie * 1.5);
      gM.fillStyle = "rgba(255,255,255,.55)"; gM.strokeStyle = "rgba(143,227,234,.95)"; gM.lineWidth = 1.5;
      gM.beginPath(); gM.arc(b.x, b.y, b.r, 0, 7); gM.fill(); gM.stroke();
      gM.fillStyle = "#fff"; gM.beginPath(); gM.arc(b.x - b.r * .35, b.y - b.r * .35, b.r * .25, 0, 7); gM.fill();
    }
    gM.globalAlpha = 1;
    if (bulles.length > 40) bulles.splice(0, bulles.length - 40);
    if (DEBUG && d.zones) {
      const z = d.zones, rect = (r, coul) => {
        const a = ecran((r.x + r.w) / z.vw, r.y / z.vh), b = ecran(r.x / z.vw, (r.y + r.h) / z.vh);
        gM.strokeStyle = coul; gM.lineWidth = 2; gM.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      };
      rect(z.b, d.brosse ? "#3ddc84" : "#ff5c8a"); rect(z.f, "#ffd166");
      gM.fillStyle = "rgba(0,0,0,.6)"; gM.fillRect(0, 48, 210, 44);
      gM.fillStyle = "#fff"; gM.font = "bold 13px system-ui";
      gM.fillText(`niveau ${(d.niveau * 100).toFixed(0)}  brosse ${d.brosse ? "OUI" : "non"}  côté ${d.cote || "-"}`, 8, 66);
      gM.fillText(`attente ${attente.toFixed(1)} s  vu ${d.tempsBrosse.toFixed(0)}/${d.tempsVisible.toFixed(0)} s`, 8, 84);
    }
  }

  // carte surprise : un quart se dévoile à chaque zone terminée
  const elMystere = $("#mystere");
  let carteSession = null;
  function preparerMystere() {
    carteSession = JEU.choisirCarte();
    elMystere.innerHTML = "";
    elMystere.appendChild(JEU.carteEl(carteSession));
    const t = document.createElement("div"); t.className = "tuiles";
    for (let i = 0; i < 4; i++) { const u = document.createElement("i"); u.textContent = "?"; t.appendChild(u); }
    elMystere.appendChild(t);
  }
  function devoiler(k) {
    const u = elMystere.querySelectorAll(".tuiles i")[k];
    if (u && !u.classList.contains("partie")) { u.classList.add("partie"); bip(1046, .08); bip(1568, .1, .08); }
  }

  // Beufa change de pose et saute
  function animerMascotte() {
    elMascotte.src = IMG(hasard(TOUTES_POSES.filter(x => !elMascotte.src.endsWith(`pose-${x}.png`))));
    elMascotte.classList.remove("saute"); void elMascotte.offsetWidth; elMascotte.classList.add("saute");
  }
  elMascotte.addEventListener("animationend", e => { if (e.animationName === "saute-m") elMascotte.classList.remove("saute"); });

  function commencerPause() {
    phase = "pause"; tPause = 0;
    if (!seance && (!avecPhotos() || debutBloc)) iPause++;
    finale = seance && restePhotos === 1;
    premiere = debutBloc; debutBloc = false;
    bip(880, .15); bip(660, .15, .17); vibrer([150, 80, 150]);
    DET.pause(true); INC.pause(true);
    if (avecPhotos()) {
      INC.demarrer(elStudioVideo);                    // détourage en direct dans le studio : l'utilisateur passe devant Beufa
      poseActuelle = poses[poseIdx++ % poses.length]; cliche = false; dernierCompte = 0;
      compteA = null; clicA = 0; okDepuis = 0; dernierePlace = 0; placeMsg = ""; apparuA = null; visageLive = null; gesteA = 0; videoFinA = null;
      return ouvrirPose(poseActuelle);
    }
    elPause.querySelectorAll(".pause-img").forEach(n => n.remove());
    const img = new Image(); img.alt = ""; img.className = "pause-img";
    const pose = poses[poseIdx++ % poses.length];
    img.src = IMG(pose.mascotte);
    elPauseTitre.textContent = "Fais comme moi\u00a0!";
    elPauseSuite.innerHTML = "";
    elPauseSuite.append(pose.geste || pose.consigne, Object.assign(document.createElement("small"), { textContent: `Ensuite : ${ZONES[indexZone()].toLowerCase()}` }));
    parler(`Pause ! Fais comme moi : ${pose.geste || pose.consigne}`);
    elPause.querySelector(".pause-boite").insertBefore(img, elPauseCompte);
    elPause.hidden = false;
  }

  function finirPause() {
    const apresPhoto = !!poseActuelle;
    phase = "brosse"; fermerPose(); elPause.hidden = true; DET.pause(false); if (flux && decorActuel()) INC.demarrer(elCamera); attente = 0;
    bip(523, .1); bip(784, .15, .12);
    parler(apresPhoto ? `Reprends ta brosse ! On continue ${ZONES_VOIX[indexZone()]}.` : `C'est reparti, ${ZONES_VOIX[indexZone()]} !`);
  }

  /* ---------- studio photo plein écran ----------
     1) Beufa montre la pose en très grand ; 2) caméra plein écran (image entière, sans zoom)
     avec Beufa à côté, 3-2-1, photo ; 3) aperçu + réaction. */
  const elPauseTitre = $("#pause-titre"), elStudio = $("#studio"), elStudioVideo = $("#studio-video");
  const elCadre = $("#cadre"), elPartenaire = $("#partenaire"), elBulle = $("#bulle"), elApercu = $("#apercu"), elFlash = $("#flash");
  const elStudioHaut = $("#studio-haut"), elStudioCompte = $("#studio-compte");
  const elDemoTitre = $("#demo-titre"), elDemoImg = $("#demo-img"), elDemoConsigne = $("#demo-consigne");
  let etapePose = "";

  // la vidéo et le cadre prennent exactement le format de la caméra, le plus grand possible
  function placer(boite, video, cadre) {
    const vw = video.videoWidth || 3, vh = video.videoHeight || 4;
    const sw = boite.clientWidth, sh = boite.clientHeight;
    let w = sw, h = sw * vh / vw;
    if (h > sh) { h = sh; w = sh * vw / vh; }
    const st = `left:${(sw - w) / 2}px;top:${(sh - h) / 2}px;width:${w}px;height:${h}px`;
    video.style.cssText = st; cadre.style.cssText = st;
  }
  const placerCadre = () => { placer(elStudio, elStudioVideo, elCadre); placeGardee(); };
  // la place gardée (pointillés) : là où le créateur (ou Beufa) apparaîtra après le brossage
  let poseStudio = null;
  function placeGardee() {
    const p = poseStudio; if (!p) return;
    const st = elPartenaire.style;
    const elCible = $("#cible"), elContour = $("#contour");
    elCible.hidden = true; elContour.hidden = true; elCadre.classList.remove("avec-contour");
    if (p.createur) {
      // son ombre, à sa vraie place (la photo reste une surprise) + la cible où mettre la main
      const v = elStudioVideo, ratio = v.videoWidth ? v.videoWidth / v.videoHeight : 3 / 4;
      st.cssText = stylePlace(p, ratio);
      if (avecContour(p)) {
        elContour.src = p.imgContour.src; elContour.style.cssText = pct(placeContour(p, ratio));
        elContour.hidden = false; elCadre.classList.add("avec-contour");
      }
      if (p.cible) {
        const r = placeCreateur(p, ratio, 1);
        elCible.style.left = Math.max(6, Math.min(94, (r.x + p.cible.x * r.w) / ratio * 100)) + "%";
        elCible.style.top = Math.max(6, Math.min(94, (r.y + p.cible.y * r.h) * 100)) + "%";
        elCible.querySelector("small").textContent = p.cible.texte;
        elCible.hidden = false;
      }
    } else {
      const m = p.imgMascotte;
      st.cssText = `height:${PART.mascotteH * 100}%;bottom:${PART.bas * 100}%;aspect-ratio:${m.naturalWidth ? `${m.naturalWidth} / ${m.naturalHeight}` : "305 / 738"}`;
    }
  }
  window.addEventListener("resize", () => {
    if (!elStudio.hidden) placerCadre();
    if (!elPrepa.hidden) placer(elPrepa, elPrepaVideo, elPrepaCadre);
  });
  document.addEventListener("click", e => { if (e.target.closest(".btn-fermer-studio")) arreter(); });
  elStudioVideo.addEventListener("loadedmetadata", placerCadre);

  function rejouer(n, cls) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); }

  function ouvrirPose(p) {
    elStudioVideo.srcObject = flux; elStudioVideo.play().catch(() => {});
    elDemoTitre.textContent = finale ? "Pose finale\u00a0!" : premiere ? (seance ? "Séance photo\u00a0!" : "Pause photo\u00a0!") : "Fais comme moi\u00a0!";
    elDemoImg.src = IMG(p.mascotte);
    const elEmoji = $("#demo-emoji"), em = p.createur || p.id === "check-poing" ? p.emoji : ""; elEmoji.hidden = !em; elEmoji.textContent = em || "";
    const cons = consigneDe(p);
    montrerApercu(p);
    elDemoTitre.textContent = p.createur ? (finale ? "Photo finale : sourire brillant\u00a0!" : premiere ? (seance ? "Bravo\u00a0! Photo de fin" : "Pause photo avec Beufa\u00a0!") : "Voilà la photo qu'on va faire\u00a0!") : elDemoTitre.textContent;
    elDemoConsigne.textContent = cons;
    elStudioHaut.textContent = (p.createur && p.emoji ? p.emoji + " " : "") + cons;
    $("#studio-guide").src = IMG(p.mascotte);
    elStudioCompte.textContent = "";
    // la place du partenaire reste vide : sa photo n'apparaîtra qu'après le brossage (surprise)
    elPartenaire.className = p.createur ? "zone-surprise ombre" : "zone-surprise";
    const masque = `linear-gradient(to right, ${p.bordG ? "transparent 0, #000 7%" : "#000 0"}, ${p.bordD ? "#000 93%, transparent 100%" : "#000 100%"})`;
    elPartenaire.innerHTML = p.createur ? `<img src="${p.createur.src}" alt="" style="-webkit-mask-image:linear-gradient(to bottom,#000 88%,transparent 100%),${masque};mask-image:linear-gradient(to bottom,#000 88%,transparent 100%),${masque}"><b>Beufa</b>` : "<span>✨</span>Place gardée<br>pour une surprise";
    poseStudio = p; placeGardee();
    elBulle.textContent = p.createur ? "C'est moi, Beufa ! Fais la pose avec moi !" : "Laisse cette place libre !"; elBulle.classList.remove("reaction");
    elApercu.hidden = true;
    elCadre.className = `cadre cote-${p.cote}${p.createur ? " avec-createur" : ""}${p.video && p.createur ? " sans-ovale" : ""}`;
    etapePose = "demo"; elStudio.className = "studio etape-demo"; elStudio.hidden = false;
    placerCadre();
    rejouer(elDemoImg, "montre"); rejouer(elDemoTitre, "pop"); rejouer(elDemoConsigne, "pop");
    bip(392, .08, .25); bip(523, .08, .35); bip(659, .12, .45);
    parler(`${finale ? "Pose finale ! " : ""}Pose ta brosse : ${cons}`);
  }

  /* écran d'explication : aperçu de la photo à faire (ton ombre + son contour ou sa place), au lieu de Beufa */
  function montrerApercu(p) {
    const ap = $("#demo-apercu"), avec = !!p.createur;
    ap.hidden = !avec; $(".demo-pose").hidden = avec;
    if (!avec) return;
    const v = elCamera.videoWidth ? elCamera : elStudioVideo, ratio = v.videoWidth ? v.videoWidth / v.videoHeight : 3 / 4;
    ap.style.aspectRatio = String(ratio);
    ap.style.width = `min(86vw, calc(50dvh * ${ratio}))`;
    // ombre qui fait le geste (si la petite vidéo existe), sinon l'ombre fixe
    let html = `<img class="ap-ombre" src="${p.createur.src}" alt="" style="${stylePlace(p, ratio)}">`;
    if (avecContour(p)) html += `<img class="ap-contour" src="${p.imgContour.src}" alt="" style="${pct(placeContour(p, ratio))}">`;
    else html += `<div class="ap-tete" style="${pct(ovaleDe(p, ratio))}"></div>`;
    if (p.cible) {
      const r = placeCreateur(p, ratio, 1);
      html += `<div class="ap-cible" style="left:${(r.x + p.cible.x * r.w) / ratio * 100}%;top:${(r.y + p.cible.y * r.h) * 100}%"></div>`;
    }
    const o = ovaleDe(p, ratio);
    html += `<b class="ap-toi" style="left:${(o.x + o.w / 2) * 100}%">Toi</b>`;
    const r = placeCreateur(p, ratio, 1);
    html += `<b class="ap-qui" style="left:${Math.max(12, Math.min(88, r.tx / ratio * 100))}%">Beufa</b>`;
    ap.innerHTML = html;
  }

  /* vidéo du créateur dans le studio : il entre, fait son geste, se fige ; ensuite seulement l'utilisateur se place */
  let videoT = 0, videoFinA = null;
  function jouerVideo(p) {
    clearInterval(videoT); videoFinA = null;
    const img = elPartenaire.querySelector("img"); if (!img) { videoFinA = tPause; return; }
    elPartenaire.classList.add("apparu"); $("#contour").hidden = true;
    elBulle.textContent = "Regarde-moi bien !"; elBulle.classList.remove("reaction"); rejouer(elBulle, "pop");
    elCadre.classList.add("geste"); elStudioCompte.textContent = "👀 Regarde-moi bien…";
    let k = 0;
    const suite = () => {
      const im = p.images[k];
      if (im && im.complete && im.naturalWidth) img.src = im.src;
      if (++k >= p.images.length) {
        clearInterval(videoT); img.src = p.createur.src;      // figé sur sa pose (la photo fixe = dernière image)
        videoFinA = tPause; bip(784, .1); bip(1047, .12, .1); vibrer([40, 30, 80]);
        elBulle.textContent = "À toi de jouer !"; rejouer(elBulle, "pop");
        apparaitre();                                         // pas d'ovale : il voit la pose et se place comme il veut
      }
    };
    suite(); videoT = setInterval(suite, 1000 / VIDEO_FPS);
  }

  function passerEnPhoto() {
    etapePose = "photo"; elStudio.className = "studio etape-photo"; placerCadre();
    if (poseActuelle.video && poseActuelle.images && poseActuelle.createur) {
      rejouer(elPartenaire, "entre"); return jouerVideo(poseActuelle);
    }
    videoFinA = POSE_PREP;
    rejouer(elPartenaire, "entre"); rejouer(elBulle, "pop");
    // d'abord le temps de se placer (ovale qui clignote), ensuite seulement le 3-2-1
    elCadre.classList.add("placement");
    elStudioCompte.textContent = "Mets ta tête dans l'ovale"; rejouer(elStudioCompte, "pop");
    bip(784, .1);
    parler("Mets ta tête dans l'ovale, et fais la pose !");
  }

  function fermerPose() {
    clearInterval(videoT);
    elStudio.hidden = true; elStudioVideo.srcObject = null; etapePose = ""; poseActuelle = null;
  }

  function prendrePhoto() {
    cliche = true;
    const v = elStudioVideo, vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return;
    // image entière de la caméra (pas de recadrage), en miroir comme à l'écran
    const k = Math.min(1, 1280 / Math.max(vw, vh));
    const c = document.createElement("canvas");
    c.width = Math.round(vw * k); c.height = Math.round(vh * k);
    const x = c.getContext("2d");
    x.translate(c.width, 0); x.scale(-1, 1);
    x.drawImage(v, 0, 0, c.width, c.height);
    // visage (taille) et main la plus proche du créateur (contact), mesurés une fois sur la photo
    const doigts = DET.mains(c, true);   // points des mains : pour qu'elles restent bien nettes sur la photo détourée
    const mains = poseActuelle.main ? doigts.map(l => {
      const x = l.reduce((a, p) => a + p.x, 0) / l.length, y = l.reduce((a, p) => a + p.y, 0) / l.length;
      return { x, y, taille: Math.hypot((l[0].x - l[9].x) * c.width, (l[0].y - l[9].y) * c.height) / c.height };
    }).filter(m => m.y < .95) : [];
    const main = mains.sort((a, b) => poseActuelle.cote === "droite" ? b.x - a.x : a.x - b.x)[0] || null;
    // détourage de l'utilisateur pour le mettre dans le décor (en arrière-plan, prêt avant la révélation)
    const masqueP = decorActuel() ? INC.masquePhoto(c) : null;
    photos.push({ pose: poseActuelle, img: c, bulle: hasard(ton().bulles), visage: DET.visage(c), main, masqueP, doigts });
    // aperçu façon polaroïd + réaction de Beufa
    elApercu.src = c.toDataURL("image/jpeg", .6); elApercu.hidden = false;
    elBulle.textContent = hasard(ton().reactions);
    parler("Clic ! " + (Math.random() < .5 ? avecPrenom(elBulle.textContent.replace(/ ?[!.]$/, ""), " !") : elBulle.textContent));
    elBulle.classList.add("reaction"); rejouer(elBulle, "pop");
    elPartenaire.classList.remove("battement");
    rejouer(elFlash, "go");
    bip(1200, .05); bip(900, .08, .05); vibrer(60);
  }

  /* ---------- montage avec le créateur (ou la mascotte) ---------- */
  let W = 1080, H = 1440;
  const BANDE = 110;

  function bulleCanvas(x, texte, cx, cy, versCote) {
    x.save();
    x.font = "900 50px ui-rounded, Nunito, system-ui, sans-serif";
    const tw = x.measureText(texte).width, bw = tw + 64, bh = 96;
    const bx = Math.max(16, Math.min(W - bw - 16, cx - bw / 2)), by = cy - bh / 2;
    x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = 18; x.shadowOffsetY = 6;
    x.fillStyle = "#fff";
    x.beginPath(); x.roundRect(bx, by, bw, bh, 48); x.fill();
    // petite queue vers la mascotte
    const qx = Math.max(bx + 50, Math.min(bx + bw - 50, cx + versCote * 60));
    x.beginPath(); x.moveTo(qx - 22, by + bh - 4); x.lineTo(qx + 22, by + bh - 4); x.lineTo(qx + versCote * 30, by + bh + 34); x.fill();
    x.shadowColor = "transparent";
    x.fillStyle = "#ff5c8a"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(texte, bx + bw / 2, by + bh / 2 + 2);
    x.restore();
  }

  function etoile(x, cx, cy, r, coul) {
    x.save(); x.fillStyle = coul; x.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, rr = i % 2 ? r * .38 : r;
      x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    x.closePath(); x.fill(); x.restore();
  }

  // tampon « BROSSÉ ! » avec la date, façon coup de tampon encreur
  function infosTampon() {
    const d = new Date();
    return {
      date: d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }).replace(".", "").toUpperCase(),
      moment: window.BeufaJeu.moment(d) === "matin" ? "★ MATIN ★" : "★ SOIR ★"
    };
  }
  function tamponCanvas(x, cx, cy, r) {
    const t = infosTampon(), k = Math.ceil(r * 2 + 24);
    const o = document.createElement("canvas"); o.width = o.height = k;
    const g = o.getContext("2d"), m = k / 2;
    g.strokeStyle = g.fillStyle = "#17a34a";
    g.lineWidth = r * .07; g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke();
    g.lineWidth = r * .025; g.beginPath(); g.arc(m, m, r * .82, 0, 7); g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `900 ${r * .34}px Fredoka, ui-rounded, system-ui, sans-serif`; g.fillText("BROSSÉ !", m, m - r * .3);
    g.fillRect(m - r * .62, m - r * .07, r * 1.24, r * .03);
    g.font = `800 ${r * .2}px Fredoka, ui-rounded, system-ui, sans-serif`; g.fillText(t.date, m, m + r * .14);
    g.font = `800 ${r * .15}px Fredoka, ui-rounded, system-ui, sans-serif`; g.fillText(t.moment, m, m + r * .44);
    // encre irrégulière
    g.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 260; i++) { g.globalAlpha = Math.random() * .6; g.beginPath(); g.arc(Math.random() * k, Math.random() * k, Math.random() * r * .035 + 1, 0, 7); g.fill(); }
    x.save(); x.translate(cx, cy); x.rotate(-.2); x.globalAlpha = .9; x.drawImage(o, -m, -m); x.restore();
  }

  /* ---------- rendu réaliste du créateur : un calque à la taille de la photo ----------
     Placé à la taille du visage de l'utilisateur (ou de sa main pour un contact), couleurs accordées à sa
     photo (moyenne et contraste de chaque couleur, autour de lui), léger flou et grain comme une caméra avant.
     Le même calque sert à la révélation et au montage. */
  const MELANGE_COULEUR = .6;   // 0 = couleurs d'origine, 1 = exactement celles de la photo de l'utilisateur
  function statsCouleur(d, garde) {
    const m = [0, 0, 0], q = [0, 0, 0]; let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (!garde(i)) continue;
      for (let k = 0; k < 3; k++) { m[k] += d[i + k]; q[k] += d[i + k] * d[i + k]; }
      n++;
    }
    if (!n) return null;
    return { m: m.map(v => v / n), s: q.map((v, k) => Math.sqrt(Math.max(1, v / n - (m[k] / n) ** 2))) };
  }
  /* ---------- la photo de base : vous deux dans le même décor, + étincelles sur les dents ----------
     Avec un décor : décor (cadré comme le fond d'écran), utilisateur détouré par-dessus, teinte du décor
     légèrement appliquée à l'utilisateur ET au créateur (même lumière). Sans décor : sa vraie photo. */
  const imagesDecor = {};
  function imageDecor(d) {
    if (!imagesDecor[d.id]) imagesDecor[d.id] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = d.src; });
    return imagesDecor[d.id];
  }
  function teinteDe(img) {
    const c = document.createElement("canvas"); c.width = c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data, m = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) m[k] += d[i + k];
    return m.map(v => Math.round(v / 256));
  }
  // une teinte posée seulement sur les pixels visibles (pas sur le transparent)
  function teinter(g, W, H, t, force) {
    if (!t) return;
    g.save(); g.globalCompositeOperation = "source-atop"; g.fillStyle = `rgba(${t[0]},${t[1]},${t[2]},${force})`;
    g.fillRect(0, 0, W, H); g.restore();
  }
  /* Sur la photo en duo dans le décor : l'utilisateur (détouré) est décalé vers la gauche, et réduit s'il prend trop
     de place, pour laisser la droite à Beufa. Ses mesures (visage, bouche, main) suivent le même déplacement. */
  const UTIL_CENTRE = .33, UTIL_LARGEUR = .6;
  function decalerUtilisateur(ph, u, m, W, H) {
    let x0 = m.w, x1 = -1;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.alpha[y * m.w + x] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    if (x1 < x0) return u;
    const larg = (x1 - x0 + 1) / m.w, centre = (x0 + x1 + 1) / 2 / m.w;
    const k = Math.min(1, UTIL_LARGEUR / larg);
    const tx = (UTIL_CENTRE - centre * k) * W, ty = H * (1 - k);   // réduit vers le bas (les pieds restent en bas)
    const v = document.createElement("canvas"); v.width = W; v.height = H;
    const gv = v.getContext("2d"); gv.drawImage(u, tx, ty, W * k, H * k);
    // le bord de sa caméra (son épaule coupée) arrive dans l'image : on l'adoucit
    const l = W * k * .07; gv.globalCompositeOperation = "destination-out";
    for (const [bord, a, b] of [[x0 <= 1, tx, tx + l], [x1 >= m.w - 2, tx + W * k, tx + W * k - l]]) {
      if (!bord) continue;
      const gr = gv.createLinearGradient(a, 0, b, 0); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      gv.fillStyle = gr; gv.fillRect(Math.min(a, b), 0, l, H);
    }
    gv.globalCompositeOperation = "source-over";
    const fx = x => x * k + tx / W, fy = y => y * k + ty / H;
    if (ph.visage) {
      const vi = ph.visage;
      ph.visage = Object.assign({}, vi, { cx: fx(vi.cx), haut: fy(vi.haut), h: vi.h * k,
        bouche: vi.bouche && Object.assign({}, vi.bouche, { x: fx(vi.bouche.x), y: fy(vi.bouche.y), l: vi.bouche.l * k }) });
    }
    if (ph.main) ph.main = { x: fx(ph.main.x), y: fy(ph.main.y), taille: ph.main.taille * k };
    return v;
  }

  /* le détourage rate parfois les doigts (ils deviennent transparents) : on les remet bien opaques dans le masque,
     en dessinant chaque doigt et la paume à partir des points de la main */
  const OS_MAIN = [[0, 1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  function boucherMains(g, mains, w, h) {
    if (!mains || !mains.length) return;
    g.save(); g.globalCompositeOperation = "source-over"; g.fillStyle = g.strokeStyle = "#fff"; g.lineCap = g.lineJoin = "round";
    for (const l of mains) {
      const P = i => [l[i].x * w, l[i].y * h], taille = Math.hypot(P(0)[0] - P(9)[0], P(0)[1] - P(9)[1]);
      if (!(taille > 2)) continue;
      g.beginPath(); [0, 1, 5, 9, 13, 17].forEach((i, k) => { const [x, y] = P(i); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.lineWidth = taille * .3; g.fill(); g.stroke();
      g.lineWidth = taille * .24;
      for (const os of OS_MAIN) { g.beginPath(); os.forEach((i, k) => { const [x, y] = P(i); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
      g.lineWidth = taille * .3; g.beginPath(); g.moveTo(...P(0)); g.lineTo(...P(1)); g.lineTo(...P(5)); g.stroke();
    }
    g.restore();
  }
  async function preparerPhotos() {
    const d = decorActuel(), fond = d ? await imageDecor(d) : null, teinte = fond ? teinteDe(fond) : null;
    for (const ph of photos) {
      const W = 1080, H = Math.round(W * ph.img.height / ph.img.width);
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d");
      const m = fond && ph.masqueP ? await ph.masqueP : null;
      if (m) {
        // décor cadré comme un fond d'écran (couvre toute la photo)
        const k = Math.max(W / fond.width, H / fond.height), fw = fond.width * k, fh = fond.height * k;
        g.drawImage(fond, (W - fw) / 2, (H - fh) / 2, fw, fh);
        // l'utilisateur détouré
        let u = document.createElement("canvas"); u.width = W; u.height = H;
        const gu = u.getContext("2d"); gu.drawImage(ph.img, 0, 0, W, H);
        const mc = document.createElement("canvas"); mc.width = m.w; mc.height = m.h;
        const gm = mc.getContext("2d"), id = gm.createImageData(m.w, m.h);
        for (let i = 0; i < m.w * m.h; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255; id.data[i * 4 + 3] = m.alpha[i]; }
        gm.putImageData(id, 0, 0);
        boucherMains(gm, ph.doigts, m.w, m.h);
        gu.globalCompositeOperation = "destination-in"; gu.imageSmoothingQuality = "high"; gu.drawImage(mc, 0, 0, W, H);
        teinter(gu, W, H, teinte, .1);
        if (ph.pose.createur) u = decalerUtilisateur(ph, u, m, W, H);   // de la place pour Beufa à droite
        g.drawImage(u, 0, 0);
        ph.teinte = teinte;
        ph.perso = u;          // l'utilisateur seul : redessiné DEVANT le créateur (il est un pas derrière lui)
        // calque du dessus = l'utilisateur + les étincelles des dents (les siennes et celles du créateur)
        const ds = document.createElement("canvas"); ds.width = W; ds.height = H;
        ds.getContext("2d").drawImage(u, 0, 0); ph.dessus = ds;
      } else g.drawImage(ph.img, 0, 0, W, H);
      ph.base = c;
      if (ph.pose.createur) ph.calque = calqueCreateur(ph);
    }
  }

  function calqueCreateur(ph) {
    const { pose, img, visage, main } = ph, part = pose.createur;
    const W = 1080, H = Math.round(W * img.height / img.width);
    const r = placeCreateur(pose, W, H, visage, main);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    if ("filter" in g) g.filter = "blur(0.7px)";           // un peu moins net, comme une caméra avant
    g.drawImage(part, r.x, r.y, r.w, r.h);
    if ("filter" in g) g.filter = "none";
    {                                                      // côté coupé par le bord de sa vidéo : fondu (pas les mains tendues)
      const l = r.w * .07;
      g.save(); g.globalCompositeOperation = "destination-out";
      for (const [x0, x1] of [pose.bordG && [r.x, r.x + l], pose.bordD && [r.x + r.w, r.x + r.w - l]].filter(Boolean)) {
        const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gr; g.fillRect(Math.min(x0, x1), r.y, l, r.h);
      }
      g.restore();
    }
    {                                                      // bas de son corps (détourage irrégulier) : toujours fondu
      const b = r.h * (r.flotte ? .22 : .1), gr = g.createLinearGradient(0, r.y + r.h - b, 0, r.y + r.h);
      gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,1)");
      g.save(); g.globalCompositeOperation = "destination-out"; g.fillStyle = gr; g.fillRect(r.x, r.y + r.h - b, r.w, b + 2); g.restore();
    }
    try {
      // couleurs de l'utilisateur autour de lui (visage et buste), sinon toute la photo
      const p = document.createElement("canvas"), pw = 160, phh = Math.round(pw * H / W);
      p.width = pw; p.height = phh;
      const gp = p.getContext("2d", { willReadFrequently: true }); gp.drawImage(img, 0, 0, pw, phh);
      const du = gp.getImageData(0, 0, pw, phh).data;
      const zone = visage ? i => {
        const k = i / 4, x = (k % pw) / pw, y = Math.floor(k / pw) / phh;
        return Math.abs(x - visage.cx) < visage.h * .9 && y > visage.haut && y < visage.haut + visage.h * 2.6;
      } : () => true;
      const su = statsCouleur(du, zone) || statsCouleur(du, () => true);
      const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
      const x1 = Math.min(W, Math.ceil(r.x + r.w)), y1 = Math.min(H, Math.ceil(r.y + r.h));
      if (su && x1 > x0 && y1 > y0) {
        const id = g.getImageData(x0, y0, x1 - x0, y1 - y0), d = id.data;
        const sc = statsCouleur(d, i => d[i + 3] > 200);
        if (sc) {
          const a = MELANGE_COULEUR, mm = [0, 1, 2].map(k => sc.m[k] + (su.m[k] - sc.m[k]) * a);
          const ss = [0, 1, 2].map(k => sc.s[k] + (su.s[k] - sc.s[k]) * a);
          for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue;
            const bruit = (Math.random() - .5) * 7;        // grain léger
            for (let k = 0; k < 3; k++) d[i + k] = (d[i + k] - sc.m[k]) / sc.s[k] * ss[k] + mm[k] + bruit;
          }
          g.putImageData(id, x0, y0);
        }
      }
    } catch (e) {}
    teinter(g, W, H, ph.teinte, .1);                   // même lumière que le décor
    return { canvas: c, r };
  }

  function composer({ pose, img, bulle, tampon, visage, calque, base, dessus }) {
    W = 1080; H = Math.round(W * img.height / img.width);
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d");
    x.drawImage(base || img, 0, 0, W, H);
    const estCreateur = !!pose.createur, part = pose.createur || pose.imgMascotte;
    if (estCreateur) {
      // le créateur (calque réaliste) + une ombre douce
      const cq = calque || calqueCreateur({ pose, img, visage }), r = cq.r;
      x.save();
      x.shadowColor = "rgba(0,0,0,.3)"; x.shadowBlur = 22; x.shadowOffsetY = 6;
      x.drawImage(cq.canvas, 0, 0, W, H);
      x.restore();
      if (dessus) x.drawImage(dessus, 0, 0, W, H);           // l'utilisateur devant : ses bras ne sont pas coupés
      if (bulle) bulleCanvas(x, bulle, pose.cote === "droite" ? W * .66 : W * .34, Math.max(70, r.ty - 70), pose.cote === "droite" ? 1 : -1);
    } else if (part.naturalWidth) {
      const h = H * PART.mascotteH;
      const w = h * part.naturalWidth / part.naturalHeight;
      const m = W * PART.marge;
      const px = pose.cote === "droite" ? W - w - m : m;
      const py = H - h - H * PART.bas;  // même place que dans le studio
      x.save();
      x.shadowColor = "rgba(0,0,0,.35)"; x.shadowBlur = 30; x.shadowOffsetY = 10;
      x.drawImage(part, px, py, w, h);
      x.restore();
      // étincelles autour de Beufa + bulle
      const cx = px + w / 2;
      [[-.55, .1, 26, "#ffd166"], [.5, .02, 20, "#fff"], [-.35, .35, 16, "#8fe3ea"], [.55, .4, 24, "#ff7aa2"]]
        .forEach(([dx, dy, r, c]) => etoile(x, cx + dx * w, py + dy * h, r, c));
      if (bulle) bulleCanvas(x, bulle, pose.cote === "droite" ? W * .66 : W * .34, Math.max(70, py - 70), pose.cote === "droite" ? 1 : -1);
    }
    if (tampon) {   // côté utilisateur, en bas
      const r = Math.max(W, H) * .12;
      tamponCanvas(x, pose.cote === "droite" ? r + W * .06 : W - r - W * .06, H - BANDE - r - H * .03, r);
    }
    // bandeau souvenir
    x.fillStyle = "rgba(255,255,255,.88)"; x.fillRect(0, H - BANDE, W, BANDE);
    x.fillStyle = "#0b8f9a"; x.textBaseline = "middle";
    x.font = "800 46px ui-rounded, Nunito, system-ui, sans-serif";
    x.fillText(prenom ? `${prenom} & Beufa ✨` : "Brossé avec Beufa ✨", 36, H - BANDE / 2);
    x.font = "700 34px ui-rounded, Nunito, system-ui, sans-serif"; x.textAlign = "right";
    x.fillText(new Date().toLocaleDateString("fr-FR"), W - 36, H - BANDE / 2);
    return new Promise(r => c.toBlob(b => r(b), "image/jpeg", .9));
  }

  /* ---------- galerie de fin ---------- */
  const elMontages = $("#montages"), elGalerie = $("#galerie"), elVision = $("#visionneuse"), elVisionImg = $("#vision-img");
  let souvenirs = [], souvenirVu = null;

  function viderGalerie() {
    souvenirs.forEach(s => URL.revokeObjectURL(s.url));
    souvenirs = []; elGalerie.innerHTML = ""; elMontages.hidden = true;
    if (typeof elRev !== "undefined") { elRev.hidden = true; clearTimeout(revT); revFin = null; }
    ecrans.fin.classList.remove("avec-photos"); elVision.hidden = true;
  }

  function ajouterVignette(s, alt, classe = "") {
    const b = document.createElement("button"); b.type = "button"; b.className = "vignette " + classe;
    const im = new Image(); im.src = s.url; im.alt = alt;
    b.appendChild(im); b.addEventListener("click", () => ouvrirVision(s));
    elGalerie.appendChild(b);
  }

  // toutes les photos réunies en une planche de bande dessinée
  async function planche(blobs) {
    const imgs = [];
    for (const b of blobs) { try { imgs.push(await createImageBitmap(b)); } catch (e) {} }
    if (!imgs.length) return null;
    const PW = 1080, M = 36, G = 26, HAUT = 190, BAS = 110;
    const cols = imgs.length === 1 ? 1 : 2;
    const cw = (PW - 2 * M - (cols - 1) * G) / cols, ch = cw * imgs[0].height / imgs[0].width;
    const lignes = Math.ceil(imgs.length / cols);
    const PH = Math.round(HAUT + lignes * ch + (lignes - 1) * G + BAS);
    const c = document.createElement("canvas"); c.width = PW; c.height = PH;
    const x = c.getContext("2d");
    // fond jaune à petits points façon BD
    x.fillStyle = "#ffd166"; x.fillRect(0, 0, PW, PH);
    x.fillStyle = "rgba(255,122,162,.28)";
    for (let yy = 0; yy < PH; yy += 22) for (let xx = (yy / 22) % 2 ? 11 : 0; xx < PW; xx += 22) { x.beginPath(); x.arc(xx, yy, 4, 0, 7); x.fill(); }
    // titre
    x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round";
    const titre = prenom ? `LES AVENTURES DE ${prenom.toUpperCase()} & BEUFA` : "LES AVENTURES DE BEUFA";
    let taille = 66; x.font = `900 ${taille}px ui-rounded, Nunito, system-ui, sans-serif`;
    while (x.measureText(titre).width > PW - 2 * M && taille > 30) { taille -= 2; x.font = `900 ${taille}px ui-rounded, Nunito, system-ui, sans-serif`; }
    x.lineWidth = 14; x.strokeStyle = "#12343b"; x.strokeText(titre, PW / 2, HAUT / 2);
    x.fillStyle = "#fff"; x.fillText(titre, PW / 2, HAUT / 2);
    // cases
    imgs.forEach((im, i) => {
      const l = Math.floor(i / cols), k = i % cols;
      const seule = cols === 2 && i === imgs.length - 1 && imgs.length % 2 === 1;
      const cx = seule ? (PW - cw) / 2 : M + k * (cw + G), cy = HAUT + l * (ch + G);
      x.save();
      x.translate(cx + cw / 2, cy + ch / 2); x.rotate((i % 2 ? 1 : -1) * .012 * (1 + l));
      x.fillStyle = "#12343b"; x.fillRect(-cw / 2 - 8, -ch / 2 - 8, cw + 16, ch + 16);
      x.drawImage(im, -cw / 2, -ch / 2, cw, ch);
      // numéro de case
      x.fillStyle = "#ff5c8a"; x.beginPath(); x.arc(-cw / 2 + 34, -ch / 2 + 34, 26, 0, 7); x.fill();
      x.lineWidth = 5; x.strokeStyle = "#fff"; x.stroke();
      x.fillStyle = "#fff"; x.font = "900 32px ui-rounded, Nunito, system-ui, sans-serif"; x.fillText(String(i + 1), -cw / 2 + 34, -ch / 2 + 36);
      x.restore();
    });
    // bas de page
    x.fillStyle = "#12343b"; x.font = "800 38px ui-rounded, Nunito, system-ui, sans-serif";
    x.fillText(`Dents brillantes ✨  ·  ${new Date().toLocaleDateString("fr-FR")}`, PW / 2, PH - BAS / 2);
    return new Promise(r => c.toBlob(b => r(b), "image/jpeg", .9));
  }

  async function afficherMontages() {
    if (!photos.length) return;
    elMontages.hidden = false; ecrans.fin.classList.add("avec-photos");
    const blobs = [];
    for (const ph of photos) { const b = await composer(ph); if (b) blobs.push(b); }
    photos = [];   // les canvas bruts ne servent plus
    const t = Date.now();
    const bd = await planche(blobs);
    if (bd) {
      const s = { blob: bd, url: URL.createObjectURL(bd), nom: `beufa-dents-bd-${t}.jpg` };
      souvenirs.push(s); ajouterVignette(s, "Ta planche BD avec Beufa", "bd");
    }
    blobs.forEach((blob, i) => {
      const s = { blob, url: URL.createObjectURL(blob), nom: `beufa-dents-${t}-${i + 1}.jpg` };
      souvenirs.push(s); ajouterVignette(s, `Photo souvenir ${i + 1} avec Beufa`);
    });
  }

  function ouvrirVision(s) {
    souvenirVu = s; elVisionImg.src = s.url;
    const a = $("#btn-enregistrer"); a.href = s.url; a.download = s.nom;
    const f = new File([s.blob], s.nom, { type: "image/jpeg" });
    $("#btn-partager").hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
    elVision.hidden = false;
  }
  $("#btn-partager").addEventListener("click", async () => {
    if (!souvenirVu) return;
    const f = new File([souvenirVu.blob], souvenirVu.nom, { type: "image/jpeg" });
    try { await navigator.share({ files: [f], title: "Brossé avec Beufa" }); } catch (e) { /* annulé */ }
  });
  $("#btn-fermer").addEventListener("click", () => { elVision.hidden = true; });

  function melanger(t) {
    for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
    return t;
  }

  function terminer() {
    if (phase === "brosse" || phase === "pause") { ecoule = duree; majBouche(3, 1, 2); }   // derniers microbes
    cancelAnimationFrame(raf); lacherEcran(); fermerPose(); elPause.hidden = true;
    pleinEcran(false); arreterFond();   // place à la fanfare
    stopperCamera(); phase = "fin";
    vibrer([200, 100, 200, 100, 400]);
    $("#fin-titre").textContent = avecPrenom("Bravo", "\u00a0!");
    const res = carteSession ? JEU.enregistrer({ carte: carteSession, microbes }) : null;
    const avecPh = photos.length > 0;
    if (avecPh) photos[photos.length - 1].tampon = true;   // le tampon du jour, sur la dernière photo
    // « Recommencer » n'apparaît qu'une fois les photos vues (sinon on l'appuie par réflexe pendant le développement)
    const elRecom = $("#btn-recommencer"); elRecom.hidden = true; clearTimeout(terminer.recomT);
    const recompense = () => {
      montrerCarteGagnee(res); feter(avecPh, res); confettis();
      terminer.recomT = setTimeout(() => { elRecom.hidden = false; rejouer(elRecom, "apparait"); }, 1500);
    };
    montrerCarteGagnee(null); $("#fin-zones").innerHTML = "";
    montrer("fin");
    if (!avecPh) return recompense();
    // développement des photos (décor, détourage, rendu) puis révélation
    $("#fin-titre").textContent = "📷 Développement…";
    preparerPhotos().catch(() => {}).then(() => {
      $("#fin-titre").textContent = avecPrenom("Bravo", "\u00a0!");
      const revs = photos.map(ph => ({ url: (ph.base || ph.img).toDataURL("image/jpeg", .85), ratio: ph.img.width / ph.img.height, pose: ph.pose, tampon: !!ph.tampon,
        calque: ph.calque ? ph.calque.canvas.toDataURL("image/webp", .9) : null,
        perso: ph.dessus && ph.calque ? ph.dessus.toDataURL("image/webp", .9) : null }));
      afficherMontages();
      lancerRevelation(revs, recompense);
    });
  }

  // petite fanfare, Beufa qui danse, les 4 zones validées une à une
  let danseT = 0;
  /* ---------- révélation : la photo du créateur complète celle de l'utilisateur ---------- */
  const elRev = $("#revelation"), elRevUser = $("#rev-user"), elRevPart = $("#rev-part"), elRevScene = $("#rev-scene");
  let revs = [], revI = 0, revT = 0, revFin = null;
  function lancerRevelation(liste, fin) {
    revs = liste; revI = 0; revFin = fin; elRev.hidden = false;
    const pts = $("#rev-points"); pts.innerHTML = "";
    liste.forEach(() => pts.appendChild(document.createElement("i")));
    montrerRev();
  }
  function montrerRev() {
    clearTimeout(revT);
    const r = revs[revI], createur = !!r.pose.createur, part = r.pose.createur || r.pose.imgMascotte;
    $("#rev-titre").textContent = revI === 0 ? "Surprise\u00a0!" : "Et là\u00a0?";
    $("#rev-sous").textContent = revI === 0 ? "Je suis venu compléter ta photo…" : "Photo " + (revI + 1) + " sur " + revs.length;
    document.querySelectorAll("#rev-points i").forEach((p, i) => p.classList.toggle("on", i <= revI));
    elRevScene.style.aspectRatio = String(r.ratio);
    elRevScene.style.width = `min(92vw, 470px, calc(58dvh * ${r.ratio}))`;
    elRevUser.src = r.url;
    const elPerso = $("#rev-perso"); elPerso.hidden = !r.perso; if (r.perso) elPerso.src = r.perso;
    elRevPart.src = r.calque || part.src;
    elRevPart.style.cssText = r.calque ? "left:0;top:0;width:100%;height:100%;right:auto;bottom:auto" : `height:${PART.mascotteH * 100}%;bottom:${PART.bas * 100}%`;
    elRevPart.className = `rev-part cote-${r.pose.cote}${r.calque ? " createur" : ""}`;
    elRevScene.className = "rev-scene"; rejouer(elRevScene, "apparait");
    const elT = $("#rev-tampon"); elT.hidden = true; elT.className = `rev-tampon cote-${r.pose.cote}`;
    if (r.tampon) { const t = infosTampon(); $("#rev-tampon-date").textContent = t.date; $("#rev-tampon-moment").textContent = t.moment; }
    $("#rev-suite").textContent = revI < revs.length - 1 ? "Photo suivante" : "Voir ma récompense";
    // roulement de tambour… puis le partenaire arrive
    for (let k = 0; k < 8; k++) bip(180 + k * 12, .05, k * .11);
    revT = setTimeout(() => {
      elRevPart.classList.add("arrive");
      bip(784, .12); bip(1047, .12, .12); bip(1319, .2, .24); vibrer([60, 40, 120]);
      if (revI === 0) parler(createur ? "Surprise ! On s'est brossé les dents ensemble !" : "Surprise ! C'est moi, Beufa dents !");
      if (r.tampon) revT = setTimeout(() => {
        const elT = $("#rev-tampon"); elT.hidden = false; rejouer(elT, "pan");
        bip(90, .18); bip(140, .1, .02); vibrer(90);
      }, 1300);
    }, 1100);
  }
  $("#rev-suite").addEventListener("click", () => {
    if (++revI < revs.length) return montrerRev();
    clearTimeout(revT); elRev.hidden = true; taire();
    if (revFin) { const f = revFin; revFin = null; f(); }
  });

  function montrerCarteGagnee(res) {
    const boite = $("#fin-carte-boite"), bloc = $("#fin-carte");
    boite.innerHTML = ""; bloc.hidden = !res;
    $("#fin-mascotte").hidden = !!res;
    const st = $("#fin-stats"); st.innerHTML = "";
    if (!res) return;
    $("#fin-carte-titre").textContent = res.nouvelle ? `Carte du ${carteSession.date}\u00a0!` : `Encore elle\u00a0! (×${res.exemplaires})`;
    const c = JEU.carteEl(carteSession); c.classList.add("retourne"); boite.appendChild(c);
    [`🦠 ${microbes} ${ton().microbes}`, `🔥 ${res.serie} jour${res.serie > 1 ? "s" : ""} d'affilée`]
      .concat(res.deuxFois ? ["☀️🌙 Matin et soir !"] : [])
      .concat(DET.etat.tempsVisible > 10 && DET.etat.tempsBrosse / DET.etat.tempsVisible >= .1 ? [`🪥 Brossage vu : ${Math.round(100 * Math.min(1, DET.etat.tempsBrosse / DET.etat.tempsVisible))} %`] : [])
      .forEach((t, i) => { const b = document.createElement("span"); b.textContent = t; b.style.animationDelay = (.6 + i * .25) + "s"; st.appendChild(b); });
  }

  function feter(avecPhotos, res) {
    const air = [[523, 0], [659, .14], [784, .28], [1047, .42], [784, .62], [1047, .76], [1319, .9]];
    air.forEach(([f, t]) => bip(f, .18, t));
    const elZ = $("#fin-zones"); elZ.innerHTML = "";
    ZONES.forEach((z, i) => {
      const d = document.createElement("span"); d.textContent = "✓ " + z; d.style.animationDelay = (1.1 + i * .35) + "s";
      elZ.appendChild(d); bip(880 + i * 110, .1, 1.1 + i * .35);
    });
    const carte = res ? ton().fin(microbes, carteSession.nom, res.nouvelle) : "";
    const serie = res && res.serie > 1 ? ton().serie(res.serie) : "";
    setTimeout(() => parler(avecPrenom("Bravo", " !") + carte + serie + (avecPhotos ? " Et regarde notre bande dessinée !" : "")), 900);
    const el = $("#fin-mascotte"), danse = ["pouce", "main-levee", "coeur", "mains-hanches"];
    let k = 0; clearInterval(danseT);
    danseT = setInterval(() => {
      if (phase !== "fin") return clearInterval(danseT);
      el.src = IMG(danse[k++ % danse.length]);
    }, 650);
  }

  function confettis(c = $("#confettis")) {
    c.innerHTML = "";
    const couleurs = ["#14b8c4", "#ff7aa2", "#ffd166", "#8fe3ea", "#ffffff"];
    for (let i = 0; i < 40; i++) {
      const s = document.createElement("i");
      s.style.left = Math.random() * 100 + "%";
      s.style.background = couleurs[i % couleurs.length];
      s.style.animationDuration = 2.2 + Math.random() * 2.2 + "s";
      s.style.animationDelay = Math.random() * 1.2 + "s";
      c.appendChild(s);
    }
  }

  /* ---------- suivi (accueil) et album ---------- */
  function majSuivi() {
    const j = JEU.lire(), s = JEU.serie(j), auj = j.jours[JEU.cleJour(new Date())] || {};
    $("#serie").textContent = `🔥 ${s} jour${s > 1 ? "s" : ""}`;
    $("#serie").classList.toggle("eteinte", s === 0);
    $("#m-matin").classList.toggle("fait", !!auj.matin);
    $("#m-soir").classList.toggle("fait", !!auj.soir);
    const d = new Date(), mois = JEU.cartesDuMois(d.getFullYear(), d.getMonth());
    $("#album-compte").textContent = `${mois.filter(c => j.cartes[c.id]).length}/${mois.length}`;
  }
  function ouvrirAlbum() {
    const j = JEU.lire();
    $("#album-stats").innerHTML = "";
    [`🪥 ${j.brossages} brossage${j.brossages > 1 ? "s" : ""}`, `🦠 ${j.microbes} microbes`, `🔥 record ${j.record} j`]
      .forEach(t => { const b = document.createElement("span"); b.textContent = t; $("#album-stats").appendChild(b); });
    const cal = $("#calendrier"); cal.innerHTML = "";
    const jours = ["D", "L", "M", "M", "J", "V", "S"];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const e = j.jours[JEU.cleJour(d)] || {};
      const c = document.createElement("div"); c.className = "jour" + (i === 0 ? " auj" : "");
      c.innerHTML = `<small>${jours[d.getDay()]}</small><i class="${e.matin ? "ok" : ""}">☀️</i><i class="${e.soir ? "ok" : ""}">🌙</i>`;
      c.title = d.toLocaleDateString("fr-FR");
      cal.appendChild(c);
    }
    // un calendrier de cartes par mois : le mois en cours, puis les mois passés où on a gagné des cartes
    const g = $("#album-grille"); g.innerHTML = "";
    const auj = new Date(), cleAuj = JEU.cleJour(auj), vus = new Set(Object.keys(j.cartes).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).map(k => k.slice(0, 7)));
    vus.add(cleAuj.slice(0, 7));
    [...vus].sort().reverse().forEach(am => {
      const a = +am.slice(0, 4), m = +am.slice(5) - 1, cartes = JEU.cartesDuMois(a, m), t = JEU.themeDuMois(m);
      const n = cartes.filter(c => j.cartes[c.id]).length;
      const h = document.createElement("h2"); h.className = "album-mois";
      h.innerHTML = `<span>${t.nom[0].toUpperCase() + t.nom.slice(1)} ${a} · ${t.theme}</span><b>${n}/${cartes.length}</b>`;
      const grille = document.createElement("div"); grille.className = "album-grille";
      cartes.forEach(c => {
        const nb = j.cartes[c.id] || 0, k = JEU.carteEl(c, { cachee: !nb, compte: nb });
        if (!nb) k.querySelector(".carte-nom").textContent = c.id > cleAuj ? "À venir" : c.id === cleAuj ? "Aujourd'hui" : "Raté";
        if (c.id === cleAuj) k.classList.add("auj");
        grille.appendChild(k);
      });
      g.append(h, grille);
    });
    montrer("album"); ecrans.album.scrollTop = 0;
  }
  $("#btn-album").addEventListener("click", ouvrirAlbum);
  $("#btn-album-retour").addEventListener("click", () => { majSuivi(); montrer("accueil"); });
  majProfils();

  /* ---------- intro : le générique « Votre plus beau sourire », joué une seule fois ---------- */
  const musique = { tampon: null, source: null, gain: null, lancee: false };
  let chargementMusique = null;
  function chargerMusique() {
    if (!chargementMusique) chargementMusique = fetch("assets/intro.mp3")
      .then(r => r.arrayBuffer())
      .then(ab => {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        return new Promise((ok, ko) => audio.decodeAudioData(ab, ok, ko));
      })
      .then(t => (musique.tampon = t))
      .catch(() => null);
    return chargementMusique;
  }
  function brancher() {
    const src = audio.createBufferSource(); src.buffer = musique.tampon; src.connect(musique.gain);
    src.start();
    src.onended = () => { if (musique.source === src) musique.source = null; };   // fin de la chanson : silence
    musique.source = src;
  }
  function jouerMusique() {
    if (!sonActif || phase !== "intro" || !musique.tampon || musique.source) return;
    if (audio.state !== "running") return;
    musique.gain = audio.createGain(); musique.gain.gain.value = .85; musique.gain.connect(audio.destination);
    brancher(); musique.lancee = true; $("#intro-son").hidden = true;
  }
  function arreterMusique(fondu = .6) {
    const src = musique.source, g = musique.gain;
    if (!src) return;
    musique.source = null; src.onended = null;
    try { g.gain.setTargetAtTime(0, audio.currentTime, fondu / 3); src.stop(audio.currentTime + fondu); } catch (e) {}
  }
  function majMusique() {
    if (PHASES_FOND.includes(phase)) return sonActif ? jouerFond() : arreterFond(.3);
    if (phase !== "intro") return;
    if (sonActif) { if (audio && audio.state !== "running") audio.resume().then(jouerMusique).catch(() => {}); else jouerMusique(); }
    else { arreterMusique(.3); $("#intro-son").hidden = true; }
  }
  // la chanson se charge pendant l'écran « Appuie sur l'écran », puis la musique de fond
  chargerMusique().then(() => chargerFond());
  // l'appui autorise le son (règle des téléphones) : on passe à l'intro et la musique démarre
  /* ---------- générique animé, calé sur la chanson (≈ 129 BPM, 2 temps = 0,93 s) ----------
     0 s : les décors défilent derrière ; 0,2 s : le panneau tombe (flash, confettis) ; 1,9 s : Beufa saute dans
     l'image (sa vidéo « ta-da ! ») ; 3,8 s : la brosse Beufa dents arrive ; 4,5 s : la phrase. */
  const DEUX_TEMPS = 930, INTRO_POSE = "cool";    // pose de Beufa dans le générique : le signe « cool » 🤙
  let introT = [], introDecorT = 0;
  function animerIntro() {
    const ec = ecrans.intro, att = (ms, f) => introT.push(setTimeout(f, ms));
    introT.forEach(clearTimeout); introT = []; clearInterval(introDecorT);
    ec.classList.remove("entre", "beufa", "brosse", "phrase");
    // décors qui défilent en rythme (ceux qui sont chargés)
    const boite = $("#intro-decors"); boite.innerHTML = "";
    const imgs = ["lagon", "volcan", "neige", "montagne", "champignons"].map(id => {
      const i = new Image(); i.src = `assets/decors/${id}.webp`; i.alt = ""; boite.appendChild(i); return i;
    });
    let k = 0; imgs[0].classList.add("vu");
    introDecorT = setInterval(() => { imgs[k].classList.remove("vu"); k = (k + 1) % imgs.length; imgs[k].classList.add("vu"); }, DEUX_TEMPS * 2);
    // Beufa : images de sa vidéo « ta-da » préchargées
    // pose du générique (vidéo de Beufa) : changer INTRO_POSE pour essayer une autre pose (« pensif », « tada »…)
    const p = POSES_BEUFA.find(x => x.id === INTRO_POSE), N = p.video;
    const cadres = Array.from({ length: N }, (_, n) => { const i = new Image(); i.src = `assets/createur/video/${p.id}/${String(n).padStart(2, "0")}.webp`; return i; });
    const elB = $("#intro-beufa"); elB.removeAttribute("src");
    att(200, () => { ec.classList.add("entre"); rejouer($("#intro-flash"), "go"); confettis($("#intro-confettis")); });
    att(DEUX_TEMPS * 2, () => {
      ec.classList.add("beufa"); let n = 0;
      const t = setInterval(() => {
        if (n >= N) {
          // image finale du générique : la même pose, dents blanchies (seulement ici)
          clearInterval(t); elB.src = `assets/createur/intro-${p.id}.webp`;
          // il s'arrête sur sa pose : « ting ! » au coin de son sourire
          if (p.bouche) {
            const ting = () => { placerTing(elB, p.bouche); rejouer($("#intro-ting"), "go"); bip(2637, .05); bip(3136, .09, .05); };
            introT.push(setTimeout(ting, 350));                       // une seule fois (pas par-dessus la chanson ensuite)
          }
          return;
        }
        if (cadres[n].complete && cadres[n].naturalWidth) elB.src = cadres[n].src; n++;
      }, 1000 / 12);
      introT.push(t);
    });
    att(DEUX_TEMPS * 4, () => ec.classList.add("brosse"));
    att(DEUX_TEMPS * 4 + 700, () => ec.classList.add("phrase"));
  }
  // place l'étoile sur l'image affichée (object-fit: contain, calée en bas) : coin du sourire
  function placerTing(img, [bx, by, bl]) {
    const W = img.clientWidth, H = img.clientHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !W) return;
    const k = Math.min(W / nw, H / nh), dw = nw * k, dh = nh * k, ox = img.offsetLeft + (W - dw) / 2, oy = img.offsetTop + (H - dh);
    const l = bl * dw, el = $("#intro-ting"), t = Math.max(22, l * .6);
    el.style.width = el.style.height = t + "px";
    el.style.left = (ox + bx * dw + l * .4 - t / 2) + "px";
    el.style.top = (oy + by * dh - l * .02 - t / 2) + "px";
  }
  function arreterIntroAnim() { introT.forEach(t => { clearTimeout(t); clearInterval(t); }); introT = []; clearInterval(introDecorT); }

  function lancerIntro() {
    if (phase !== "demarrage") return;
    debloquerSon();
    try { localStorage.removeItem("beufa-intro-vue"); } catch (e) {}   // ancien réglage « une fois par jour », plus utilisé
    phase = "intro"; montrer("intro"); animerIntro();
    if (!sonActif) return;
    Promise.all([audio.resume().catch(() => {}), chargerMusique()]).then(() => {
      if (phase !== "intro") return;
      jouerMusique();
      // filet de sécurité : si le téléphone bloque encore, un toucher sur l'intro relancera la musique
      setTimeout(() => { if (phase === "intro" && sonActif && !musique.lancee) $("#intro-son").hidden = false; }, 400);
    });
  }
  ecrans.demarrage.addEventListener("click", lancerIntro);
  ecrans.demarrage.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); lancerIntro(); } });
  /* ---------- musique de fond de l'interface : « Game Show Groove » (sans paroles) ----------
     Elle démarre avec son intro, puis tourne en boucle sur 85 mesures de groove (129 BPM),
     de 3,516 s à 161,652 s : on ne rejoue jamais l'intro ni la coupure de la fin.
     Elle joue sur l'accueil et l'album, s'arrête pendant le brossage et reprend où elle en était. */
  const FOND = { debut: 3.516, fin: 161.652, volume: .38, volumeBrossage: .13, volumeTheme: .3 };
  const PHASES_FOND = ["accueil", "prepa", "brosse", "pause"];
  /* musique par décor : assets/musiques/<id du décor>.mp3, jouée en boucle pendant le brossage avec ce décor
     (si le fichier existe ; sinon la musique de l'interface, tout bas) */
  const URL_FOND = "assets/fond.mp3";
  // décors qui ont leur musique (fichier présent dans assets/musiques/) : ajouter l'id ici
  // id du décor -> [début, fin] de la boucle (s) : l'intro joue une fois, puis la musique tourne de début à fin
  // (points trouvés par ressemblance du son, sur un temps : la boucle ne s'entend pas)
  const MUSIQUES_DECOR = {
    montagne: [4.458, 154.993],       // « Snow Mountain »
    neige: [5.108, 147.563],          // « Magical Snowy Evening »
    volcan: [15.673, 143.197],        // « Volcano Adventure »
    champignons: [5.968, 110.039],    // « Champignon »
    lagon: [27.33, 164.188]           // « Tahiti » (volume baissé de 3,5 dB pour être au niveau des autres)
  };
  const urlTheme = () => { const d = decorActuel(); return d && MUSIQUES_DECOR[d.id] ? `assets/musiques/${d.id}.mp3` : null; };
  const pistes = {};                     // url -> { tampon, pos, absent }
  function urlVoulue() {
    const t = phase !== "accueil" && urlTheme();
    return t && !(pistes[t] && pistes[t].absent) ? t : URL_FOND;
  }
  const volumeVoulu = () => phase === "accueil" ? FOND.volume : fond.url !== URL_FOND ? FOND.volumeTheme : FOND.volumeBrossage;
  function volumeFond() { if (fond.gain && fond.source) fond.gain.gain.setTargetAtTime(volumeVoulu(), audio.currentTime, .5); }
  const fond = { source: null, gain: null, depart: 0, url: null };
  function chargerPiste(url) {
    const pi = pistes[url] || (pistes[url] = { tampon: null, pos: url === URL_FOND ? 0 : 0, chargement: null });
    if (!pi.chargement) pi.chargement = fetch(url)
      .then(r => { if (!r.ok) throw new Error("absente"); return r.arrayBuffer(); })
      .then(ab => {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        return new Promise((ok, ko) => audio.decodeAudioData(ab, ok, ko));
      })
      .then(t => (pi.tampon = t))
      .catch(() => { pi.absent = true; return null; });
    return pi.chargement;
  }
  const chargerFond = () => chargerPiste(URL_FOND);
  // boucle : l'interface rejoue ses 85 mesures de groove ; un thème boucle en entier
  const boucleDe = (url, t) => {
    if (url === URL_FOND) return [FOND.debut, FOND.fin];
    const id = (url.match(/musiques\/(.+)\.mp3$/) || [])[1];
    return MUSIQUES_DECOR[id] || [0, t.duration];
  };
  function positionFond() {
    const pi = pistes[fond.url], [a, b] = boucleDe(fond.url, pi.tampon);
    let p = audio.currentTime - fond.depart;
    if (p > b) p = a + ((p - a) % (b - a));
    return p;
  }
  function jouerFond() {
    if (!sonActif || !PHASES_FOND.includes(phase) || !audio) return;
    const url = urlVoulue();
    if (fond.source && fond.url === url) return volumeFond();
    const pi = pistes[url];
    if (!pi || !pi.tampon) { chargerPiste(url).then(() => jouerFond()); return; }
    if (audio.state !== "running") { audio.resume().then(() => { if (audio.state === "running") jouerFond(); }).catch(() => {}); return; }
    if (fond.source) arreterFond(.5);                                   // on change de musique (décor)
    fond.url = url;
    const g = audio.createGain(); g.gain.value = 0; g.connect(audio.destination);
    g.gain.setTargetAtTime(volumeVoulu(), audio.currentTime, .4);        // fondu d'entrée
    const src = audio.createBufferSource(); src.buffer = pi.tampon;
    const [a, b] = boucleDe(url, pi.tampon);
    src.loop = true; src.loopStart = a; src.loopEnd = b;
    src.connect(g); src.start(0, pi.pos || 0);
    fond.depart = audio.currentTime - (pi.pos || 0); fond.source = src; fond.gain = g;
  }
  function arreterFond(fondu = .6) {
    const src = fond.source, g = fond.gain;
    if (!src) return;
    pistes[fond.url].pos = fond.url === URL_FOND ? positionFond() : 0;   // un thème repart du début la fois suivante
    fond.source = null;
    try { g.gain.setTargetAtTime(0, audio.currentTime, fondu / 3); src.stop(audio.currentTime + fondu); } catch (e) {}
  }

  function quitterIntro() {
    arreterIntroAnim(); arreterMusique(); phase = "accueil"; montrer("accueil");
    jouerFond();
    if (!window.BeufaJeu.profils().liste.length) ouvrirFiche(null);
  }
  ecrans.intro.addEventListener("click", e => {
    if (e.target.closest(".btn-son")) return;
    const surBouton = !!e.target.closest("#btn-intro");
    // premier toucher alors que la musique était bloquée : on la lance et on reste sur l'intro
    if (sonActif && !musique.lancee && musique.tampon) {
      debloquerSon();
      audio.resume().then(jouerMusique).catch(() => {});
      if (surBouton && $("#intro-son").hidden && audio.state === "running") return quitterIntro();
      return;
    }
    if (surBouton) quitterIntro();
  });
  document.addEventListener("visibilitychange", () => {
    if ((phase !== "intro" && phase !== "accueil") || !audio) return;
    if (document.hidden) audio.suspend().catch(() => {}); else audio.resume().catch(() => {});
  });

  $("#btn-demarrer").addEventListener("click", ouvrirChoixDecor);
  /* ---------- menu pause pendant le brossage (bouton ⏸, ou l'appli passe en arrière-plan) ---------- */
  let enPauseMenu = false;
  function mettrePause() {
    if (enPauseMenu || (phase !== "brosse" && phase !== "pause")) return;
    enPauseMenu = true; $("#menu-pause").hidden = false;
    DET.pause(true); INC.pause(true); clearInterval(videoT); arreterFond(.3); taire();
  }
  function reprendre() {
    if (!enPauseMenu) return;
    enPauseMenu = false; $("#menu-pause").hidden = true; derniere = performance.now();
    INC.pause(false);
    if (phase === "brosse") { DET.pause(false); attente = 0; }
    if (poseActuelle && etapePose === "photo" && videoFinA === null && poseActuelle.images) jouerVideo(poseActuelle);
    jouerFond();
  }
  $("#btn-pause").addEventListener("click", mettrePause);
  document.addEventListener("click", e => { if (e.target.closest(".btn-pause-studio")) mettrePause(); });
  $("#btn-reprendre").addEventListener("click", reprendre);
  $("#btn-arreter").addEventListener("click", () => { enPauseMenu = false; $("#menu-pause").hidden = true; arreter(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) mettrePause(); });
  $("#btn-recommencer").addEventListener("click", () => { phase = "accueil"; viderGalerie(); majSuivi(); montrer("accueil"); jouerFond(); });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) taire();
    if (!document.hidden && (phase === "brosse" || phase === "pause")) garderEcran();
  });

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    /* Plus de rechargement automatique quand une nouvelle version s'installe : il ramenait au début juste
       après l'intro et cassait la mise en page (retour du créateur). Inutile : avec du réseau, pages et scripts
       sont toujours pris en ligne (sw.js « réseau d'abord ») ; la nouvelle copie hors ligne sert la fois suivante. */
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then(r => r.update())
      .catch(() => {});
  }
})();

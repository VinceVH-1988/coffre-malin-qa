/* ---------- La dictée : l'enfant écrit sur son cahier ----------
   L'app dicte, l'enfant écrit à la main, puis il demande la correction et se juge lui-même.
   Pas de coffre ni de mode infini ici : une séance est un nombre de mots choisi au départ,
   suivi des phrases des séries cochées (la phrase du ★ d'abord, puis celle du ★★). */
function poolFaussaire(){
  const active = new Set(curCfg().series);
  return CONTENU.dictee.filter(w=>active.has(w.serie));
}
const estPhrase = w => (w && w.type==="phrase");
/* Tolérances d'écriture, utilisées par les épreuves du Déguiseur : majuscules et espaces en trop ignorées. */
function normWord(s){ return String(s||"").trim().toLowerCase().replace(/\s+/g," "); }
function construireSeance(nbMots){
  const pool = poolFaussaire();
  const mots = pool.filter(w=>!estPhrase(w));
  const phrases = pool.filter(estPhrase)
    .sort((a,b)=> (a.serie-b.serie) || ((a.niveau||1)-(b.niveau||1)));
  /* On pioche sans répétition tant qu'il reste des mots non tirés : une séance de 20 mots
     sur une série de 10 fait donc deux fois le tour, mais jamais deux fois le même d'affilée. */
  const tirage=[]; let reste=[];
  while(tirage.length<nbMots && mots.length){
    if(!reste.length) reste = shuffle(mots);
    const suivant = reste.pop();
    if(tirage.length && suivant.mot===tirage[tirage.length-1].mot && reste.length){
      reste.unshift(suivant); continue;
    }
    tirage.push(suivant);
  }
  return tirage.concat(phrases);
}
function itemDictee(){ return (S.seance||[])[S.seanceIdx] || null; }
/* Synthèse vocale. Deux précautions apprises à l'usage :
   - la liste des voix n'est pas toujours prête au premier appel, d'où le rechargement différé ;
   - sur Safari, annuler puis parler dans la foulée coupe la nouvelle phrase : on n'annule
     que s'il y a vraiment quelque chose en cours, et on laisse passer un tick. */
let voixFr = null;
function chargerVoix(){
  try{
    const voix = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
    voixFr = voix.find(v=>/^fr/i.test(v.lang)) || null;
  }catch(e){ voixFr = null; }
}
if(typeof window !== "undefined" && "speechSynthesis" in window){
  chargerVoix();
  try{ window.speechSynthesis.addEventListener("voiceschanged", chargerVoix); }
  catch(e){ window.speechSynthesis.onvoiceschanged = chargerVoix; }
}
function speakText(text){
  try{
    if(!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance==="undefined") return false;
    const synth = window.speechSynthesis;
    if(!voixFr) chargerVoix();
    const dire = ()=>{
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "fr-FR"; u.rate = 0.85;
      if(voixFr) u.voice = voixFr;
      synth.speak(u);
    };
    if(synth.speaking || synth.pending){ synth.cancel(); setTimeout(dire, 60); }
    else dire();
    return true;
  }catch(e){ return false; }
}
function demarrerDictee(nbMots){
  if(minuteurDue()) return showMinuteurLock();
  S.mode = "dictee"; S.recKey = scopedKey("faussaire");
  S.dicteeTotal = nbMots;
  S.seance = construireSeance(nbMots);
  S.seanceIdx = 0; S.dicteeJustes = 0; S.locked = false;
  stopFx(); clearMontreInterval();
  $("home").classList.remove("show");
  $("vault").classList.remove("open"); $("again").style.display="none";
  applyKindUI(); leadText(); buildBolts();
  presenterItem();
}
function presenterItem(){
  S.dicteeStep = "ecrire"; S.spoken = false;
  render();
  const it = itemDictee();
  if(it && speakText(it.mot)){ S.spoken = true; render(); }
}
function dicteeAEcrit(){
  if(S.dicteeStep!=="ecrire" || !itemDictee()) return;
  S.dicteeStep = "corriger";
  render();
}
function dicteeJuge(juste){
  if(S.dicteeStep!=="corriger" || !itemDictee()) return;
  const st = curStats();
  st.tries++; if(!juste) st.errors++;
  if(juste) S.dicteeJustes++;
  saveStats();
  S.seanceIdx++;
  if(S.seanceIdx >= S.seance.length){
    S.dicteeStep = "fin"; S.locked = true;
    curStats().opens++; saveStats();
    render();
    $("again").style.display = "inline-block";
    if(S.dicteeJustes === S.seance.length && S.seance.length) fireworks(4000);
    return;
  }
  presenterItem();
}
/* La plaque du coffre est petite : on réduit la phrase révélée jusqu'à ce que tout
   (phrase, piège et compteur) tienne à l'intérieur, au lieu de déborder sur la porte. */
function ajusterRevele(){
  const plaque = document.querySelector(".plate"), z = $("word-zones");
  z.style.fontSize = "";
  let garde = 0;
  while(plaque.scrollHeight > plaque.clientHeight + 1 && garde++ < 40){
    const taille = parseFloat(window.getComputedStyle(z).fontSize);
    if(!(taille > 7)) break;
    z.style.fontSize = (taille * 0.93) + "px";
  }
}
function renderDictee(){
  const it = itemDictee();
  const p = $("progress");
  $("dic-ecrit").style.display = (S.dicteeStep==="ecrire" && it) ? "" : "none";
  const correction = (S.dicteeStep==="corriger" && it) ? "" : "none";
  $("dic-juste").style.display = correction;
  $("dic-faux").style.display = correction;
  if(S.dicteeStep === "fin"){
    $("word-zones").style.display = "none";
    $("word-listen").style.display = "none";
    $("word-note").textContent = "";
    $("calc").style.display = "block";
    $("calc").textContent = `${S.dicteeJustes} / ${S.seance.length}`;
    $("calc").classList.remove("long");
    p.textContent = S.dicteeJustes === S.seance.length ? "Sans faute !" : "Dictée terminée.";
    p.classList.remove("rec");
    return;
  }
  $("calc").style.display = "none";
  if(!it){
    $("word-zones").style.display="none"; $("word-listen").style.display="none";
    $("word-note").textContent = "Aucune série réglée pour ce profil.";
    p.textContent = ""; return;
  }
  $("word-listen").style.display = "inline-block";
  $("word-listen").textContent = S.spoken ? "Réécouter" : "Écouter";
  if(S.dicteeStep === "corriger"){
    const z = $("word-zones");
    z.style.display = "block";
    z.classList.toggle("phrase", estPhrase(it));
    z.innerHTML = `<span>${it.mot}</span>`;
    $("word-note").textContent = it.piege ? "Piège : " + it.piege : "";
    if(estPhrase(it)) ajusterRevele(); else { z.style.fontSize=""; fitWordZones(); }
  }else{
    $("word-zones").style.display = "none";
    $("word-zones").classList.remove("phrase");
    $("word-note").textContent = "";
  }
  const quoi = estPhrase(it) ? "Phrase" : "Mot";
  p.textContent = `${quoi} ${S.seanceIdx+1} sur ${S.seance.length}`;
  p.classList.remove("rec");
}
$("dic-ecrit").addEventListener("click", dicteeAEcrit);
$("dic-juste").addEventListener("click", ()=>dicteeJuge(true));
$("dic-faux").addEventListener("click", ()=>dicteeJuge(false));

/* ---------- résultat partagé des 3 épreuves du Faussaire ---------- */
function handleFaussaireSuccess(noteMsg){
  if(noteMsg){
    $("word-note").textContent = noteMsg;
    clearTimeout(S._noteTimer); S._noteTimer = setTimeout(()=>{ $("word-note").textContent=""; },1600);
  }
  S.streak++; saveStats();
  if(S.mode==="infini"){
    const prev=S.records[S.recKey]||0;
    if(S.streak>prev){ S.records[S.recKey]=S.streak; store.set(pk("coffre-records",ACTIVE_ID),S.records); }
    if(!S.newRec && S.base>0 && S.streak>S.base){ S.newRec=true; fireworks(1800); }
    return generate();
  }
  if(S.streak>=curCfg().target){ render(); return openVault(); }
  generate();
}
function handleFaussaireError(msgHtml, stepsHtml){
  curStats().errors++; saveStats();
  const v=VILLAIN[S.filou];
  $("catch-who").innerHTML = ART[v.art];
  let msg = msgHtml;
  if(S.mode==="infini"){
    $("catch-title").textContent = `${v.name} t'a eu !`;
    const rec=S.records[S.recKey]||0;
    msg += S.newRec ? `<br><b>Nouveau record : ${S.streak} !</b>` : (S.base===0 && S.streak>0 ? `<br>Série : <b>${S.streak}</b>. C'est ton premier record !` : `<br>Série : <b>${S.streak}</b> · Record : <b>${rec}</b>`);
    $("catch-ok").textContent = "Je continue";
  }else{
    $("catch-title").textContent = `${v.name} a refermé le coffre !`;
    $("catch-ok").textContent = "Je recommence";
  }
  $("catch-msg").innerHTML = msg;
  $("steps").innerHTML = stepsHtml;
  S.streak=0; S.newRec=false; S.locked=true;
  $("vault").classList.remove("shake"); void $("vault").offsetWidth; $("vault").classList.add("shake");
  render(); $("catch").classList.add("show"); $("catch-ok").focus();
}

/* ---------- le trou du Faussaire & repérer-corriger (Le Faussaire) ---------- */
function poolFaussaireActivity(){
  const active = new Set(curCfg().series);
  return CONTENU.faussaire.filter(it=>active.has(it.serie));
}
function pickItem(){
  const pool = poolFaussaireActivity();
  if(!pool.length) return null;
  let it, guard=0;
  do{ it = pick(pool); } while(it.mot===S.lastItem && guard++<20);
  S.lastItem = it.mot;
  return it;
}
function generateItem(){
  S.item = pickItem(); S.picked = null; S.itemIsFaux = Math.random()<0.5; render();
}
function shuffle(arr){
  const a=[...arr];
  for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function renderChoices(choices, onPick){
  const wrap = $("word-choices");
  wrap.innerHTML = "";
  shuffle(choices).forEach(c=>{
    const b=document.createElement("button");
    b.type="button"; b.className="choice-chip"; b.textContent=c;
    b.addEventListener("click", ()=>onPick(c));
    wrap.appendChild(b);
  });
}
function helpItem(it){
  let html = `La bonne réponse était : <b>${it.mot}</b>`;
  if(it.piege) html += `<span class="note">Piège : ${it.piege}</span>`;
  return html;
}
function fitWordZones(){
  const el = $("word-zones");
  if(!el) return;
  el.style.fontSize = "";
  let guard = 0;
  while(el.scrollWidth > el.clientWidth + 1 && guard++ < 30){
    const cur = parseFloat(window.getComputedStyle(el).fontSize);
    if(!(cur>4)) break;
    el.style.fontSize = (cur*0.93) + "px";
  }
}
window.addEventListener("resize", ()=>{
  const kind = currentKind();
  if(kind==="trou"||kind==="correction") fitWordZones();
});
function renderTrou(){
  if(!S.item) return;
  const it = S.item;
  $("word-zones").innerHTML = it.zones.map((z,i)=> i===it.blank ? `<span class="blankzone">?</span>` : `<span>${z}</span>`).join("");
  fitWordZones();
  const p=$("progress");
  if(S.mode==="infini"){ p.textContent = S.newRec ? `Série : ${S.streak} · Nouveau record !` : `Série : ${S.streak} · Record : ${S.records[S.recKey]||0}`; p.classList.toggle("rec",S.newRec); }
  else { p.textContent = `Verrous ouverts : ${S.streak} sur ${curCfg().target}`; p.classList.remove("rec"); }
  document.querySelectorAll(".bolt").forEach((el,i)=>el.classList.toggle("done", i<S.streak));
  renderChoices(it.choices, submitTrouChoice);
}
function submitTrouChoice(choice){
  if(S.locked || !S.item) return;
  curStats().tries++;
  const it = S.item, correct = it.zones[it.blank];
  if(choice===correct){
    handleFaussaireSuccess(null);
  }else{
    const msg = `Tu as choisi <b>${choice}</b>. La bonne réponse était <b>${correct}</b>.`;
    handleFaussaireError(msg, helpItem(it));
  }
}
function wrongZoneText(it){ const f=it.choices.find(c=>c!==it.zones[it.blank]); return f!==undefined ? f : it.zones[it.blank]; }
function fauxForm(it){ const w=wrongZoneText(it); return it.zones.map((z,k)=>k===it.blank?w:z).join(""); }
function renderVX(onPick){
  const wrap = $("word-choices");
  wrap.innerHTML = "";
  const vBtn = document.createElement("button");
  vBtn.type="button"; vBtn.className="vx-btn vx-true"; vBtn.setAttribute("aria-label","Juste"); vBtn.textContent="✓";
  vBtn.addEventListener("click", ()=>onPick(true));
  const xBtn = document.createElement("button");
  xBtn.type="button"; xBtn.className="vx-btn vx-false"; xBtn.setAttribute("aria-label","Faux"); xBtn.textContent="✗";
  xBtn.addEventListener("click", ()=>onPick(false));
  wrap.appendChild(vBtn); wrap.appendChild(xBtn);
}
function renderCorrection(){
  if(!S.item) return;
  const it = S.item;
  const p=$("progress");
  if(S.mode==="infini"){ p.textContent = S.newRec ? `Série : ${S.streak} · Nouveau record !` : `Série : ${S.streak} · Record : ${S.records[S.recKey]||0}`; p.classList.toggle("rec",S.newRec); }
  else { p.textContent = `Verrous ouverts : ${S.streak} sur ${curCfg().target}`; p.classList.remove("rec"); }
  document.querySelectorAll(".bolt").forEach((el,i)=>el.classList.toggle("done", i<S.streak));
  if(S.picked===null){
    const zonesToShow = S.itemIsFaux ? it.zones.map((z,i)=> i===it.blank ? wrongZoneText(it) : z) : it.zones;
    $("word-zones").innerHTML = zonesToShow.map(z=>`<span>${z}</span>`).join("");
    fitWordZones();
    renderVX(submitCorrectionVX);
  }else{
    $("word-zones").innerHTML = it.zones.map((z,i)=> i===it.blank ? `<span class="blankzone">?</span>` : `<span>${z}</span>`).join("");
    fitWordZones();
    renderChoices(it.choices, submitCorrectionChoice);
  }
}
function submitCorrectionVX(choseJuste){
  if(S.locked || !S.item || S.picked!==null) return;
  curStats().tries++;
  const it = S.item, actuallyFaux = S.itemIsFaux;
  if(choseJuste && !actuallyFaux){
    handleFaussaireSuccess(null);
  }else if(!choseJuste && actuallyFaux){
    S.picked = "correcting";
    render();
  }else if(choseJuste && actuallyFaux){
    const msg = `Ce mot était fautif : <b>${fauxForm(it)}</b>.`;
    handleFaussaireError(msg, helpItem(it));
  }else{
    const msg = `Ce mot était bien écrit : <b>${it.mot}</b>.`;
    handleFaussaireError(msg, helpItem(it));
  }
}
function submitCorrectionChoice(choice){
  if(S.locked || !S.item) return;
  curStats().tries++;
  const it = S.item, correct = it.zones[it.blank];
  if(choice===correct){
    handleFaussaireSuccess(null);
  }else{
    const msg = `Tu as choisi <b>${choice}</b>. La bonne réponse était <b>${correct}</b>.`;
    handleFaussaireError(msg, helpItem(it));
  }
}

/* ---------- Le Déguiseur : trouver le verbe / habillé-pyjama / infinitif ---------- */

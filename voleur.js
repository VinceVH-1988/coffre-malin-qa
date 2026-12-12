/* ---------- Le Voleur de S : le nombre du nom (fiche F15 de l'école) ----------
   Vocabulaire imposé : SINGULIER (un Seul) et PLURIEL (PLUsieurs). Le nombre se lit
   sur le déterminant, comme sur la fiche, qui surligne les déterminants pluriels.
   F9 emploie déjà ces deux mots pour les pronoms : ici il s'agit du NOM. */
function poolVoleur(act){
  const series = new Set((curCfg().series||[]).map(Number));
  return (CONTENU.voleur||[]).filter(it => it.type===act && series.has(Number(it.serie)));
}
function pickVItem(act){
  const pool = poolVoleur(act);
  if(!pool.length) return null;
  let it, guard=0;
  do{ it = pick(pool); } while(it.groupe===S.lastVItem && guard++<20);
  S.lastVItem = it.groupe;
  return it;
}
function generateVItem(){ S.vItem = pickVItem(S.activite); render(); }
const renderVProgress = renderDProgress;   // même affichage de série que les autres épreuves

/* Rappel de la fiche, admis dans l'aide mais jamais dans la consigne. */
const RAPPEL_F15 = "SINGULIER (un Seul) : le, la, ma, ce, un, une…<br>PLURIEL (PLUsieurs) : les, des, mes, tes, ces…";

function zoneVide(){
  $("word-zones").innerHTML = '<span class="pag-vide">Aucune série réglée pour ce profil.</span>';
}
function renderNombre(){
  const it = S.vItem;
  if(!it) return zoneVide();
  $("word-zones").innerHTML = `<span>${it.groupe}</span>`;
  fitWordZones();
  renderVProgress();
}
function submitNombre(choix){
  if(S.locked || !S.vItem) return;
  curStats().tries++;
  const it = S.vItem;
  if(choix === it.reponse){
    handleFaussaireSuccess(null);
  }else{
    const msg = `<b>${it.groupe}</b> est au <b>${it.reponse}</b>.`;
    handleFaussaireError(msg, `<b>${it.groupe}</b><span class="note">${it.aide}<br>${RAPPEL_F15}</span>`);
  }
}
function renderMarque(){
  const it = S.vItem;
  if(!it) return zoneVide();
  $("word-zones").innerHTML = `<span>${it.groupe}</span><span class="blankzone">?</span>`;
  fitWordZones();
  renderChoices(["s","x","rien"], submitMarque);
  renderVProgress();
}
function submitMarque(choix){
  if(S.locked || !S.vItem) return;
  curStats().tries++;
  const it = S.vItem;
  if(choix === it.fin){
    handleFaussaireSuccess(null);
  }else{
    const juste = it.fin === "rien" ? "rien du tout" : `un <b>${it.fin}</b>`;
    const msg = `Le Voleur t'a eu : il fallait ${juste}.`;
    handleFaussaireError(msg, `<b>${it.mot}</b><span class="note">${it.aide}</span>`);
  }
}
$("vn-singulier").addEventListener("click", ()=>submitNombre("singulier"));
$("vn-pluriel").addEventListener("click", ()=>submitNombre("pluriel"));

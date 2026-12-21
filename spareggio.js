/* ===== SPAREGGIO "STOPPA IL CRONOMETRO" =====
   Se allo stesso numero più cartelle fanno lo stesso premio, non vince più la somma più alta:
   - sul maxischermo compaiono TUTTI i vincitori a pari merito;
   - sul telefono di ognuno appare un cronometro: va fermato il più vicino possibile a 10,00 secondi
     (il tempo si vede solo per i primi 3 secondi, poi sparisce);
   - vince chi ci va più vicino; poi tutto prosegue come sempre (caricatura, convalida, premio dopo).
   Se un giocatore non gioca entro 2 minuti si decide tra chi ha giocato; se nessuno gioca entro
   4 minuti vale la vecchia regola (somma più alta). La Regia può anche far giocare qualcuno dal
   proprio telefono ("Gioca qui") o chiudere subito lo spareggio. */
(function(){
const TARGET=10000, VISIBLE=3000, TIMEOUT=120000, FALLBACK=240000;
let tieResults={}, serverOffset=0, resolving=false, lastTieKey=null, photoCache={}, playing=null;
const tieKey=w=>w&&w.tie?(w.stage+'|'+w.startedAt):null;
const now=()=>Date.now()+serverOffset;
const fmt=ms=>(ms/1000).toFixed(2).replace('.',',')+' s';
const gap=ms=>Math.abs(ms-TARGET);
const players=w=>Object.keys((w&&w.players)||{});

/* --- avvio dello spareggio (lo chiama checkAutomaticWins in regia) --- */
window.startTie=function(winners,stage){
  const pl={};winners.slice(0,20).forEach(o=>{pl[o.cardId]={name:String(o.card.name||'').slice(0,60),score:o.score}});
  db.ref(R('tiebreak')).remove().then(()=>db.ref(R('currentWinner')).transaction(cur=>{
    if(cur&&cur.stage===stage)return; // c'è già un vincitore/spareggio per questo premio
    return {cardId:'TIE',tie:true,stage,players:pl,startedAt:firebase.database.ServerValue.TIMESTAMP};
  }));
};

/* --- maxischermo + regia --- */
window.renderTieScreen=function(w){
  const k=tieKey(w);const first=k!==lastTieKey;lastTieKey=k;
  const modal=document.getElementById('winner-modal');const box=document.getElementById('winners-container');
  if(typeof stopCaricatureSuspense==='function')stopCaricatureSuspense();
  const ids=players(w);
  const cards=ids.map(id=>{const p=w.players[id];const r=tieResults[id];
    return `<div class="tie-card${r?' done':''}"><img id="tiephoto-${id}" src="${photoCache[id]||''}" onerror="handlePhotoError(this)"><div class="tie-name">${esc(p.name)}</div><div class="tie-res">${r?('⏱ '+fmt(r.ms)+' <small>(a '+(gap(r.ms)/1000).toFixed(2).replace('.',',')+' s)</small>'):'⏳ sta giocando…'}</div></div>`}).join('');
  box.innerHTML=`<div class="tie-wrap"><div class="tie-title">⚖️ PARI MERITO PER ${esc(w.stage)}! ⚖️</div><div class="tie-sub">Spareggio: <b>STOPPA IL CRONOMETRO</b> sul telefono a <b>10,00 secondi</b>.<br>Chi ci va più vicino vince: ${esc((typeof prizesConfig!=='undefined'&&prizesConfig[w.stage])||'')}</div><div class="tie-grid">${cards}</div></div>`;
  ids.forEach(id=>{if(photoCache[id]!==undefined)return;photoCache[id]='';db.ref(R('cards/'+id+'/photo')).get().then(s=>{photoCache[id]=s.val()||'';const i=document.getElementById('tiephoto-'+id);if(i)i.src=photoCache[id]}).catch(()=>{})});
  modal.style.display='flex';
  if(first){if(typeof playWinMusic==='function')playWinMusic();if(typeof celebrateConfetti==='function')celebrateConfetti()}
  // regia
  const ra=document.getElementById('regia-win-alert');
  if(regiaAuth&&ra){ra.style.display='block';
    document.getElementById('regia-win-alert-text').innerText=`⚖️ PARI MERITO per ${w.stage} tra ${ids.length} cartelle: spareggio "stoppa il cronometro" in corso sui loro telefoni.`;
    let tb=document.getElementById('regia-tie-box');if(!tb){tb=document.createElement('div');tb.id='regia-tie-box';document.getElementById('regia-win-alert-text').after(tb)}
    const left=Math.max(0,Math.ceil((TIMEOUT-(now()-w.startedAt))/1000));
    tb.innerHTML=ids.map(id=>{const p=w.players[id],r=tieResults[id];return `<div style="display:flex;align-items:center;gap:8px;justify-content:space-between;background:#0b1322;border:1px solid #3a4b68;border-radius:8px;padding:6px 10px;margin:4px 0;"><span style="color:#fff;font-weight:bold;">${esc(p.name)}</span><span>${r?'<b style="color:#2ecc71">'+fmt(r.ms)+'</b>':`<button class="btn btn-sm" style="background:#3498db;color:#fff;padding:6px 10px;" onclick="playTieFor('${id}')">📱 Gioca qui</button>`}</span></div>`}).join('')
      +`<div style="color:#aaa;font-size:.85rem;margin:6px 0;">${left>0?'Chiusura automatica tra '+left+' s (si decide tra chi ha giocato).':'Tempo scaduto: si decide tra chi ha giocato.'}</div><button class="btn btn-sm btn-success" style="padding:10px 16px;" onclick="closeTieNow()">⏹ Chiudi lo spareggio adesso</button>`}
  renderMyTie(w);
};
function clearTieUi(){const tb=document.getElementById('regia-tie-box');if(tb)tb.remove();const o=document.getElementById('tie-overlay');if(o&&!playing)o.remove()}
window.clearTieUi=clearTieUi;

/* --- cronometro sul telefono del giocatore --- */
function renderMyTie(w){
  if(playing)return;
  const mine=players(w).filter(id=>localMyCardsKeys.includes(id));
  let o=document.getElementById('tie-overlay');
  if(!mine.length){if(o)o.remove();return}
  const todo=mine.filter(id=>!tieResults[id]);
  // ricarica a metà partita = tentativo perso
  todo.forEach(id=>{try{if(localStorage.getItem('tie_run_'+tieKey(w)+id)){localStorage.removeItem('tie_run_'+tieKey(w)+id);saveResult(id,60000)}}catch(e){}});
  if(!o){o=document.createElement('div');o.id='tie-overlay';document.body.appendChild(o)}
  if(!todo.length){o.innerHTML=`<div class="tie-phone"><div class="tie-title">⚖️ Spareggio</div>${mine.map(id=>`<p>Cartella di <b>${esc(w.players[id].name)}</b>: hai fermato a <b>${fmt(tieResults[id].ms)}</b></p>`).join('')}<p style="color:var(--gold-light)">Attendi gli altri: il risultato appare sul maxischermo!</p><button class="btn btn-sm" style="background:#222e42;color:#fff;margin-top:8px" onclick="this.closest('#tie-overlay').remove()">Chiudi</button></div>`;return}
  openStopwatch(todo[0],w);
}
function openStopwatch(id,w){
  let o=document.getElementById('tie-overlay');if(!o){o=document.createElement('div');o.id='tie-overlay';document.body.appendChild(o)}
  const p=w.players[id];
  o.innerHTML=`<div class="tie-phone"><div class="tie-title">⚖️ PARI MERITO PER ${esc(w.stage)}!</div><p>Cartella di <b>${esc(p.name)}</b></p><p>Ferma il cronometro il più vicino possibile a <b>10,00 secondi</b>.<br><small>Il tempo si vede solo per i primi 3 secondi! Hai un solo tentativo.</small></p><div id="tie-clock" class="tie-clock">0,00</div><button id="tie-btn" class="tie-btn">▶️ VIA!</button></div>`;
  const clock=o.querySelector('#tie-clock'),btn=o.querySelector('#tie-btn');let t0=0,raf=0;
  btn.onclick=()=>{
    if(!t0){t0=performance.now();playing=id;try{localStorage.setItem('tie_run_'+tieKey(w)+id,'1')}catch(e){}
      btn.textContent='⏹ STOP!';btn.classList.add('stop');
      const tick=()=>{const e=performance.now()-t0;clock.textContent=e<VISIBLE?(e/1000).toFixed(2).replace('.',','):'? ? ?';raf=requestAnimationFrame(tick)};tick();return}
    const ms=Math.round(performance.now()-t0);cancelAnimationFrame(raf);btn.disabled=true;btn.style.display='none';
    clock.textContent=fmt(ms);clock.classList.add('final');
    saveResult(id,ms).then(()=>{try{localStorage.removeItem('tie_run_'+tieKey(w)+id)}catch(e){}});
    o.querySelector('.tie-phone').insertAdjacentHTML('beforeend',`<p>${gap(ms)<=100?'🔥 Bravissimo!':'Fatto!'} Sei a <b>${(gap(ms)/1000).toFixed(2).replace('.',',')} s</b> dai 10 secondi.</p><p style="color:var(--gold-light)">Guarda il maxischermo per il risultato!</p>`);
    setTimeout(()=>{playing=null;const c=activeWinnerObj;if(c&&c.tie&&!regiaAuth)renderMyTie(c);else if(c&&c.tie)renderTieScreen(c);else{const x=document.getElementById('tie-overlay');if(x)x.remove()}},4000);
  };
}
function saveResult(id,ms){return db.ref(R('tiebreak/'+id)).set({ms,at:firebase.database.ServerValue.TIMESTAMP}).catch(()=>alert('Non riesco a inviare il tempo: controlla la connessione e avvisa la regia.'))}
window.playTieFor=function(id){const w=activeWinnerObj;if(!w||!w.tie||tieResults[id])return;openStopwatch(id,w)};

/* --- decisione (solo regia / maxischermo) --- */
function decide(force){
  const w=activeWinnerObj;if(!regiaAuth||!w||!w.tie||resolving)return;
  const ids=players(w),played=ids.filter(id=>tieResults[id]&&typeof tieResults[id].ms==='number');
  const el=now()-w.startedAt;let mode=null;
  if(played.length&&(played.length===ids.length||force||el>TIMEOUT))mode='cronometro';
  else if(!played.length&&(el>FALLBACK||(force&&confirm('Nessuno ha ancora giocato.\nAssegno il premio alla cartella con la somma dei numeri più alta (vecchia regola)?'))))mode='somma';
  if(!mode)return;
  let list,win;
  if(mode==='cronometro'){
    list=played.map(id=>({cardId:id,name:w.players[id].name,ms:tieResults[id].ms,at:tieResults[id].at||0})).sort((a,b)=>gap(a.ms)-gap(b.ms)||a.at-b.at);
    ids.filter(id=>!played.includes(id)).forEach(id=>list.push({cardId:id,name:w.players[id].name,ms:-1}));
  }else list=ids.map(id=>({cardId:id,name:w.players[id].name,score:w.players[id].score||0})).sort((a,b)=>b.score-a.score);
  win=list[0];resolving=true;
  db.ref(R('cards/'+win.cardId+'/photo')).get().then(s=>db.ref(R('currentWinner')).transaction(cur=>{
    if(!cur||!cur.tie||cur.startedAt!==w.startedAt)return;
    return {cardId:win.cardId,name:win.name,photo:s.val()||'',stage:cur.stage,score:(cur.players[win.cardId]||{}).score||0,
      tiebreak:{mode,list:list.map(x=>mode==='cronometro'?{name:x.name,ms:x.ms}:{name:x.name,score:x.score})}};
  })).catch(()=>{}).finally(()=>{resolving=false});
}
window.closeTieNow=function(){decide(true)};

/* testo da mostrare sotto il vincitore deciso allo spareggio */
window.tieWinnerText=function(w,regia){
  const t=w&&w.tiebreak;if(!t||!t.list)return '';
  const others=t.list.slice(1);
  if(t.mode==='somma')return 'Pari merito con '+others.map(o=>o.name).join(', ')+': nessuno ha giocato lo spareggio, vince la somma più alta';
  const me=t.list[0];
  return 'Spareggio vinto fermando il cronometro a '+fmt(me.ms)+(others.length?' — '+others.map(o=>o.name+' '+(o.ms<0?'(non ha giocato)':fmt(o.ms))).join(', '):'');
};

let tieStarted=false;
function startTieListeners(){
  if(tieStarted)return;tieStarted=true;
  try{db.ref('.info/serverTimeOffset').on('value',s=>{serverOffset=s.val()||0})}catch(e){}
  db.ref(R('tiebreak')).on('value',s=>{tieResults=s.val()||{};const w=activeWinnerObj;if(w&&w.tie){renderTieScreen(w);decide(false)}},()=>{});
  setInterval(()=>{const w=activeWinnerObj;if(w&&w.tie){if(regiaAuth)renderTieScreen(w);decide(false)}},2000);
}
const css=document.createElement('style');css.textContent=`
body.tie-active .btn-confirm-banner,body.tie-active .win-only{display:none!important}
.tie-wrap{width:100%;text-align:center;overflow:auto;max-height:75vh}
.tie-title{font-size:clamp(1.3rem,3.4vw,2.6rem);font-weight:900;color:var(--gold);text-transform:uppercase;margin-bottom:6px}
.tie-sub{color:#fff;font-size:clamp(.95rem,1.8vw,1.4rem);margin-bottom:14px}
.tie-grid{display:flex;flex-wrap:wrap;gap:16px;justify-content:center}
.tie-card{background:#111a2b;border:3px solid var(--gold);border-radius:16px;padding:12px;width:clamp(140px,18vw,240px)}
.tie-card.done{border-color:#2ecc71}
.tie-card img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#000}
.tie-name{color:#fff;font-weight:900;font-size:clamp(1rem,1.8vw,1.5rem);margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tie-res{color:var(--gold-light);font-size:clamp(.9rem,1.5vw,1.25rem);margin-top:4px}
#tie-overlay{position:fixed;inset:0;background:rgba(5,8,15,.96);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px}
.tie-phone{background:#111a2b;border:2px solid var(--gold);border-radius:18px;padding:20px;max-width:380px;width:100%;text-align:center;color:#fff}
.tie-phone p{margin:8px 0;line-height:1.35}
.tie-clock{font-family:monospace;font-size:4rem;font-weight:900;color:var(--gold);margin:14px 0}
.tie-clock.final{color:#2ecc71;font-size:3rem}
.tie-btn{width:100%;padding:22px;font-size:1.6rem;font-weight:900;border:none;border-radius:14px;background:#2ecc71;color:#fff;cursor:pointer}
.tie-btn.stop{background:#e74c3c}`;
document.head.appendChild(css);
window.startTieListeners=startTieListeners;
if(typeof listenersStarted!=='undefined'&&listenersStarted)startTieListeners();
})();

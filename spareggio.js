/* ===== PARI MERITO =====
   Se allo stesso numero più cartelle fanno lo stesso premio, non vince più la somma più alta:
   sul maxischermo compaiono TUTTI i vincitori a pari merito, invitati al bancone per lo spareggio
   "stoppa il cronometro a 10 secondi" (si gioca dal vivo, al bancone). Sui loro telefoni compare
   "Vieni al bancone". La Regia preme "Ha vinto X" e da lì tutto prosegue come sempre
   (caricatura del vincitore, convalida, premio successivo). */
(function(){
let lastTieKey=null, photoCache={};
const tieKey=w=>w&&w.tie?(w.stage+'|'+w.startedAt):null;
const players=w=>Object.keys((w&&w.players)||{});

/* --- avvio (lo chiama checkAutomaticWins in regia) --- */
window.startTie=function(winners,stage){
  const pl={};winners.slice(0,20).forEach(o=>{pl[o.cardId]={name:String(o.card.name||'').slice(0,60),score:o.score}});
  db.ref(R('currentWinner')).transaction(cur=>{
    if(cur&&cur.stage===stage)return;
    return {cardId:'TIE',tie:true,stage,players:pl,startedAt:firebase.database.ServerValue.TIMESTAMP};
  });
};

/* --- maxischermo, regia e telefoni --- */
window.renderTieScreen=function(w){
  const k=tieKey(w);const first=k!==lastTieKey;lastTieKey=k;
  const ids=players(w);
  if(typeof stopCaricatureSuspense==='function')stopCaricatureSuspense();
  const cards=ids.map(id=>`<div class="tie-card"><img id="tiephoto-${id}" src="${photoCache[id]||''}" onerror="handlePhotoError(this)"><div class="tie-name">${esc(w.players[id].name)}</div></div>`).join('');
  document.getElementById('winners-container').innerHTML=`<div class="tie-wrap"><div class="tie-title">⚖️ PARI MERITO PER ${esc(w.stage)}! ⚖️</div><div class="tie-sub">Vincitori, venite al <b>BANCONE</b> per lo spareggio: <b>STOPPA IL CRONOMETRO A 10 SECONDI!</b><br>In palio: ${esc((typeof prizesConfig!=='undefined'&&prizesConfig[w.stage])||'')}</div><div class="tie-grid">${cards}</div></div>`;
  ids.forEach(id=>{if(photoCache[id]!==undefined)return;photoCache[id]='';db.ref(R('cards/'+id+'/photo')).get().then(s=>{photoCache[id]=s.val()||'';const i=document.getElementById('tiephoto-'+id);if(i)i.src=photoCache[id]}).catch(()=>{})});
  document.getElementById('winner-modal').style.display='flex';
  if(first){if(typeof playWinMusic==='function')playWinMusic();if(typeof celebrateConfetti==='function')celebrateConfetti()}
  // regia: chi vince lo spareggio al bancone
  const ra=document.getElementById('regia-win-alert');
  if(regiaAuth&&ra){ra.style.display='block';
    document.getElementById('regia-win-alert-text').innerText=`⚖️ PARI MERITO per ${w.stage} tra ${ids.length} cartelle. Spareggio al bancone: poi premi il nome di chi ha vinto.`;
    let tb=document.getElementById('regia-tie-box');if(!tb){tb=document.createElement('div');tb.id='regia-tie-box';document.getElementById('regia-win-alert-text').after(tb)}
    tb.innerHTML=ids.map(id=>`<button class="btn btn-sm btn-success" style="display:block;width:100%;margin:6px 0;padding:12px;font-size:1.05rem;" onclick="pickTieWinner('${id}')">🏆 Ha vinto ${esc(w.players[id].name)}</button>`).join('')}
  // telefono di chi è a pari merito
  const mine=ids.filter(id=>localMyCardsKeys.includes(id));let o=document.getElementById('tie-overlay');
  if(mine.length&&!regiaAuth){if(!o){o=document.createElement('div');o.id='tie-overlay';document.body.appendChild(o)}
    o.innerHTML=`<div class="tie-phone"><div class="tie-title">⚖️ SEI A PARI MERITO!</div><p>La cartella di <b>${esc(mine.map(id=>w.players[id].name).join(', '))}</b> ha fatto <b>${esc(w.stage)}</b> insieme ad altri.</p><p style="font-size:1.3rem;color:var(--gold-light)"><b>Vieni subito al BANCONE</b> per lo spareggio!</p><button class="btn btn-sm" style="background:#222e42;color:#fff;margin-top:8px" onclick="this.closest('#tie-overlay').remove()">Ok, arrivo!</button></div>`}
  else if(o)o.remove();
};
window.clearTieUi=function(){const tb=document.getElementById('regia-tie-box');if(tb)tb.remove();const o=document.getElementById('tie-overlay');if(o)o.remove()};

/* regia: assegna la vincita a chi ha vinto lo spareggio al bancone -> poi tutto come sempre */
window.pickTieWinner=function(id){
  const w=activeWinnerObj;if(!regiaAuth||!w||!w.tie||!w.players[id])return;
  if(!confirm('Ha vinto lo spareggio '+w.players[id].name+'?'))return;
  db.ref(R('cards/'+id+'/photo')).get().then(s=>db.ref(R('currentWinner')).transaction(cur=>{
    if(!cur||!cur.tie||cur.startedAt!==w.startedAt)return;
    return {cardId:id,name:cur.players[id].name,photo:s.val()||'',stage:cur.stage,score:cur.players[id].score||0,
      tiebreak:{others:Object.keys(cur.players).filter(x=>x!==id).map(x=>cur.players[x].name)}};
  })).catch(()=>alert('Non riesco a salvare il vincitore, riprova.'));
};
window.tieWinnerText=function(w){const t=w&&w.tiebreak;if(!t)return '';return 'Ha vinto lo spareggio al bancone'+(t.others&&t.others.length?' contro '+t.others.join(', '):'')};
window.startTieListeners=function(){};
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
.tie-phone p{margin:8px 0;line-height:1.35}`;
document.head.appendChild(css);
})();

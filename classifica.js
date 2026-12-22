/* ===== CLASSIFICA IN DIRETTA (solo regia) =====
   Per il premio in gioco mostra chi è più vicino a vincere e QUALI numeri gli mancano,
   così chi è al microfono può dirlo: "Attenzione! A Marco manca solo il 47!" */
(function(){
const NEED={AMBO:2,TERNO:3,QUATERNA:4,CINQUINA:5};
let lastSig='';
function winnersTombola(){return (Array.isArray(confirmedWinnersObjects)?confirmedWinnersObjects:Object.values(confirmedWinnersObjects||{})).filter(w=>w&&w.stage==='TOMBOLA').map(w=>w.cardId)}
function compute(){
  const st=PRIZE_STAGES[currentStageIndex];if(!st)return {st:null,rows:[]};
  const need=NEED[st],excl=st==='TOMBOLINO'?winnersTombola():[];
  const o=(typeof allGlobalCardsCache!=='undefined'&&allGlobalCardsCache)||{};const rows=[];
  Object.keys(o).forEach(id=>{const c=o[id];if(!c||!c.approved||!c.grid||excl.includes(id))return;
    const grid=[];for(let i=0;i<27;i++)grid.push(Number(c.grid[i])||0); // va bene anche se il database restituisce la cartella in un'altra forma
    let best=null;
    if(need){for(let r=0;r<3;r++){const nums=[];for(let k=0;k<9;k++){const v=grid[r*9+k];if(v)nums.push(v)}
        const have=nums.filter(n=>drawnNumbers.includes(n)).length;const left=need-have;
        if(left>0&&(!best||left<best.left))best={left,miss:nums.filter(n=>!drawnNumbers.includes(n))}}}
    else{const nums=grid.filter(v=>v);const miss=nums.filter(n=>!drawnNumbers.includes(n));if(miss.length)best={left:miss.length,miss}}
    if(best)rows.push({id,name:c.name,photo:c.photo,mode:c.mode,left:best.left,miss:best.miss})});
  rows.sort((a,b)=>a.left-b.left||String(a.name).localeCompare(String(b.name)));
  return {st,rows};
}
function render(){
  const box=document.getElementById('classifica-list');if(!box||!regiaAuth)return;
  const {st,rows}=compute();
  const tot=Object.keys(allGlobalCardsCache||{}).length;
  const sig=[st,prizesConfig[st],drawnNumbers.length,tot,rows.map(r=>r.id+r.left+r.name+r.mode).join(',')].join('|');if(sig===lastSig)return;lastSig=sig;
  const t=document.getElementById('classifica-stage');if(t)t.innerText=st?('per '+st+(prizesConfig[st]?' ('+prizesConfig[st]+')':'')):'';
  if(!st){box.innerHTML='<i>Partita conclusa.</i>';return}
  if(!tot){box.innerHTML='<i>Nessuna cartella in gioco.</i>';return}
  if(!rows.length){box.innerHTML='<i>Nessuna cartella approvata: approvale in fondo alla pagina, in "Partecipanti e Approvazioni".</i>';return}
  if(!drawnNumbers.length){box.innerHTML='<i>Partita non ancora iniziata: si aggiorna da solo dal primo numero.</i>';return}
  // sempre i più vicini, anche quando mancano ancora molti numeri (es. inizio Tombola)
  const near=rows.filter(r=>r.left<=3);const top=near.length>=5?near.slice(0,15):rows.slice(0,5);
  const lab=n=>n===1?['🔥 A UN NUMERO!','#e74c3c']:n===2?['⚡ Mancano 2','#f39c12']:['👀 Mancano '+n,'#3498db'];
  let html='',cur=0;
  top.forEach(r=>{if(r.left!==cur){cur=r.left;html+=`<div style="margin:10px 0 4px;font-weight:bold;color:${lab(cur)[1]};">${lab(cur)[0]}</div>`}
    // per ambo...cinquina mostro i numeri della riga migliore (solo se pochi), per la tombola quelli mancanti
    const show=r.miss.length<=4?r.miss:[];
    html+=`<div style="display:flex;align-items:center;gap:10px;background:#0b1322;border:1px solid ${r.left===1?'#e74c3c':'#3a4b68'};border-radius:10px;padding:8px;margin-bottom:6px;">
      <img src="${esc(r.photo)}" onerror="handlePhotoError(this)" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid var(--gold);">
      <div style="flex:1;min-width:0;"><div style="font-weight:bold;color:#fff;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.name)} ${r.mode==='manual'?'<span style="font-size:.75rem;color:#f39c12;">✍️ manuale</span>':''}</div>
      ${show.length?`<div style="color:var(--gold-light);font-size:.9rem;">${NEED[st]?(r.left===1?'Gli basta uno tra':'Gliene servono '+r.left+' tra'):'Gli mancano'}: <b style="font-size:1.1rem;color:#fff;">${show.join(' · ')}</b></div>`:''}</div></div>`});
  const more=near.length-top.length;if(more>0)html+=`<div style="color:#aaa;font-size:.85rem;">…e altre ${more} cartelle</div>`;
  box.innerHTML=html;
}
let warned=false;
function safe(){try{render();warned=false}catch(e){lastSig='';if(!warned)console.error('classifica',e);warned=true}}
setInterval(safe,1000);
})();

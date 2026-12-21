/* ===== PRESENTATORE AUTOMATICO (voce di Pietro) =====
   Gira SOLO sul PC del maxischermo (entrato in regia). Estrae un numero ogni X secondi,
   lo legge con la smorfia napoletana, parla ai giocatori per nome, approva le cartelle,
   chiama e convalida i vincitori da solo.
   Voce: ElevenLabs (voce clonata "Pietro1"). Le frasi fisse (numeri, battute) vengono
   salvate sul PC dopo la prima volta: non consumano più crediti.
   Se ElevenLabs non risponde usa la voce del computer, così la serata non si ferma. */
(function(){
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pick=a=>a[Math.floor(Math.random()*a.length)];
const STAGE_SAY={AMBO:"l'ambo",TERNO:'il terno',QUATERNA:'la quaterna',CINQUINA:'la cinquina',TOMBOLA:'la tombola',TOMBOLINO:'il tombolino'};
const DA_STAGE={AMBO:"dall'ambo",TERNO:'dal terno',QUATERNA:'dalla quaterna',CINQUINA:'dalla cinquina',TOMBOLA:'dalla tombola',TOMBOLINO:'dal tombolino'};
const UN_STAGE={AMBO:'un ambo',TERNO:'un terno',QUATERNA:'una quaterna',CINQUINA:'una cinquina',TOMBOLA:'tombola',TOMBOLINO:'un tombolino'};
const NEED={AMBO:2,TERNO:3,QUATERNA:4,CINQUINA:5};

const DEFAULT_NUMERI=`1: L'Italia! Si parte alla grande!
20: La festa! E qui al Galleon la festa non finisce mai!
24: Le guardie! E segnatevi questa data: il 24 dicembre siamo chiusi!
25: Natale! E ricordatevi: siamo chiusi il 24, il 25 e il 31 dicembre. Tutti gli altri giorni siamo sempre aperti!
31: Il padrone di casa! E il 31 dicembre siamo chiusi, ma tutti gli altri giorni vi aspettiamo!
33: Gli anni di Cristo... e qualcuno qui in sala li ha passati da un pezzo!
42: Il caffè! A fine cena chiedetelo ai ragazzi!
45: Il vino buono! Chiedete ai ragazzi cosa abbiamo in carta!
50: Il pane! Come quello fatto in casa del nostro Bombardino!
90: La paura! E chi ha paura di non vincere alzi la mano!`;
const DEFAULT_FRASI=`Come andiamo ragazzi? Tutto bene ai tavoli?
Silenzio in sala, che qui si fa sul serio!
Controllate bene le cartelle, mi raccomando!
Chi è che sta tremando? Vi vedo, eh!
Mentre giocate la cucina è aperta: ordinate pure!
Avete provato il Bombardino? Angus, bacon, cheddar e cipolla caramellata, con il nostro pane fatto in casa!
Ricordatevi: in automatico la cartella si segna da sola, in manuale i numeri li toccate voi!`;

/* ---------- filtro nomi ---------- */
const BAD=/(cazz|minchi|merd|stronz|puttan|troi|vaffa|fancul|coglion|\bfiga|\bfica|bastard|porc[oa]\s*d|dio\s*(can|porc|bo)|madonn|\bculo|tett|\bpene\b|zoccol|froci|ricchion|negr|frocio|sborr|pompin|scopa|segaiol|cornut|mignott|\bano\b|pisell)/i;
function cleanName(n){let s=String(n||'').replace(/[^\p{L}\p{N}\s'.-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,40);
  if(!s||BAD.test(s.replace(/[0-9_.-]/g,'')))return 'il tavolo fortunato';return s}
function namesList(a){a=a.map(cleanName).filter((x,i,arr)=>arr.indexOf(x)===i);if(a.length<=1)return a[0]||'';return a.slice(0,-1).join(', ')+' e '+a[a.length-1]}

/* ---------- cache audio sul PC (IndexedDB) ---------- */
let idbP=null;
function idb(){if(idbP)return idbP;idbP=new Promise((res,rej)=>{const r=indexedDB.open('presentatore-voce',1);r.onupgradeneeded=()=>r.result.createObjectStore('a');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return idbP}
async function cacheGet(k){try{const d=await idb();return await new Promise(res=>{const q=d.transaction('a').objectStore('a').get(k);q.onsuccess=()=>res(q.result||null);q.onerror=()=>res(null)})}catch(e){return null}}
async function cachePut(k,b){try{const d=await idb();d.transaction('a','readwrite').objectStore('a').put(b,k)}catch(e){}}

/* ---------- voce ---------- */
const ELEVEN_MODEL='eleven_multilingual_v2';
function elevenKey(){return LS('eleven_key')||''}
function voiceId(){return LS('eleven_voice')||''}
function spoken(t){return String(t).replace(/Galleon/gi,'Gaallleon')}
async function connectEleven(){
  const inp=document.getElementById('pres-key');const k=(inp&&inp.value.trim())||elevenKey();
  if(!k){presMsg('Incolla prima la chiave ElevenLabs.');return}
  presMsg('Collego ElevenLabs…');
  try{const r=await fetch('https://api.elevenlabs.io/v1/voices',{headers:{'xi-api-key':k}});if(!r.ok)throw new Error('ElevenLabs '+r.status);
    const j=await r.json();const v=(j.voices||[]).find(v=>/^pietro1/i.test(v.name))||(j.voices||[]).find(v=>/pietro/i.test(v.name));
    if(!v){presMsg('Chiave ok, ma non trovo la voce "Pietro1" nel tuo account.');return}
    LS('eleven_key',k);LS('eleven_voice',v.voice_id);if(inp)inp.value='';presMsg('✓ Collegato: voce "'+v.name+'"');renderPres();
  }catch(e){presMsg('Collegamento non riuscito ('+e.message+'). Controlla la chiave.')}
}
function forgetEleven(){LS('eleven_key',null);LS('eleven_voice',null);renderPres()}
/* 1ª scelta: la voce di Pietro tramite la Radio Galleon accesa su questo PC (Fish Audio, piano gratuito) */
const RADIO_URL='http://127.0.0.1:3100/api/voce-tombola';let radioOk=null;
async function checkRadio(){try{const r=await fetch(RADIO_URL,{cache:'no-store'});const j=await r.json();radioOk=!!j.ok}catch(e){radioOk=false}renderPres();return radioOk}
async function radioBlob(text,cacheable){
  if(radioOk===null)await checkRadio();if(!radioOk)return null;
  const key='radio|'+text;if(cacheable){const c=await cacheGet(key);if(c)return c}
  const ctrl=new AbortController();const to=setTimeout(()=>ctrl.abort(),40000);
  try{const r=await fetch(RADIO_URL,{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({testo:text})});
    if(!r.ok)throw new Error(r.status);const b=await r.blob();if(cacheable)cachePut(key,b);return b}
  catch(e){return null}finally{clearTimeout(to)}
}
async function ttsBlob(text,cacheable){
  const rb=await radioBlob(text,cacheable);if(rb)return rb;
  const k=elevenKey(),v=voiceId();if(!k||!v)return null;
  const key=v+'|'+text;
  if(cacheable){const c=await cacheGet(key);if(c)return c}
  const ctrl=new AbortController();const to=setTimeout(()=>ctrl.abort(),12000);
  try{let r=null;
    // stesso modello della radio (eleven_v4, costa meno crediti); se non va, multilingual v2
    for(const [model,vs] of [['eleven_v4',{stability:.5,similarity_boost:.95}],[ELEVEN_MODEL,{stability:.45,similarity_boost:.85,style:.35,use_speaker_boost:true}]]){
      r=await fetch('https://api.elevenlabs.io/v1/text-to-speech/'+v+'?output_format=mp3_44100_128',{method:'POST',signal:ctrl.signal,
        headers:{'xi-api-key':k,'Content-Type':'application/json',Accept:'audio/mpeg'},body:JSON.stringify({text:spoken(text),model_id:model,voice_settings:vs})});
      if(r.ok||r.status===401||r.status===402||r.status===429)break}
    if(!r.ok){if(r.status===401||r.status===402||r.status===429)presMsg('⚠️ ElevenLabs: crediti finiti o chiave non valida ('+r.status+'): uso la voce del computer.');throw new Error(r.status)}
    const b=await r.blob();if(cacheable)cachePut(key,b);return b;
  }catch(e){return null}finally{clearTimeout(to)}
}
let speaking=false;
function duck(on){const bg=document.getElementById('audio-bg'),w=document.getElementById('audio-win');
  if(bg&&!bg.paused)bg.volume=on?.07:.35;if(w)w.volume=on?Math.min(.12,typeof winVolume==='number'?winVolume:1):(typeof winVolume==='number'?winVolume:1)}
function playBlob(b){return new Promise(res=>{const u=URL.createObjectURL(b);const a=new Audio(u);a.volume=1;const end=()=>{URL.revokeObjectURL(u);res(true)};a.onended=end;a.onerror=()=>{URL.revokeObjectURL(u);res(false)};a.play().catch(()=>{URL.revokeObjectURL(u);res(false)});setTimeout(end,60000)})}
function browserSay(text){return new Promise(res=>{if(!window.speechSynthesis){res();return}const u=new SpeechSynthesisUtterance(text);u.lang='it-IT';
  const it=speechSynthesis.getVoices().filter(v=>/^it/i.test(v.lang));if(it.length)u.voice=it.find(v=>/male|uomo|diego|cosimo|luca/i.test(v.name))||it[0];
  u.rate=1.02;u.onend=u.onerror=()=>res();speechSynthesis.speak(u);setTimeout(res,30000)})}
/* prefetch: avvia la generazione subito (es. durante l'animazione della pallina) */
function prepare(text,cacheable){return {text,p:ttsBlob(text,cacheable)}}
async function say(item,cacheable){
  if(typeof item==='string')item=prepare(item,cacheable);
  speaking=true;duck(true);
  try{const b=await item.p;let ok=false;if(b)ok=await playBlob(b);if(!ok)await browserSay(item.text)}
  finally{speaking=false;duck(false)}
}

/* ---------- impostazioni (salvate su questo PC + frasi su Firebase) ---------- */
let presCfg={numeri:DEFAULT_NUMERI,frasi:DEFAULT_FRASI};
function numJokes(){const m={};String(presCfg.numeri||'').split('\n').forEach(l=>{const x=l.match(/^\s*(\d{1,2})\s*[:=-]\s*(.+)$/);if(x)m[+x[1]]=x[2].trim()});return m}
function freeLines(){return String(presCfg.frasi||'').split('\n').map(s=>s.trim()).filter(Boolean)}
function savePresTexts(){const n=document.getElementById('pres-numeri').value,f=document.getElementById('pres-frasi').value;
  db.ref(R('config/presentatore')).update({numeri:n,frasi:f}).then(()=>presMsg('✓ Frasi salvate')).catch(()=>presMsg('Salvataggio non riuscito'))}
function opt(id,def){const el=document.getElementById(id);return el?el.value:def}

/* ---------- stato del gioco ---------- */
function cardsArr(){const o=(typeof allGlobalCardsCache!=='undefined'&&allGlobalCardsCache)||{};return Object.keys(o).map(k=>Object.assign({id:k},o[k])).filter(c=>c&&c.grid)}
function stageNow(){return PRIZE_STAGES[currentStageIndex]}
function tombolaCards(){return (Array.isArray(confirmedWinnersObjects)?confirmedWinnersObjects:Object.values(confirmedWinnersObjects||{})).filter(w=>w&&w.stage==='TOMBOLA').map(w=>w.cardId)}
function progress(){const st=stageNow();if(!st)return [];const need=NEED[st];const excl=st==='TOMBOLINO'?tombolaCards():[];
  return cardsArr().filter(c=>c.approved&&!excl.includes(c.id)).map(c=>{let best=0,tot=0;for(let r=0;r<3;r++){let n=0;for(let col=0;col<9;col++){const v=c.grid[r*9+col];if(v&&drawnNumbers.includes(v))n++}best=Math.max(best,n);tot+=n}
    return {c,have:need?best:tot,need:need||15}})}

/* ---------- approvazione automatica ---------- */
const autoApproved=new Set();
function autoApprove(){if(!regiaAuth||!document.getElementById('pres-approve')||!document.getElementById('pres-approve').checked)return;
  const o=(typeof allGlobalCardsCache!=='undefined'&&allGlobalCardsCache)||{};
  Object.keys(o).forEach(k=>{const c=o[k];if(c&&c.approved===false&&!autoApproved.has(k)){autoApproved.add(k);newcomers.push(c.name);db.ref(R('cards/'+k+'/approved')).set(true)}})}
let newcomers=[];

/* ---------- regia del presentatore ---------- */
let nextTarget=0,running=false,paused=false,loopId=0,drawCount=0,lastNearKey='',lastStageAnnounced=null,gamesDone=0;
function presMsg(t){const el=document.getElementById('pres-msg');if(el)el.innerText=t}
function setStatus(t){const el=document.getElementById('pres-status');if(el)el.innerText=t;try{db.ref(R('config/presentatoreStato')).set({stato:t,ts:Date.now()})}catch(e){}}
async function waitWhilePaused(id){while(paused&&running&&id===loopId)await sleep(500)}
async function wait(ms,id){const end=Date.now()+ms;while(Date.now()<end&&running&&id===loopId){await sleep(300);await waitWhilePaused(id)}}

async function presStart(){
  if(!regiaAuth){presMsg('Prima entra in regia.');return}
  if(tombolaMode!=='virtuale'){presMsg('Scegli prima "Presentatore virtuale".');return}
  if(running)return;
  running=true;paused=false;loopId++;LS('pres_on','1');
  if(window.speechSynthesis)speechSynthesis.getVoices();
  if(!isMusicPlaying&&typeof toggleAudio==='function'){try{toggleAudio()}catch(e){}}
  renderPres();mainLoop(loopId);
}
function presStop(){running=false;paused=false;loopId++;LS('pres_on',null);try{speechSynthesis.cancel()}catch(e){}setStatus('⏹ Spento');renderPres()}
function presPause(p){paused=p;try{db.ref(R('config/presentatoreCmd')).set(p?'pausa':'riprendi')}catch(e){}setStatus(p?'⏸ In pausa':'▶️ In corso');renderPres()}

async function preGame(id){
  const startAt=opt('pres-start','');let target=Date.now();
  if(nextTarget){target=nextTarget;nextTarget=0}
  else if(startAt){const [h,m]=startAt.split(':').map(Number);const d=new Date();d.setHours(h,m,0,0);if(d.getTime()>Date.now())target=d.getTime()}
  if(drawnNumbers.length>0)return; // partita già iniziata: si riprende da dove era
  const invite=["Ok ragazzi! Buonasera e, come sempre, benvenuti al Galleon! Tra poco si gioca a tombola!",
    "Inquadrate il QR code sullo schermo, mettete il vostro nome e fatevi un bel selfie. Quello vero, eh, non la foto della pizza!",
    "Massimo cinque cartelle per telefono. E attenzione a come scegliete la modalità: in automatico l'app segna i numeri da sola, in manuale li dovete toccare voi sulla cartella. Scegliete bene!"];
  let i=0,lastTalk=0,lastMinSaid=null;
  while(running&&id===loopId&&Date.now()<target){
    await waitWhilePaused(id);autoApprove();
    const left=Math.ceil((target-Date.now())/60000);setStatus('⏳ Partenza tra '+left+' min · cartelle: '+cardsArr().length);
    if(Date.now()-lastTalk>150000){lastTalk=Date.now();await say(invite[i%invite.length],true);i++}
    else if(newcomers.length>=3&&Date.now()-lastTalk>40000){lastTalk=Date.now();const n=newcomers.splice(0);await say('Diamo il benvenuto a '+namesList(n.slice(-5))+'!')}
    else if([5,2,1].includes(left)&&lastMinSaid!==left&&target-Date.now()<left*60000-20000){lastMinSaid=left;lastTalk=Date.now();await say(left===1?"Manca un minuto! Ultime cartelle, ragazzi!":"Mancano "+left+" minuti alla tombola! Chi non ha ancora la cartella, inquadri il QR code!",true)}
    await sleep(1500);
  }
  if(!running||id!==loopId)return;
  autoApprove();await sleep(1500);
  const n=cardsArr().filter(c=>c.approved).length;
  await say("Ci siamo ragazzi! Si comincia!"+(n?" Abbiamo "+n+" cartelle in gioco.":"")+" Ultima cosa: controllate la modalità, automatico o manuale. In bocca al lupo a tutti!");
}

async function announceStage(){const st=stageNow();if(!st||lastStageAnnounced===st)return;lastStageAnnounced=st;
  const pr=prizesConfig[st]?(', in palio: '+prizesConfig[st]):'';
  await say((st==='AMBO'?'Si gioca per ':'Ora si gioca per ')+STAGE_SAY[st]+pr+'!')}

function extraLine(n){
  const jokes=numJokes();if(jokes[n])return {t:jokes[n],cache:true};
  const st=stageNow();const pg=progress();
  const near=pg.filter(x=>x.have===x.need-1).map(x=>x.c.name);
  const nk=st+'|'+near.slice().sort().join(',');
  if(near.length&&nk!==lastNearKey&&drawCount%2===0){lastNearKey=nk;
    if(near.length>4)return {t:'Attenzione! Ci sono '+near.length+' cartelle a un solo numero '+DA_STAGE[st]+'! Tra cui '+namesList(near.slice(0,3))+'!'};
    return {t:'Attenzione! '+namesList(near)+(near.length>1?' sono':' è')+' a un solo numero '+DA_STAGE[st]+'!'}}
  if(drawCount%5===0){
    const r=Math.random();const cards=cardsArr().filter(c=>c.approved);
    const manual=cards.filter(c=>c.mode==='manual');
    if(r<.25&&manual.length){return {t:cleanName(pick(manual).name)+', tu giochi in manuale: occhio a toccare i numeri sulla cartella!'}}
    if(r<.5&&pg.length&&(st==='TOMBOLA'||st==='TOMBOLINO')){const top=pg.slice().sort((a,b)=>b.have-a.have)[0];if(top&&top.have>=8)return {t:'In testa per '+STAGE_SAY[st]+' c\'è '+cleanName(top.c.name)+', con '+top.have+' numeri su quindici!'}}
    if(r<.65&&cards.length){return {t:pick(['Come va '+cleanName(pick(cards).name)+'? Non ti vedo esultare!',cleanName(pick(cards).name)+', questa è la tua serata, me lo sento!','Forza '+cleanName(pick(cards).name)+', non mollare!'])}}
    const fl=freeLines();if(fl.length)return {t:pick(fl),cache:true};
  }
  return null;
}

async function handleWinner(id){
  const w=activeWinnerObj;if(!w)return;const wk=w.cardId+'|'+w.stage;
  if(w.tie){ // pari merito: spareggio "stoppa il cronometro" sui telefoni
    setStatus('⚖️ Spareggio per '+w.stage);
    const names=Object.values(w.players||{}).map(p=>cleanName(p.name));
    await sleep(1500);
    await say('Fermi tutti! Pari merito per '+(STAGE_SAY[w.stage]||w.stage)+' tra '+namesList(names.slice(0,5))+'! Si va allo spareggio: sul vostro telefono è apparso un cronometro. Fermatelo il più vicino possibile a dieci secondi! Attenzione: dopo tre secondi il tempo sparisce!');
    const t0=Date.now();
    while(running&&id===loopId&&Date.now()-t0<300000){const c=activeWinnerObj;if(!c||!c.tie)break;await sleep(700)}
    return;
  }
  setStatus('🏆 Vincita: '+w.name+' ('+w.stage+')');
  const name=cleanName(w.name);const prize=prizesConfig[w.stage]||'';
  await sleep(1500);
  await say(pick(['Fermi tutti! Abbiamo ','Ragazzi, abbiamo ','Ci siamo! Abbiamo '])+UN_STAGE[w.stage]+'!');
  let txt='Complimenti a '+name+'!'+(prize?' Vince: '+prize+'!':'');
  if(w.tiebreak&&w.tiebreak.mode==='cronometro'&&w.tiebreak.list&&w.tiebreak.list[0])txt+=' Ha vinto lo spareggio fermando il cronometro a '+(w.tiebreak.list[0].ms/1000).toFixed(2).replace('.',',')+' secondi!';
  else if(w.tiebreak&&w.tiebreak.mode==='somma')txt+=' Nessuno ha giocato lo spareggio, quindi vince la cartella con la somma dei numeri più alta.';
  txt+=pick([' Passa al bancone a ritirare il premio!',' Vieni al bancone a prenderti il premio, fatti vedere!',' Fatti vedere al bancone che ti aspetta il premio!']);
  await say(txt);
  // aspetta la caricatura (max 45 secondi)
  const t0=Date.now();
  while(running&&id===loopId&&Date.now()-t0<45000){const c=activeWinnerObj;if(!c||c.cardId+'|'+c.stage!==wk)break;if(c.caricatureUrl||c.caricatureStatus==='failed')break;await sleep(700)}
  const c=activeWinnerObj;
  if(c&&c.caricatureUrl){await say(pick(['Ed ecco la caricatura! Guardate che faccia!','Ecco la tua caricatura, '+name+'! Te la puoi salvare sul telefono!','Guardate che capolavoro!']));await wait(7000,id)}
  else await wait(5000,id);
  if(!running||id!==loopId)return;
  const cur=activeWinnerObj;if(cur&&cur.cardId+'|'+cur.stage===wk)confirmAndCloseWinnerModal();
  await sleep(2500);
}

async function endOfGame(id){
  setStatus('🏁 Partita finita');
  const ws=(Array.isArray(confirmedWinnersObjects)?confirmedWinnersObjects:Object.values(confirmedWinnersObjects||{})).map(w=>cleanName(w.name));
  await sleep(3000);
  await say('Partita finita ragazzi! Complimenti a tutti i vincitori'+(ws.length?': '+namesList(ws):'')+'! Grazie a tutti per aver giocato con noi!');
  gamesDone++;
  const total=+opt('pres-games','1');
  if(gamesDone<total){
    const pause=Math.max(2,+opt('pres-pause','10'));
    await say('Tra '+pause+' minuti si riparte con una nuova partita! Le cartelle vanno rifatte: inquadrate di nuovo il QR code!',true);
    await wait(20000,id);if(!running||id!==loopId)return false;
    await quietReset();nextTarget=Date.now()+pause*60000;
    return true;
  }
  await say('Per stasera è tutto! Ricordatevi: siamo chiusi il 24, il 25 e il 31 dicembre, tutti gli altri giorni siamo sempre aperti. Buona serata dal Galleon!',true);
  presStop();return false;
}
/* azzeramento senza ricaricare la pagina (così l'audio resta attivo) */
async function quietReset(){
  try{await archiveGame()}catch(e){}
  stopAllAudioCompletely();
  await db.ref(R('gameState')).set({currentStageIndex:0,drawnNumbers:[],lastDrawn:0});
  await db.ref(R('currentWinner')).remove();await db.ref(R('allWinnersList')).remove();await db.ref(R('gameOver')).remove();await db.ref(R('cards')).remove();
  autoApproved.clear();newcomers=[];lastStageAnnounced=null;lastNearKey='';drawCount=0;
  resumeBgMusic();
}

async function drawOne(id){
  const before=drawnNumbers.length;const t0=Date.now();
  drawNumber();
  let t=0;while(drawnNumbers.length===before&&t<80){await sleep(100);t++}
  if(drawnNumbers.length===before)return;
  const n=drawnNumbers[drawnNumbers.length-1];drawCount++;
  setStatus('▶️ In corso · estratti '+drawnNumbers.length+' · ultimo '+n);
  const line=prepare(n+'... '+(smorfia[n]||'')+'!',true);
  await sleep(1300); // la pallina gigante entra in scena
  await say(line);
  await sleep(1200); // tempo per il controllo vincite
  if(activeWinnerObj)return;
  const ex=extraLine(n);if(ex)await say(ex.t,!!ex.cache);
  if(newcomers.length>=3){const nn=newcomers.splice(0);await say('Benvenuti in partita '+namesList(nn.slice(-4))+'!')}
  const every=Math.max(8,+opt('pres-every','20'))*1000;
  await wait(every-(Date.now()-t0),id);
}

async function mainLoop(id){
  setStatus('▶️ Avviato');
  while(running&&id===loopId){
    await waitWhilePaused(id);autoApprove();
    if(typeof activeWinnerObj!=='undefined'&&activeWinnerObj){await handleWinner(id);continue}
    if(currentStageIndex>=PRIZE_STAGES.length){const again=await endOfGame(id);if(!again)return;continue}
    if(drawnNumbers.length===0&&lastStageAnnounced===null){await preGame(id);if(!running||id!==loopId)return}
    await announceStage();
    if(drawnNumbers.length>=90){await wait(3000,id);continue}
    await drawOne(id);
  }
}

/* ---------- pannello ---------- */
function renderPres(){
  const st=document.getElementById('pres-voice');if(st){const ok=radioOk||voiceId();st.className='polli-status '+(ok?'ok':'');st.innerText=radioOk?'✓ Voce di Pietro tramite Radio Galleon (Fish, gratis)':voiceId()?'✓ Voce di Pietro (ElevenLabs) collegata su questo PC':'Voce non collegata: accendi la Radio Galleon su questo PC (altrimenti userà la voce del computer)'}
  const kb=document.getElementById('pres-keybox');if(kb)kb.style.display=voiceId()?'none':'block';
  const fb=document.getElementById('pres-forget');if(fb)fb.style.display=voiceId()?'inline-block':'none';
  const on=document.getElementById('pres-on'),pa=document.getElementById('pres-pausebtn'),of=document.getElementById('pres-off');
  if(on)on.style.display=running?'none':'inline-block';if(of)of.style.display=running?'inline-block':'none';
  if(pa){pa.innerText=paused?'▶️ Riprendi':'⏸ Pausa'}
}
async function testVoice(){presMsg('Prova voce…');await say('Ok ragazzi! Buonasera e, come sempre, benvenuti al Galleon!',true);presMsg('')}
async function prepareNumbers(){await checkRadio();if(!radioOk&&!voiceId()){presMsg('Accendi prima la Radio Galleon su questo PC.');return}
  for(let n=1;n<=90;n++){presMsg('Preparo i numeri: '+n+'/90');await ttsBlob(n+'... '+(smorfia[n]||'')+'!',true)}presMsg('✓ 90 numeri pronti su questo PC')}
function presPauseToggle(){if(running)presPause(!paused);else db.ref(R('config/presentatoreCmd')).set(paused?'riprendi':'pausa')}

window.presConnect=connectEleven;window.presForget=forgetEleven;window.presStart=presStart;window.presStop=presStop;
window.presPauseToggle=presPauseToggle;window.presTest=testVoice;window.presPrepare=prepareNumbers;window.presSaveTexts=savePresTexts;

let tombolaMode='live';
function applyMode(m){tombolaMode=m==='virtuale'?'virtuale':'live';const v=tombolaMode==='virtuale';
  const body=document.getElementById('pres-body'),note=document.getElementById('mode-live-note'),bl=document.getElementById('mode-live'),bv=document.getElementById('mode-virt');
  if(body)body.style.display=v?'block':'none';if(note)note.style.display=v?'none':'block';
  if(bl){bl.style.background=v?'#222e42':'var(--gold)';bl.style.color=v?'#aaa':'#000'}if(bv){bv.style.background=v?'var(--gold)':'#222e42';bv.style.color=v?'#000':'#aaa'}
  if(!v&&running)presStop()}
function setTombolaMode(m){if(m==='live'&&running&&!confirm('Il presentatore virtuale è acceso: lo spengo e passi alla tombola dal vivo?'))return;
  db.ref(R('config/modalitaTombola')).set(m).catch(()=>alert('Solo la regia può cambiare modalità.'))}
window.setTombolaMode=setTombolaMode;
let resumeAsked=false;
/* se il PC aveva il presentatore acceso e la pagina si è ricaricata: un clic per ripartire (serve per l'audio) */
function maybeResume(){if(resumeAsked||running||tombolaMode!=='virtuale'||!LS('pres_on'))return;resumeAsked=true;
  const c=()=>{document.removeEventListener('click',c);const w=()=>regiaAuth?presStart():setTimeout(w,800);w()};document.addEventListener('click',c);
  presMsg('Il presentatore era acceso: clicca un punto qualsiasi per farlo ripartire.')}
function bootPres(){
  if(typeof db==='undefined')return setTimeout(bootPres,500);
  renderPres();applyMode('live');checkRadio();setInterval(checkRadio,60000);
  db.ref(R('config/modalitaTombola')).on('value',s=>{applyMode(s.val());maybeResume()});
  db.ref(R('config/presentatore')).on('value',s=>{const v=s.val()||{};presCfg={numeri:v.numeri||DEFAULT_NUMERI,frasi:v.frasi||DEFAULT_FRASI};
    const a=document.getElementById('pres-numeri'),b=document.getElementById('pres-frasi');if(a&&document.activeElement!==a)a.value=presCfg.numeri;if(b&&document.activeElement!==b)b.value=presCfg.frasi});
  db.ref(R('config/presentatoreStato')).on('value',s=>{const v=s.val();const el=document.getElementById('pres-status');if(el&&!running&&v)el.innerText=(Date.now()-v.ts<120000?v.stato:'⏹ Spento')});
  db.ref(R('config/presentatoreCmd')).on('value',s=>{const c=s.val();if(!running){paused=c==='pausa';renderPres();return}if(c==='pausa'&&!paused){paused=true;setStatus('⏸ In pausa');renderPres()}if(c==='riprendi'&&paused){paused=false;setStatus('▶️ In corso');renderPres()}});
  setInterval(()=>{if(running)autoApprove()},4000);
  // se il PC era acceso col presentatore e la pagina si è ricaricata, chiede un clic per ripartire (serve per l'audio)
}
bootPres();
})();

/* Ricevitore caricature della Tombola Galleon -> Google Drive
   Cartella: Galleon Social / Caricature tombola. Accetta solo chi è entrato in Regia:
   il permesso viene controllato su Firebase, qui dentro non c'è nessuna password. */
const CARTELLA = '1ujsywmwFf19X8JtBZJHbpbNTOPEzlRCy';
const FIREBASE = 'https://tombola-galleon-default-rtdb.firebaseio.com';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (!isRegia_(d.token)) return out_({ ok: false, errore: 'non autorizzato' });
    const id = String(d.id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 60);
    if (!id) return out_({ ok: false, errore: 'id mancante' });
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      const dir = DriveApp.getFolderById(CARTELLA);
      const giorno = Utilities.formatDate(new Date(Number(d.at) || Date.now()), 'Europe/Rome', 'yyyy-MM-dd');
      const base = [giorno, pul_(d.stage, 20) || 'premio', pul_(d.name, 40) || 'vincitore', id].join('_');
      if (dir.searchFiles('title contains "' + giorno + '" and title contains "' + id + '" and trashed = false').hasNext()) return out_({ ok: true, gia: true });
      const blob = immagine_(String(d.img || ''));
      const tipo = blob.getContentType() || '';
      if (!/^image\/(jpeg|png|webp)$/.test(tipo)) return out_({ ok: false, errore: 'immagine non disponibile' });
      blob.setName(base + '.' + tipo.split('/')[1].replace('jpeg', 'jpg'));
      dir.createFile(blob);
      return out_({ ok: true });
    } finally { lock.releaseLock(); }
  } catch (err) { return out_({ ok: false, errore: String(err && err.message || err).slice(0, 150) }); }
}
function doGet() { return out_({ ok: true, servizio: 'caricature tombola' }); }

function isRegia_(token) {
  token = String(token || ''); if (token.split('.').length !== 3) return false;
  const uid = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString()).sub;
  if (!/^[A-Za-z0-9_-]{5,128}$/.test(String(uid))) return false;
  // Firebase verifica la firma del token e lascia leggere solo il proprio permesso
  const r = UrlFetchApp.fetch(FIREBASE + '/admins/' + uid + '.json?auth=' + encodeURIComponent(token), { muteHttpExceptions: true });
  return r.getResponseCode() === 200 && r.getContentText().trim() === 'true';
}
function immagine_(u) {
  const m = u.match(/^data:(image\/[a-z]+);base64,(.+)$/);
  if (m) return Utilities.newBlob(Utilities.base64Decode(m[2]), m[1]);
  if (!/^https:\/\/([a-z0-9-]+\.)*pollinations\.ai\//i.test(u)) throw new Error('indirizzo immagine non ammesso');
  const r = UrlFetchApp.fetch(u, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('immagine scaduta');
  return r.getBlob();
}
function pul_(v, n) { return String(v || '').replace(/[^\p{L}\p{N} -]+/gu, '').trim().replace(/\s+/g, '-').slice(0, n); }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

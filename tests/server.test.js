/* Server-Betrieb: Anmeldung, Befehle, relationale Ablage (SQLite als Ersatz), Neustart, Deltas, Rechte */
const assert=require('assert'),fs=require('fs'),os=require('os'),path=require('path');
const {createServer}=require('../server/server.js');
const file=path.join(os.tmpdir(),'phytops-test-'+process.pid+'.db');for(const e of ['','-wal','-shm'])try{fs.unlinkSync(file+e)}catch(_){}
let ok=0,bad=0;const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',(e.stack||e.message).split('\n').slice(0,3).join(' | '))}};
(async()=>{
  const mk=()=>createServer({port:0,db:{type:'sqlite',file},maxBodyMB:60,serveApp:true});
  let s=await mk();let port=await s.listen();let base='http://localhost:'+port;
  const J=async(p,o,t)=>{const r=await fetch(base+p,{...(o||{}),headers:{...(t?{Authorization:'Bearer '+t}:{}),'Content-Type':'application/json'}});return {st:r.status,j:await r.json().catch(()=>null)}};
  const login=async(l,p)=>(await J('/api/login',{method:'POST',body:JSON.stringify({login:l,password:p})})).j;
  const cmd=async(t,fn,args,since)=>(await J('/api/cmd',{method:'POST',body:JSON.stringify({fn,args,since:since||0})},t));
  let A,B;
  await T('Anmeldung: falsches Passwort wird abgewiesen und protokolliert; richtiges liefert Token',async()=>{const bad=await login('admin','falsch');assert(!bad.ok);A=await login('admin','Admin123!');assert(A.ok&&A.token);const e1=await cmd(A.token,'savePO',[{}]);assert.equal(e1.st,403);const cp=await cmd(A.token,'changePw',['Admin123!','Server-Test1!']);assert(cp.j.ok,JSON.stringify(cp.j));A=await login('admin','Server-Test1!');assert(A.ok);assert(s.eng.S().audit.some(a=>a.action==='Anmeldung fehlgeschlagen'))});
  await T('Zustand für Clients enthält keine Kennwort-Hashes',async()=>{const r=await J('/api/state',{},A.token);assert(r.j.S.users.length>=1);assert(r.j.S.users.every(u=>!u.pw));assert(s.eng.S().users[0].pw)});
  await T('Ohne/mit falschem Token: 401; unbekannter Befehl: 400',async()=>{assert.equal((await J('/api/state')).st,401);assert.equal((await cmd('xyz','savePO',[])).st,401);assert.equal((await cmd(A.token,'eval',['1'])).st,400);assert.equal((await cmd(A.token,'tx',[])).st,400)});
  await T('Rechteprüfung auf dem Server: Admin darf keine Bestellung anlegen (Fehlertext kommt zurück)',async()=>{const r=await cmd(A.token,'savePO',[{}]);assert(!r.j.ok&&/Keine Berechtigung/.test(r.j.err))});
  let since=0;
  await T('Kompletter Prozess über den Server (Prozess-Automat), Deltas kommen zurück',async()=>{
    const r=await cmd(A.token,'paRun',[{name:'srv',skip:true,stop:true,steps:require('fs').readFileSync(__dirname+'/../app/js/procauto.js','utf8')&&JSON.parse('[{"t":"item","p":{"mode":"new","type":"Rohware","uom":"g","price":8}},{"t":"vendor","p":{"mode":"new"}},{"t":"po","p":{"qty":1000,"price":4}},{"t":"gr","p":{"qty":0}},{"t":"qc","p":{}},{"t":"pi","p":{}},{"t":"payout","p":{}},{"t":"customer","p":{"mode":"new"}},{"t":"so","p":{"qty":500,"price":0}},{"t":"dn","p":{}},{"t":"si","p":{}},{"t":"payin","p":{}}]')}],0);
    assert(r.j.ok,JSON.stringify(r.j));assert(r.j.res.ok,JSON.stringify(r.j.res.steps.filter(x=>!x.ok)));assert(r.j.changes.length>=1);const ch=r.j.changes;assert(ch.some(c=>c.t&&c.t.po&&c.t.po.up.length));since=r.j.seq;
    assert(ch.every(c=>!c.t||!c.t.users||c.t.users.up.every(([o,u])=>!u.pw)))});
  await T('Zweiter Client sieht die Änderungen des ersten (changes), ohne Datenverlust',async()=>{const r=await J('/api/changes?since=0',{},A.token);assert(r.j.changes.length||r.j.resync);const st=await J('/api/state',{},A.token);assert.equal(st.j.S.po.length,1);assert.equal(st.j.S.so.length,1);assert(st.j.S.gl.length>5)});
  await T('Relationale Tabellen gefüllt: Bestellung + Positionen + Fremdschlüssel; Sachposten',async()=>{const q=async x=>(await s.db.exec(x)).rows;assert.equal((await q('select count(*) c from ph_po'))[0].c,1);assert.equal((await q('select count(*) c from ph_po_lines'))[0].c,1);
    const r=await q('select p.no, v.name, l.qty from ph_po p join ph_partners v on v.id=p.vendorId join ph_po_lines l on l._pid=p.id');assert.equal(r.length,1);assert(r[0].qty>0);assert((await q('select count(*) c from ph_gl'))[0].c>5);assert((await q('select count(*) c from ph_audit'))[0].c>20)});
  await T('Fremdschlüssel erzwungen: Verweis auf nicht vorhandenen Lieferanten wird abgelehnt',async()=>{let e;try{await s.db.exec("insert into ph_po (id,_ord,doc,vendorId) values ('x',99,'{}','gibtsnicht')")}catch(x){e=x}assert(e&&/FOREIGN KEY/i.test(e.message))});
  await T('Neustart: Datenbestand aus der Datenbank identisch (inkl. Reihenfolge), Anmeldung funktioniert weiter',async()=>{
    const before=JSON.parse(JSON.stringify(s.eng.S()));await s.close();s=await mk();port=await s.listen();base='http://localhost:'+port;const after=JSON.parse(JSON.stringify(s.eng.S()));
    assert.deepStrictEqual(after,before);A=await login('admin','Server-Test1!');assert(A.ok)});
  await T('Blob (Dokumente/Bilder) speichern und lesen',async()=>{const t=A.token,k='sha-abc';let r=await fetch(base+'/api/blob/'+k,{method:'PUT',headers:{Authorization:'Bearer '+t},body:Buffer.from([1,2,3,250])});assert(r.ok);r=await fetch(base+'/api/blob/'+k,{headers:{Authorization:'Bearer '+t}});assert.deepEqual([...Buffer.from(await r.arrayBuffer())],[1,2,3,250]);r=await fetch(base+'/api/blob/'+k,{method:'DELETE',headers:{Authorization:'Bearer '+t}});r=await fetch(base+'/api/blob/'+k,{headers:{Authorization:'Bearer '+t}});assert.equal(r.status,404)});
  await T('Zwei gleichzeitige Befehle werden nacheinander verarbeitet (keine verlorenen Updates)',async()=>{
    B=await login('admin','Server-Test1!');const n0=s.eng.S().audit.length;const mkS=i=>cmd(i%2?A.token:B.token,'logEvent',['Test','Test','X'+i,'parallel']);const rs=await Promise.all([...Array(20).keys()].map(mkS));assert(rs.every(r=>r.j.ok));assert.equal(s.eng.S().audit.length,n0+20);assert(s.eng.S().audit.filter(a=>a.details==='parallel').length===20);const v=await J('/api/state',{},A.token);assert(v.j.S.audit.length>=n0+20)});
  await T('Audit-Kette bleibt über Server, Neustart und Parallelbetrieb intakt; Integrität ok',async()=>{assert(s.eng.run('verifyAudit().ok'));assert(s.eng.run('integrity().every(x=>x.ok)'))});
  await T('Abmelden beendet die Sitzung; danach 401',async()=>{await J('/api/logout',{method:'POST',body:'{}'},B.token);assert.equal((await J('/api/state',{},B.token)).st,401)});
  await T('Testdaten löschen über den Server: Daten weg, Benutzer bleiben, Tabellen leer',async()=>{const r=await cmd(A.token,'clearData',[{}]);assert(r.j.ok,JSON.stringify(r.j));const q=async x=>(await s.db.exec(x)).rows;assert.equal((await q('select count(*) c from ph_po'))[0].c,0);assert.equal((await q('select count(*) c from ph_partners'))[0].c,0);assert((await q('select count(*) c from ph_users'))[0].c>=1)});
  await s.close();for(const e of ['','-wal','-shm'])try{fs.unlinkSync(file+e)}catch(_){}
  console.log(ok+' bestanden, '+bad+' fehlgeschlagen');if(bad)process.exitCode=1;
})();

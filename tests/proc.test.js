/* Prozess-Automat: kompletter Durchlauf mit echten Datensätzen, Kontrollen überspringen, Fehlerfälle */
const fs=require('fs'),path=require('path'),assert=require('assert');
const strip=s=>s.replace(/if \(typeof module[^\n]*\n?/g,'');const R=f=>strip(fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8'));
const store={};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const body=`
let ok=0,bad=0;const T=(n,f)=>{try{f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',(e.message||'').split('\\n')[0])}};
const throws=(f,re)=>{let e;try{f()}catch(x){e=x}assert(e&&re.test(e.message),'erwartet '+re+' war '+(e&&e.message))};
loadState({});CUR='u_admin';
const full=()=>PA_TEMPLATE();
T('Ohne Automat darf Administrator nicht geschäftlich buchen',()=>{throws(()=>savePO({}),/Keine Berechtigung/)});
T('Kompletter Durchlauf (Kontrollen übersprungen): alle 12 Schritte ok, Datensätze bleiben',()=>{
  const n0=S.items.length,p0=S.partners.length;const r=paRun({name:'t1',skip:true,stop:true,steps:full()});
  assert(r.ok,JSON.stringify(r.steps.filter(s=>!s.ok)));assert.equal(r.done,12);
  assert.equal(S.items.length,n0+1);assert.equal(S.partners.length,p0+2);assert.equal(S.po.length,1);assert.equal(S.gr.length,1);assert.equal(S.pi.length,1);assert.equal(S.so.length,1);assert.equal(S.dn.length,1);assert.equal(S.si.length,1);
  assert.equal(poProgress(S.po[0]),'Abgeschlossen');assert.equal(soProgress(S.so[0]),'Abgeschlossen');assert(S.pi[0].paid>=S.pi[0].gross-0.01);assert(S.si[0].paid>=S.si[0].gross-0.01);
  assert(S.batches[0].status==='Freigegeben');assert(S.audit.some(a=>/Prozess-Automat/.test(a.details||'')||/Prozess-Automat/.test(a.userName||'')));assert(verifyAudit().ok);
  const bad=integrity().filter(x=>!x.ok);assert(!bad.length,JSON.stringify(bad))});
T('AUTOMAT ist nach dem Lauf wieder aus; Rechte gelten wieder',()=>{assert.equal(AUTOMAT,false);throws(()=>savePO({}),/Keine Berechtigung/)});
T('Zweiter Durchlauf mit vorhandenen Stammdaten (zufällig) und eigenen Mengen',()=>{
  const steps=[{t:'item',p:{mode:'random'}},{t:'vendor',p:{mode:'random'}},{t:'po',p:{qty:200,price:5}},{t:'gr',p:{qty:150}},{t:'qc',p:{}},{t:'customer',p:{mode:'random'}},{t:'so',p:{qty:100,price:9}},{t:'dn',p:{}},{t:'si',p:{}}];
  const r=paRun({name:'t2',skip:true,steps});assert(r.ok,JSON.stringify(r.steps.filter(s=>!s.ok)));assert.equal(S.po[1].lines[0].qty,200);assert.equal(S.gr[1].lines[0].qty,150);assert.equal(S.so[1].lines[0].qty,100)});
T('Reihenfolgefehler: Wareneingang ohne Bestellung wird sauber gemeldet, Abbruch',()=>{const r=paRun({name:'t3',skip:true,stop:true,steps:[{t:'gr',p:{}},{t:'qc',p:{}}]});assert(!r.ok);assert.equal(r.steps.length,1);assert(/Bestellung/.test(r.steps[0].msg))});
T('Ohne Überspringen: Admin darf nicht buchen → Fehler im Log, kein Absturz',()=>{const r=paRun({name:'t4',skip:false,stop:true,steps:[{t:'item',p:{}}]});assert(!r.ok);assert(/Berechtigung/.test(r.steps[0].msg));assert.equal(AUTOMAT,false)});
T('Ohne Recht proc.run: Start verweigert',()=>{CUR='u_ek';throws(()=>paRun({steps:full()}),/Keine Berechtigung/);CUR='u_admin'});
T('Szenario ohne Schritte wird abgelehnt',()=>{throws(()=>paRun({steps:[]}),/keine Schritte/)});
console.log(ok+' bestanden, '+bad+' fehlgeschlagen');if(bad)process.exitCode=1;
`;
new Function('localStorage','sessionStorage','TextEncoder','require','assert',R('skr03.js')+R('core.js')+R('fibu.js')+R('md.js')+R('procauto.js')+'\n'+body)(ls,ls,TextEncoder,require,assert);

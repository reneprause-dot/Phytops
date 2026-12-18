/* Migration eines Datenbestands der Version 1.6.0 (alter Kontenplan) auf SKR03 – Salden, Integrität, Audit-Kette */
const fs=require('fs'),path=require('path'),assert=require('assert');
const strip=s=>s.replace(/if \(typeof module[^\n]*\n?/g,'');const R=f=>strip(fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8'));
const fx=fs.readFileSync(path.join(__dirname,'fixtures/state-v1.6.0.json'),'utf8'),old=JSON.parse(fx);
const store={'phytops.standalone.v1':fx};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const oldSum={};old.gl.forEach(x=>{oldSum[x.acc]=(oldSum[x.acc]||0)+x.d-x.c});const oldTotal=Object.values(oldSum).reduce((a,b)=>a+b,0);
const MAP={1100:'3970',1140:'7110',1160:'3980',1610:'1700',3806:'1776',4000:'8400',4800:'8990',5000:'3400',5300:'3800',5900:'3700',5910:'4900',4730:'8736',5730:'3736',6000:'4900'};
const out=new Function('localStorage','sessionStorage','TextEncoder','require',R('skr03.js')+R('core.js')+R('fibu.js')+R('md.js')+`
loadState({});const b=balances();const sums={};S.gl.forEach(x=>{sums[x.acc]=(sums[x.acc]||0)+x.d-x.c});
return {coa:S.settings.coa,n:S.gl.length,sums,unknown:S.gl.filter(x=>!accOf(x.acc)).length,badPay:S.pay.flatMap(p=>(p.gls||[]).map(g=>g.acc)).filter(a=>!accOf(a)).length,integ:integrity().filter(c=>!c.ok).map(c=>c.n+' '+c.v),audit:verifyAudit().ok,stock:stockValue(),inv:invAccs().reduce((a,k)=>a+accBal(k,b),0),perms:S.roles.find(r=>r.id==='fibu').perms.includes('ust.post'),cc:Array.isArray(S.costCenters)&&Array.isArray(S.dms)&&Array.isArray(S.bank)};`)(ls,ls,TextEncoder,require);
let ok=0;const t=(n,f)=>{try{f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,'→',e.message);process.exitCode=1}};
t('Kontenplan wird auf SKR03 umgestellt, keine unbekannten Konten',()=>{assert.equal(out.coa,'SKR03');assert.equal(out.unknown,0);assert.equal(out.badPay,0)});
t('Alle Sachposten bleiben erhalten, Gesamtsumme der Salden unverändert',()=>{assert.equal(out.n,old.gl.length);assert.ok(Math.abs(Object.values(out.sums).reduce((a,b)=>a+b,0)-oldTotal)<1e-6)});
t('Salden folgen der Umschlüsselung (Konto für Konto)',()=>{const exp={};Object.keys(oldSum).forEach(a=>{const n=MAP[a]||a;exp[n]=(exp[n]||0)+oldSum[a]});Object.keys(exp).forEach(a=>assert.ok(Math.abs((out.sums[a]||0)-exp[a])<0.005,a+': '+out.sums[a]+' ≠ '+exp[a]))});
t('Integritätsprüfungen und Audit-Kette sind intakt',()=>{assert.deepEqual(out.integ,[]);assert.ok(out.audit);assert.ok(Math.abs(out.stock-out.inv)<0.005)});
t('Neue Rechte und Sammlungen werden ergänzt',()=>{assert.ok(out.perms);assert.ok(out.cc)});
console.log(ok+' Migrationstests bestanden');

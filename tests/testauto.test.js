/* Führt alle Szenarien der Testautomation (app/js/testauto.js) ohne Browser aus */
const fs=require('fs'),path=require('path');
const store={};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const RDJ=f=>fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8');
const src=RDJ('skr03.js')+'\n'+RDJ('core.js')+'\n'+RDJ('fibu.js')+'\n'+RDJ('md.js')+'\n'+RDJ('rapid.js').replace("'use strict';",'').replace("if (typeof module !== 'undefined') module.exports = { };","")+'\n'+RDJ('docs.js').split('\n').filter(l=>l.startsWith('const esc')).join('\n')+'\n'+RDJ('testauto.js');
const body=`
loadState({demo:true}); const snap=JSON.stringify(S); const n0=S.audit.length;
if(process.env.MUTATE){ const _gl=glPost; let on=true; glPost=function(d,t,l,s,c){ return _gl(d,t,on?l.map(x=>x.c&&x.acc==='1200'?{...x,c:x.c+1}:x):l,s,c); }; globalThis.__m=()=>{on=true}; }
(async()=>{
  if(process.env.MUTATE){ /* nach dem Start der Testdaten */ }
  const run=await taRun(null,(i,n,r)=>console.log((r.st==='ok'?'✔':'✘'),r.id,r.name,r.st==='ok'?'':'→ '+r.msg));
  const same=JSON.stringify(S)===snap && !SANDBOX && S.audit.length===n0;
  console.log(same?'✔ echter Datenbestand unverändert':'✘ ECHTER DATENBESTAND VERÄNDERT');
  console.log(run.pass+' bestanden, '+run.fail+' fehlgeschlagen, '+run.ms+' ms ('+TA_TESTS.length+' Szenarien)');
  const sys=taSystemCheck(); sys.filter(c=>!c.ok).forEach(c=>console.log('✘ Systemprüfung',c.name,c.v));
  const html=taReportHtml(run,'test'); if(!/BESTANDEN/.test(html)) console.log('✘ Bericht');
  if(run.fail||!same||sys.some(c=>!c.ok)) process.exitCode=1;
})();`;
new Function('localStorage','sessionStorage','TextEncoder','require',src+'\n'+body)(ls,ls,TextEncoder,require);

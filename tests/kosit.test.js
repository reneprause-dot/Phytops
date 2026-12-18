/* Test gegen den ECHTEN KoSIT-Validator. Benötigt Java sowie validator.jar + config/ in einem Ordner (Pfad als Argument oder KOSIT_DIR). Ohne beides: übersprungen. */
const fs=require('fs'),path=require('path'),assert=require('assert'),k=require('../electron/kosit.js');
const dir=process.argv[2]||process.env.KOSIT_DIR||path.join(__dirname,'..','kosit');
if(!k.koInfo(dir).jar){console.log('KoSIT nicht vorhanden – Test übersprungen');process.exit(0)}
const out=process.argv[3]||'/tmp/einv';const rd=f=>fs.readFileSync(path.join(out,f));
const ensure=()=>{ // abgeleitete Testdateien selbst erzeugen (kein Python nötig)
 const pdf=rd('RE-00001_zugferd.pdf').toString('latin1');const m=/<\?xml[\s\S]*?<\/rsm:CrossIndustryInvoice>/.exec(pdf);
 if(m)fs.writeFileSync(path.join(out,'zugferd-embedded.xml'),Buffer.from(m[0],'latin1'));
 const x=rd('RE-00001_xrechnung.xml').toString('utf8').replace('<ram:GrandTotalAmount>','<ram:GrandTotalAmount>1').replace(/<ram:BuyerReference>[^<]*<\/ram:BuyerReference>/,'');
 fs.writeFileSync(path.join(out,'broken.xml'),x)};
ensure();
let ok=0;const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,e.message);process.exitCode=1}};
(async()=>{
 for(const [f,sc] of [['RE-00001_xrechnung.xml','XRechnung (CII)'],['RE-00001_xrechnung-ubl.xml','XRechnung (UBL Invoice)']])
  await T('KoSIT akzeptiert '+f,async()=>{const r=await k.validate(dir,f,rd(f));assert(r.ran&&r.ok,JSON.stringify(r.messages.filter(m=>m.level==='error')));assert(r.scenario.includes(sc),r.scenario)});
 for(const f of ['CN_GS-00001_xrechnung.xml','CN_GS-00001_xrechnung-ubl.xml'])
  await T('KoSIT akzeptiert Gutschrift (381) '+f,async()=>{if(!fs.existsSync(path.join(out,f)))return;const r=await k.validate(dir,f,rd(f));assert(r.ran&&r.ok,JSON.stringify(r.messages.filter(m=>m.level==='error')))});
 await T('KoSIT akzeptiert eingebettetes ZUGFeRD-XML (EN16931)',async()=>{const r=await k.validate(dir,'z.xml',rd('zugferd-embedded.xml'));assert(r.ran&&r.ok&&/EN16931 \(CII\)/.test(r.scenario),JSON.stringify(r.messages))});
 await T('KoSIT lehnt fehlerhafte Rechnung ab und nennt Regeln',async()=>{const r=await k.validate(dir,'b.xml',rd('broken.xml'));assert(r.ran&&!r.ok);const c=r.messages.map(m=>m.code);['BR-CO-15','BR-DE-15'].forEach(x=>assert(c.includes(x),c.join()))});
 console.log(ok+' KoSIT-Tests bestanden');
})();

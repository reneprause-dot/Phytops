/* E-Rechnung: Dateien für alle Formate erzeugen und auf Struktur/Summen prüfen */
const fs=require('fs'),path=require('path'),assert=require('assert');
const store={};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const rd=f=>fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8').replace(/if \(typeof module !== 'undefined'\)[^\n]*/,'');
const out=process.argv[2]||'/tmp/einv';fs.mkdirSync(out,{recursive:true});
const body=`
let ok=0,bad=0;const T=(n,f)=>{try{f();ok++;console.log('✔',n)}catch(e){bad++;console.log('✘',n,'→',e.message.split('\\n')[0])}};
const throws=(f,re)=>{let e;try{f()}catch(x){e=x}assert(e&&re.test(e.message),'erwartet '+re+' war '+(e&&e.message))};
loadState({demo:true});CUR='u_admin';
const si=S.si[0];
CUR='u_ek';saveMD('hsCodes',{code:'12119086',name:'Testposition'});{const it0=S.items.find(i=>i.id===si.lines[0].itemId);saveItem(Object.assign({},it0,{id:it0.id,gtin:'4006381333931',hsCode:'12119086',origin:'PT'}));}CUR='u_admin';
T('Vor Einrichtung: Erzeugung gesperrt, Fehlertext nennt Einrichtung',()=>{throws(()=>einvFiles(si,'xrechnung-cii','download'),/nicht eingerichtet/)});
CUR='u_admin';saveEinvCfg({enabled:true,contactName:'Erika Muster',contactPhone:'+49 211 123456',contactEmail:'buchhaltung@phytops.example',endpointScheme:'EM',endpointId:'rechnung@phytops.example',peppolScheme:'9930',peppolId:'DE123456789',regNo:'HRB 12345 Düsseldorf',paymentCode:'58',exemptDE:'Steuerfrei',exemptEU:'Steuerfreie innergemeinschaftliche Lieferung',exportReason:'Steuerfreie Ausfuhr',defaultFormat:'xrechnung-cii',defaultTransport:'mail-xml'});
saveSettings(Object.assign(JSON.parse(JSON.stringify(S.settings)),{co:Object.assign({},S.settings.co,{iban:'DE89 3704 0044 0532 0130 00',bic:'COBADEFFXXX',taxNo:'103/5700/0000'})}));
const cust=S.partners.find(p=>p.id===si.customerId);
T('Fehlende Kundendaten (Leitweg-ID) werden für XRechnung gemeldet, für ZUGFeRD nicht',()=>{const a=einvCheck(si,'xrechnung-cii');assert(a.errors.some(e=>/Leitweg|Käuferreferenz/.test(e)),a.errors.join('|'));const z=einvCheck(si,'zugferd');assert(!z.errors.some(e=>/Leitweg/.test(e)),z.errors.join('|'))});
CUR='u_fb';savePartner(Object.assign({},cust,{id:cust.id,buyerRef:'04011000-1234512345-06',einvEmail:'rechnung@apotheke-am-dom.example',endpointScheme:'EM',iban:'',phone:'0221 111'}));
const R={};
for(const f of EINV_FORMATS){T('Dateien '+f.id+' erzeugt',()=>{const fl=einvFiles(si,f.id,f.id==='zugferd'?'mail-pdf':'mail-xml-pdf');assert(fl.length>=1);R[f.id]=fl;fl.forEach(x=>require('fs').writeFileSync(OUT+'/'+x.name,x.bytes))});}
T('Summenregeln nach EN 16931',()=>{const d=einvData(si);assert.equal(+(d.lines.reduce((a,l)=>a+l.net,0)).toFixed(2),d.net);assert.equal(+(d.net+d.tax).toFixed(2),d.gross);assert.equal(d.gross,si.gross)});
T('Steuerkategorien: DE 0 % = E, EU mit USt-ID = K, Drittland = G',()=>{const s2=JSON.parse(JSON.stringify(si));s2.lines.forEach(l=>l.vat=0);const c=S.partners.find(p=>p.id===s2.customerId);const o=c.country;const mk=(co,v)=>{c.country=co;c.vatId=v;return einvData(s2).groups[0].cat};assert.equal(mk('DE','DE1'),'E');assert.equal(mk('FR','FR123'),'K');assert.equal(mk('CH',''),'G');c.country=o});
T('IBAN-Prüfsumme',()=>{assert(ibanOK('DE89 3704 0044 0532 0130 00'));assert(!ibanOK('DE89 3704 0044 0532 0130 01'))});
T('Einheiten',()=>{assert.equal(unitCode('g'),'GRM');assert.equal(unitCode('Stk'),'C62')});
T('E-Rechnung-Aufzeichnung & Audit',()=>{recordEinv(si.id,{action:'erzeugt',format:'zugferd',formatName:'ZUGFeRD',files:['x.pdf'],transport:'download'});assert(S.si[0].einv.length===1);assert(verifyAudit().ok)});
T('Berechtigung si.einvoice nur Fibu, nicht Einkauf',()=>{CUR='u_ek';throws(()=>recordEinv(si.id,{action:'x',formatName:'x',files:[]}),/Berechtigung|nicht berechtigt|Recht/i)});
T('E-Gutschrift (Typ 381) mit Bezug auf Rechnung; Peppol gesperrt',()=>{CUR='u_fb';const id=createCN({kind:'D',docId:si.id,lines:[{soLineId:si.lines[0].soLineId,qty:1}],reason:'Preisnachlass'});const cn=g('cn',id);const d=einvData(cn);assert.equal(d.type,'381');assert.equal(d.precNo,si.no);
  assert(einvCheck(cn,'peppol').errors.some(e=>/CreditNote/.test(e)));
  for(const f of ['xrechnung-cii','xrechnung-ubl','zugferd']){const fl=einvFiles(cn,f,f==='zugferd'?'mail-pdf':'mail-xml');fl.forEach(x=>{if(/\.xml$/.test(x.name))require('fs').writeFileSync(OUT+'/CN_'+x.name,Buffer.from(x.bytes))});const xml=fl.find(x=>/\.xml$/.test(x.name));if(xml){const t=Buffer.from(xml.bytes).toString('utf8');assert(/381/.test(t));assert(t.includes(si.no))}}});
console.log(ok+' bestanden, '+bad+' fehlgeschlagen');if(bad)process.exitCode=1;
`;
new Function('localStorage','sessionStorage','require','OUT','assert','TextEncoder',rd('skr03.js')+'\n'+rd('core.js')+'\n'+rd('fibu.js')+'\n'+rd('md.js')+'\n'+rd('einvoice.js')+'\n'+body)(ls,ls,require,out,assert,TextEncoder);

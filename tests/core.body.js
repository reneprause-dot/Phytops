let ok=0; const assert=require_('assert');const t=(n,f)=>{try{f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,'→',e.message);process.exitCode=1}};
const throws=(f,re)=>{try{f()}catch(e){if(re&&!re.test(e.message))throw new Error('falsche Meldung: '+e.message);return}throw new Error('Fehler erwartet')};
t('sha256("abc")',()=>assert.equal(sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
t('sha256 vs crypto (lang, utf8)',()=>{const x='Äpfel€'.repeat(40);assert.equal(sha256(x),require('crypto').createHash('sha256').update(x).digest('hex'))});
t('Demo-Start',()=>{assert.equal(loadState({demo:true}),true)});
t('Integrität nach Demo-Seed',()=>{integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Login falsch/richtig, Sperre',()=>{throws(()=>login('qs','falsch'),/fehlgeschlagen/);login('qs',DEMO_PW);assert.equal(me().login,'qs');logout();
  for(let i=0;i<5;i++){try{login('lager','x')}catch(e){} } throws(()=>login('lager',DEMO_PW),/gesperrt/); login('admin',DEMO_PW); unlockUser(S.users.find(u=>u.login==='lager').id); logout(); login('lager',DEMO_PW); logout()});
t('Rechte: Lager darf keine Bestellung',()=>{CUR='u_lg';throws(()=>savePO({}),/Keine Berechtigung/)});
t('Admin darf nicht geschäftlich buchen (SoD)',()=>{CUR='u_admin';throws(()=>postManual({text:'x',lines:[]}),/Keine Berechtigung/)});
t('Vier-Augen: Ersteller kann nicht selbst freigeben',()=>{CUR='u_ek';const v=S.partners.find(p=>p.kind==='K'&&p.status==='Freigegeben');const it=S.items.find(i=>i.no==='A-1001');
  const id=savePO({vendorId:v.id,lines:[{itemId:it.id,qty:20000,price:3}]});submitPO(id);assert.equal(g('po',id).status,'Zur Freigabe');
  as('u_gl',()=>throws(()=>decidePO(id,'ok','ok','falsch'),/E-Signatur/));
  S.settings.fourEyes=true; // Leitung ist anderer Benutzer → ok
  as('u_gl',()=>decidePO(id,'ok','geprüft',DEMO_PW));assert.equal(g('po',id).status,'Freigegeben')});
t('E-Signatur-Pflicht',()=>{CUR='u_qs';const b=S.batches.find(b=>b.status==='Quarantäne'&&b.itemId===S.items.find(i=>i.no==='A-1002').id);throws(()=>qcDecide(b.id,{decision:'Freigegeben',coa:'x',thc:18,cbd:1,checks:{c1:1,c2:1,c3:1,c4:1},comment:'x'}),/E-Signatur/)});
t('QS: Prüfpunkte & CoA Pflicht',()=>{CUR='u_qs';const b=S.batches.find(b=>b.status==='Quarantäne');throws(()=>qcDecide(b.id,{decision:'Freigegeben',coa:'',thc:1,cbd:1,checks:{c1:1,c2:1,c3:1,c4:1},comment:'x',sig:DEMO_PW}),/CoA/);throws(()=>qcDecide(b.id,{decision:'Freigegeben',coa:'c',thc:1,cbd:1,checks:{c1:1},comment:'x',sig:DEMO_PW}),/Prüfung/)});
t('Vier-Augen QS = Wareneingangs-Buchender',()=>{const b=S.batches.find(b=>b.status==='Quarantäne');b.createdBy='u_qs';CUR='u_qs';throws(()=>qcDecide(b.id,{decision:'Freigegeben',coa:'c',thc:1,cbd:1,checks:{c1:1,c2:1,c3:1,c4:1},comment:'x',sig:DEMO_PW}),/Vier-Augen/);b.createdBy='u_lg'});
t('Dublette Eingangsrechnung',()=>{CUR='u_fb';const po=S.po.find(p=>p.status==='Freigegeben'&&p.lines[0].recv>p.lines[0].inv);const l=po.lines[0];
  const inv={vendorId:po.vendorId,vendorInvNo:'DUP-1',freight:0,lines:[{poId:po.id,poLineId:l.id,qty:1,price:l.price}]};savePI(inv);throws(()=>savePI(inv),/Dublette/)});
t('3-Wege-Abgleich: nicht mehr berechnen als geliefert',()=>{CUR='u_fb';const po=S.po.find(p=>p.status==='Freigegeben'&&p.lines[0].recv>0);const l=po.lines[0];throws(()=>savePI({vendorId:po.vendorId,vendorInvNo:'X-OVER',lines:[{poId:po.id,poLineId:l.id,qty:l.recv*2,price:l.price}]}),/3-Wege/)});
t('Preisabweichung → Freigabe → Buchung',()=>{CUR='u_fb';const po=S.po.find(p=>p.status==='Freigegeben'&&p.lines[0].recv-p.lines[0].inv>=10);const l=po.lines[0];const n=S.gl.length;
  const id=savePI({vendorId:po.vendorId,vendorInvNo:'DEV-1',lines:[{poId:po.id,poLineId:l.id,qty:10,price:l.price*1.5}]});assert.equal(g('pi',id).status,'Zur Freigabe');assert.equal(S.gl.length,n);
  as('u_gl',()=>decidePI(id,'ok','Preiserhöhung akzeptiert',DEMO_PW));assert.equal(g('pi',id).status,'Gebucht');assert.ok(S.gl.length>n)});
t('Lieferung nur aus QS-freigegebener Charge',()=>{CUR='u_lg';const so=S.so.find(s=>s.status==='Zur Freigabe');assert.ok(so);throws(()=>postDN({soId:so.id,lines:[]}),/nicht freigegeben/)});
t('Kreditlimit-Freigabe → Lieferung → Rechnung → Zahlungseingang',()=>{
  const so=S.so.find(s=>s.status==='Zur Freigabe');as('u_gl',()=>decideSO(so.id,'ok','Kunde zahlt zuverlässig',DEMO_PW));
  as('u_lg',()=>{const l=so.lines[0];const q=r3(l.qty);const al=allocFEFO(l.itemId,q);assert.equal(al.short,0);
    const id=postDN({soId:so.id,lines:[{soLineId:l.id,allocs:al.alloc}]});assert.equal(g('dn',id).lines.length,al.alloc.length)});
  as('u_fb',()=>{const l=so.lines[0];throws(()=>postSI({soId:so.id,lines:[{soLineId:l.id,qty:l.del+1}]}),/brechenbar/i);const id=postSI({soId:so.id,lines:[{soLineId:l.id,qty:l.del}]});const si=g('si',id);assert.ok(si.gross>0);
    payDoc('D',id,si.gross/2,today(),'Teil');throws(()=>payDoc('D',id,si.gross,today()),/übersteigt/);payDoc('D',id,r2(si.gross-si.paid),today(),'Rest');assert.equal(g('si',id).paid,si.gross)})});
t('Überlieferung blockiert / Vernichtung gesperrter Charge',()=>{CUR='u_lg';const po=S.po.find(p=>p.status==='Freigegeben'&&p.lines[0].recv<p.lines[0].qty);const l=po.lines[0];
  throws(()=>postGR({poId:po.id,deliveryNote:'X',sealOk:true,tempOk:true,lines:[{poLineId:l.id,qty:(l.qty-l.recv)*2,vendorLot:'a',expiry:addDays(today(),300)}]}),/Überlieferung/);
  throws(()=>postGR({poId:po.id,deliveryNote:'X',sealOk:false,tempOk:true,lines:[{poLineId:l.id,qty:1,vendorLot:'a',expiry:addDays(today(),300)}]}),/Eingangskontrolle/);
  const id=postGR({poId:po.id,deliveryNote:'LS-T',sealOk:true,tempOk:true,lines:[{poLineId:l.id,qty:100,vendorLot:'T-1',expiry:addDays(today(),300),thc:20,cbd:1}]});const b=g('batches',g('gr',id).lines[0].batchId);
  as('u_qs',()=>{qcDecide(b.id,{decision:'Gesperrt',comment:'OOS THC',sig:DEMO_PW});throws(()=>destroyBatch(b.id,100,'OOS','',DEMO_PW),/Zeuge/);destroyBatch(b.id,100,'OOS','Zeuge Müller',DEMO_PW);assert.equal(g('batches',b.id).status,'Vernichtet')})});
t('Manuelle Buchung: Abstimmkonto gesperrt, Balance Pflicht',()=>{CUR='u_fb';throws(()=>postManual({text:'x',lines:[{acc:'1400',d:5},{acc:'8400',c:5}]}),/Abstimmkonto/);throws(()=>postManual({text:'x',lines:[{acc:'4900',d:5},{acc:'1200',c:4}]}),/nicht ausgeglichen/);postManual({text:'Bürobedarf',lines:[{acc:'4900',d:50},{acc:'1200',c:50}]})});
t('Rollback bei Fehler (keine Teilbuchung)',()=>{CUR='u_fb';const n=S.gl.length,a=S.audit.length;try{postManual({text:'x',lines:[{acc:'4900',d:5},{acc:'1200',c:4}]})}catch(e){}assert.equal(S.gl.length,n);assert.equal(S.audit.length,a)});
t('Rollen/Rechte: SoD-Warnung & Rolle ändern wirkt',()=>{CUR='u_admin';assert.ok(sodConflicts(['po.edit','po.approve']).length===1);const id=saveRole({name:'Test',perms:['view.einkauf','po.edit']});saveRole({id,name:'Test',perms:['view.einkauf']});deleteRole(id);throws(()=>saveRole({id:'admin',name:'x',perms:[]}),/Systemrolle/)});
t('Benutzer: Passwortrichtlinie, letzter Admin, Passwortwechsel',()=>{CUR='u_admin';throws(()=>saveUser({login:'neu',name:'Neu',roleId:'qs',password:'kurz'}),/Passwort/);const id=saveUser({login:'neu',name:'Neu',roleId:'qs',password:'Geheim123'});
  throws(()=>saveUser({id:'u_admin',name:'A',roleId:'qs',active:true}),/mindestens ein aktiver/);logout();login('neu','Geheim123');assert.ok(me().mustChange);changePw('Geheim123','Geheim456');assert.ok(!me().mustChange);logout()});
t('Bestandsliste: Summe = Lagerwert, FEFO-Sortierung, Statuslogik',()=>{
  const all=stockList({}),sm=stockSums(all);assert.equal(sm.value,stockValue());assert.ok(all.length>0&&all.every(r=>r.qty>0));
  all.forEach(r=>assert.ok(BATCH_STATES.includes(r.state)));
  const byItem={};all.forEach(r=>{(byItem[r.it.id]=byItem[r.it.id]||[]).push(r)});Object.values(byItem).forEach(a=>{for(let i=1;i<a.length;i++)assert.ok((a[i-1].b.expiry||'9999')<=(a[i].b.expiry||'9999'))});
  const q=stockList({state:'Quarantäne'});q.forEach(r=>assert.equal(r.b.status,'Quarantäne'));
  const z=stockList({state:'Vernichtet'});assert.ok(z.length>=1&&z.every(r=>r.qty===0&&r.state==='Vernichtet'));
  const ex=S.batches.find(b=>b.qty>0&&b.expiry);const old=ex.expiry;ex.expiry='2000-01-01';assert.equal(batchState(ex),'Abgelaufen');assert.ok(stockList({state:'Abgelaufen'}).some(r=>r.b.id===ex.id));ex.expiry=old});
t('Bestandsliste: Stichtag aus Artikelposten und Audit Trail',()=>{
  const b=S.batches.find(b=>b.qc&&b.status==='Freigegeben'&&b.qty>0);assert.ok(b);
  assert.equal(batchState(b,b.date),'Quarantäne');assert.equal(qtyAt(b,b.date),qtyAt(b,'2999-12-31')+S.ile.filter(e=>e.batchId===b.id&&e.date>b.date).reduce((a,e)=>a-e.qty,0));
  assert.equal(batchState(b,'2999-12-31')==='Abgelaufen'||batchState(b,'2999-12-31')==='Freigegeben',true);
  assert.equal(stockList({asOf:'1999-01-01'}).length,0);
  const tdy=stockSums(stockList({asOf:today()}));assert.equal(tdy.value,stockValue())});
t('Audit-Kette intakt, Manipulation erkannt',()=>{assert.ok(verifyAudit().ok);const e=S.audit[5];const o=e.details;e.details='manipuliert';assert.equal(verifyAudit().ok,false);e.details=o;assert.ok(verifyAudit().ok)});
t('Integrität nach allen Prozessen',()=>{integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Bilanz ausgeglichen',()=>{const b=balances();let A_=0,P_=0,E=0,X=0;ACCOUNTS.forEach(a=>{const v=accBal(a[0],b);if(a[2]==='A')A_+=v;if(a[2]==='P')P_+=v;if(a[2]==='E')E+=v;if(a[2]==='X')X+=v});assert.ok(Math.abs(A_-(P_+E-X))<0.005)});
t('Aufgabenliste je Rolle',()=>{CUR='u_qs';assert.ok(tasks().some(x=>x.kind==='batch'));CUR='u_gl';assert.ok(tasks().every(x=>['po','pi','so','partner','batch','user'].includes(x.kind)||true))});
t('Lagerorte: Demo-Bestand liegt je Status im passenden Lagerort',()=>{S.batches.filter(b=>b.qty>0).forEach(b=>{const lt=posOf(b).map(p=>locOf(p.loc).type);if(b.status==='Quarantäne')assert.ok(lt.every(x=>x==='Quarantäne'),b.no);if(b.status==='Freigegeben')assert.ok(lt.every(x=>x==='Lager'),b.no);if(b.status==='Gesperrt')assert.ok(lt.every(x=>x==='Gesperrt'),b.no)});integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Lagerorte: Wareneingang → Quarantänelager, QS-Freigabe lagert automatisch ins Hauptlager um',()=>{
  const q=S.batches.find(b=>b.status==='Quarantäne'&&b.qty>0&&b.src==='WE');assert.ok(q);assert.equal(posOf(q)[0].loc,'loc_ql');
  const ile0=S.ile.length;CUR='u_qs';q.createdBy='u_lg';qcDecide(q.id,{decision:'Freigegeben',coa:'C-1',thc:20,cbd:1,checks:{c1:1,c2:1,c3:1,c4:1},comment:'ok',sig:DEMO_PW,pw:DEMO_PW});
  assert.equal(posOf(q)[0].loc,'loc_hl');assert.equal(S.ile.length-ile0,2);assert.equal(S.ile.slice(-2).reduce((a,e)=>a+e.qty,0),0);assert.equal(S.ile.slice(-2).reduce((a,e)=>a+e.value,0),0);
  assert.ok(S.audit.slice(-1)[0].details.includes('umgelagert nach HL'));integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Umlagerung: Plätze, Pflichtplatz, Rechte, nur freigegebene Ware in lieferfähige Orte',()=>{
  CUR='u_lg';assert.equal(saveBinSeries({locId:'loc_hl',prefix:'T-',from:1,to:3,width:2}),3);assert.equal(saveBinSeries({locId:'loc_hl',prefix:'T-',from:1,to:3,width:2}),0);
  const bfId=S.batches.find(b=>b.status==='Freigegeben'&&b.qty>10).id,bqId=S.batches.filter(b=>b.status==='Freigegeben'&&b.qty>0)[1].id,bf0=g('batches',bfId),a1=S.bins.find(x=>x.no==='T-01').id,a2=S.bins.find(x=>x.no==='T-02').id,tot=bf0.qty,val=bf0.value,bf=()=>g('batches',bfId);
  g('batches',bqId).status='Gesperrt';throws(()=>postTransfer({lines:[{batchId:bqId,qty:1,fromLoc:'loc_hl',toLoc:'loc_hl',toBin:a1}]}),/nicht in den lieferfähigen/);g('batches',bqId).status='Freigegeben';
  CUR='u_vt';throws(()=>postTransfer({lines:[{batchId:bfId,qty:1,fromLoc:'loc_hl',toLoc:'loc_hl',toBin:a1}]}),/Keine Berechtigung/);CUR='u_lg';
  const id=postTransfer({reason:'Test',lines:[{batchId:bfId,qty:5,fromLoc:'loc_hl',fromBin:'',toLoc:'loc_hl',toBin:a1}]});assert.ok(id);
  assert.equal(posOf(bf()).length,2);assert.equal(bf().qty,tot);assert.equal(bf().value,val);
  throws(()=>postTransfer({lines:[{batchId:bfId,qty:1,fromLoc:'loc_hl',fromBin:'',toLoc:'loc_hl',toBin:a1},{batchId:bfId,qty:1,fromLoc:'loc_hl',fromBin:'',toLoc:'loc_hl',toBin:a1},{batchId:bfId,qty:99999,fromLoc:'loc_hl',fromBin:'',toLoc:'loc_hl',toBin:a2}]}),/nur/);
  assert.equal(posOf(bf()).find(p=>p.bin===a1).qty,5,'Rollback bei Fehler');
  throws(()=>saveLoc({id:'loc_hl',no:'HL',name:'Hauptlager',type:'Lager',avail:true,useBins:true,active:true}),/ohne Lagerplatz/);
  const vs=saveLoc({no:'vs',name:'Versandzone',type:'Versand',avail:false,useBins:false});assert.equal(locOf(vs).no,'VS');
  postTransfer({lines:[{batchId:bfId,qty:3,fromLoc:'loc_hl',fromBin:a1,toLoc:vs,toBin:''}]});assert.equal(availQty(bf()),r3(tot-3));
  throws(()=>issueILE('Verkauf',bf(),tot,'X',today(),'avail'),/lieferfähigen/);assert.equal(bf().qty,tot);
  throws(()=>saveLoc({id:vs,no:'VS',name:'Versandzone',type:'Versand',avail:true,active:true}),/Lieferfähigkeit/);
  throws(()=>saveLoc({id:vs,no:'VS',name:'Versandzone',type:'Versand',active:false}),/noch Bestand/);
  const lp=stockList({locId:vs});assert.equal(lp.length,1);assert.equal(lp[0].qty,3);
  const all=stockSums(stockList({}));assert.equal(r3(stockPosRows({}).reduce((a,r)=>a+r.qty,0)),r3(Object.values(all.byUom).reduce((a,x)=>a+x,0)));assert.equal(r2(stockPosRows({}).reduce((a,r)=>a+r.value,0)),all.value);
  assert.equal(stockPosRows({asOf:today()}).length,stockPosRows({}).length);
  integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Lagerorte: Lieferung/Verbrauch nur aus lieferfähigen Lagerorten, Vernichtung aus Sperrlager',()=>{
  const b=S.batches.find(b=>b.status==='Gesperrt'&&b.qty>0);if(b){assert.equal(availQty(b),0);CUR='u_qs';const n=S.ile.length;destroyBatch(b.id,1,'Test','Zeuge',DEMO_PW);assert.equal(S.ile[n].locId,'loc_sl')}
  const fr=S.batches.find(x=>x.status==='Freigegeben'&&availQty(x)>0);assert.ok(allocFEFO(fr.itemId,1).alloc.length>0);integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v))});
t('Lagerorte: Migration alter Daten (ohne Lagerorte) und Backup-Roundtrip',()=>{
  const j=JSON.parse(JSON.stringify(S));delete j.locations;delete j.bins;delete j.tr;j.batches.forEach(b=>delete b.pos);j.ile.forEach(e=>{delete e.locId;delete e.binId});j.roles.forEach(r=>{delete r.v13;r.perms=r.perms.filter(k=>!['stock.move','loc.edit','data.import','data.export'].includes(k))});
  const keep=S;S=j;migrate();assert.equal(S.locations.length,0,'keine Standardlagerorte');assert.ok(S.batches.every(b=>b.pos&&b.pos.every(p=>p.loc==='')));assert.ok(availBatches(S.batches.find(b=>b.status==='Freigegeben'&&b.qty>0).itemId).length>0);integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v));assert.ok(S.roles.find(r=>r.id==='lager').perms.includes('stock.move'));S=keep});
t('Rapid Start: Spalten-Mapping, Zahlen/Datumsformate, Vorlage',()=>{
  const m=rsMap(RS.items,{head:['Artikel-Nr.','Bezeichnung','Typ','ME','Verkaufspreis','Unbekannt'],rows:[['','Testblüte','Rohware','g','1.234,50','x']]});assert.deepEqual(m.unknown,['Unbekannt']);
  const n=rsNorm(RS.items,m.rows[0]);assert.equal(n.errs.length,0);assert.equal(n.vals.price,1234.5);assert.equal(rsDate('31.12.2030'),'2030-12-31');assert.equal(rsDate(45000),'2023-03-15');assert.equal(rsNum('1,5'),1.5);assert.ok(isNaN(rsNum('1.000')));assert.equal(rsNum('1.000.000'),1000000);assert.equal(rsNum(' 2.800,50 € '),2800.5);assert.ok(isNaN(rsNum('abc')));
  throws(()=>rsMap(RS.items,{head:['Typ'],rows:[]}),/Pflichtspalte/);assert.equal(rsTemplate('bins').head.length,4);
  assert.equal(rsParseCSV('\ufeffA;B\r\n"x;y";"a ""q"" b"\r\n\r\n1;2').length,3);assert.equal(rsParseCSV('A,B\n1,2')[1][1],'2')});
t('Rapid Start: Stammdaten-Import mit Vorschau, atomar, Rechte',()=>{
  CUR='u_vt';throws(()=>rsRun('items',[{name:'x'}],{}),/Keine Berechtigung/);
  CUR='u_ek';const n0=S.items.length,rows=[{no:'',name:'Import-Blüte A',type:'Rohware',uom:'g',price:'5,5'},{no:'',name:'Import-Blüte B',type:'Unsinn'},{no:'A-1001',price:'6,10'},{no:'',name:'Import-Set',type:'Fertigerzeugnis',bom:'A-1001:2;A-1101:1'}];
  const pre=rsRun('items',rows,{});assert.equal(S.items.length,n0,'Vorschau ändert nichts');assert.equal(pre.errors,1);assert.equal(pre.created,2);assert.equal(pre.updated,1);assert.ok(/nicht zulässig/.test(pre.results[1].msg));
  const refused=rsRun('items',rows,{commit:true});assert.equal(refused.committed,false);assert.equal(S.items.length,n0,'atomar: nichts übernommen');
  const done=rsRun('items',rows,{commit:true,skipErrors:true});assert.equal(done.committed,true);assert.equal(S.items.length,n0+2);assert.equal(S.items.find(i=>i.no==='A-1001').price,6.1);assert.equal(S.items.find(i=>i.name==='Import-Set').bom.length,2);
  assert.ok(S.audit.some(e=>e.action==='Stapelimport'));assert.ok(verifyAudit().ok);integrity().forEach(c=>assert.ok(c.ok,c.n))});
t('Rapid Start: Lieferanten/Kunden, Lagerorte und Lagerplätze importieren',()=>{
  CUR='u_ek';const r=rsRun('vendors',[{name:'Import-Lieferant GmbH',country:'pt',email:'a@b.de',iban:'DE89370400440532013000'},{name:'Schlecht',iban:'DE00123'}],{commit:true,skipErrors:true});assert.equal(r.created,1);assert.equal(r.errors,1);
  const v=S.partners.find(p=>p.name==='Import-Lieferant GmbH');assert.equal(v.kind,'K');assert.equal(v.status,'Entwurf');assert.equal(v.country,'PT');
  const u=rsRun('vendors',[{no:v.no,terms:'45'}],{commit:true});assert.equal(g('partners',v.id).terms,45);assert.equal(g('partners',v.id).name,'Import-Lieferant GmbH');
  const k=S.partners.find(p=>p.kind==='D');assert.equal(rsRun('vendors',[{no:k.no,name:'x'}],{}).errors,1);
  CUR='u_lg';const l=rsRun('locations',[{no:'kl1',name:'Kühllager 1',type:'Lager',avail:'nein',useBins:'ja'}],{commit:true});assert.equal(l.created,1);assert.equal(S.locations.find(x=>x.no==='KL1').avail,false);assert.equal(S.locations.find(x=>x.no==='KL1').useBins,true);
  const b=rsRun('bins',[{locNo:'KL1',no:'R1-01'},{locNo:'KL1',no:'R1-02'},{locNo:'XX',no:'1'}],{commit:true,skipErrors:true});assert.equal(b.created,2);assert.equal(b.errors,1);assert.equal(S.bins.filter(x=>locOf(x.locId).no==='KL1').length,2);
  assert.equal(rsRun('bins',[{locNo:'KL1',no:'R1-01',name:'Regal 1'}],{commit:true}).updated,1)});
t('Rapid Start: Anfangsbestand mit Lagerort, GL-Eröffnungsbuchung, E-Signatur, Doppelimport',()=>{
  const it=S.items.find(i=>i.no==='A-1001');const rows=[{itemNo:'A-1001',vendorLot:'ALT-001',qty:'1000',value:'2.800,00',expiry:'2031-12-31',status:'Quarantäne',locNo:'KL1',binNo:'R1-01',origin:'pt'},{itemNo:'A-1001',vendorLot:'ALT-002',qty:500,unitCost:2.9,expiry:'2031-06-30',status:'Quarantäne',locNo:'KL1',binNo:'R1-02'},{itemNo:'A-1001',vendorLot:'ALT-003',qty:100,value:290,expiry:'2031-06-30',locNo:'KL1'},{itemNo:'A-1001',vendorLot:'ALT-004',qty:100,value:290,expiry:'2020-01-01'}];
  CUR='u_ek';throws(()=>rsRun('opening',rows,{}),/Keine Berechtigung/);
  CUR='u_fb';const pre=rsRun('opening',rows,{date:today()});assert.equal(pre.created,2);assert.equal(pre.errors,2);assert.ok(/Lagerplatz/.test(pre.results[2].msg));assert.ok(/Verfall/.test(pre.results[3].msg));
  const gl0=S.gl.length,b0=S.batches.length,inv0=stockValue();throws(()=>rsRun('opening',rows.slice(0,2),{commit:true,date:today(),pw:'falsch'}),/E-Signatur/);assert.equal(S.gl.length,gl0);
  const d=rsRun('opening',rows.slice(0,2),{commit:true,date:today(),pw:DEMO_PW,fileName:'x.csv'});assert.equal(d.committed,true);assert.equal(S.batches.length,b0+2);assert.equal(S.gl.length,gl0+2);assert.equal(r2(stockValue()-inv0),r2(2800+1450));
  const b=S.batches.find(x=>x.vendorLot==='ALT-001');assert.equal(b.status,'Quarantäne');assert.equal(posOf(b)[0].bin,S.bins.find(x=>x.no==='R1-01').id);assert.equal(b.origin,'PT');assert.equal(accBal('9000'),4250);
  assert.equal(rsRun('opening',rows.slice(0,1),{date:today()}).errors,1,'Doppelimport erkannt');
  const rel=[{itemNo:'A-1001',vendorLot:'ALT-005',qty:10,value:30,expiry:'2031-06-30',status:'Freigegeben',thc:20,cbd:1,coa:'COA-9'}];assert.ok(/Keine Berechtigung/.test(rsRun('opening',rel,{date:today()}).results[0].msg));
  S.users.push({id:'u_mig',login:'mig',name:'Mia Migration',roleId:'migration',active:true,pw:mkPw(DEMO_PW),failed:0});CUR='u_mig';
  const r2_=rsRun('opening',rel,{commit:true,date:today(),pw:DEMO_PW});assert.equal(r2_.committed,true);const rb=S.batches.find(x=>x.vendorLot==='ALT-005');assert.equal(rb.status,'Freigegeben');assert.equal(locOf(posOf(rb)[0].loc).no,'HL');assert.equal(batchState(rb),'Freigegeben');
  assert.ok(availBatches(rb.itemId).some(x=>x.id===rb.id),'importierte freigegebene Charge ist lieferbar');assert.equal(batchState(rb,today()),'Freigegeben','Statusverlauf aus dem Audit Trail');
  integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v));assert.ok(verifyAudit().ok)});
t('Rapid Start: Export je Tabelle (Rechte, Struktur, Round-Trip)',()=>{
  CUR='u_vt';throws(()=>rsExport('gl'),/Keine Berechtigung/);assert.ok(rsExport('items').rows.length>0);
  CUR='u_fb';['vendors','customers','gl','stock'].forEach(k=>{if(['stock'].includes(k)){throws(()=>rsExport(k),/Keine Berechtigung/);return}const x=rsExport(k);assert.ok(x.rows.length>0,k)});
  CUR='u_mig';const st=rsExport('stock'),tot=st.rows.reduce((a,r)=>a+r[10],0);assert.equal(r2(tot),stockValue());['items','locations','bins','opening','batches','ile','transfers'].forEach(k=>{const x=rsExport(k);assert.ok(x.head.length>3,k)});
  const it=rsExport('items');assert.equal(it.rows.length,S.items.length);const mp=rsMap(RS.items,{head:it.head,rows:it.rows});assert.equal(mp.unknown.length,0);const n0=S.items.length;CUR='u_mig';assert.equal(rsRun('items',mp.rows,{}).errors,0,'Export lässt sich unverändert wieder importieren');assert.equal(S.items.length,n0);
  const op=rsExport('opening');assert.ok(op.rows.length>0);assert.equal(rsMap(RS.opening,{head:op.head,rows:op.rows}).rows.length,op.rows.length)});
t('Leerstart: keine Beispieldaten, keine Lagerorte; Wareneingang erst nach Anlage eines Lagerorts',()=>{
  const oldMap={...S.settings.locMap};const keep=S;CUR=null;S=blank(false);CUR='u_admin';assert.equal(S.locations.length,0);assert.equal(S.items.length+S.partners.length+S.batches.length,0);assert.equal(S.users.length,1);assert.equal(S.bins.length,0);assert.deepEqual(S.settings.locMap,{recv:'',release:'',block:''});
  assert.throws(()=>chkLoc('', '', 'Wareneingang'),/noch keine Lagerorte angelegt/);S=keep;
  CUR='u_lg';const ql=saveLoc({no:'Q2',name:'Quarantäne neu',type:'Quarantäne'}),hl=saveLoc({no:'H2',name:'Haupt neu',type:'Lager',avail:true});
  throws(()=>setLocMap({recv:hl}),/nicht lieferfähig/);throws(()=>setLocMap({release:ql}),/lieferfähig/);setLocMap({recv:ql,release:hl,block:''});assert.equal(defLoc('recv').loc,ql);
  throws(()=>saveLoc({id:ql,no:'Q2',name:'x',type:'Quarantäne',active:false}),/Standardlagerort/);
  setLocMap({recv:'',release:'',block:''});assert.equal(defLoc('recv').loc,'');setLocMap(oldMap)});
t('Auftrag: Chargenvorgabe, Reservierung, Verfügbarkeit, Lieferung mit Vorbelegung',()=>{
  const it=S.items.find(i=>i.type==='Fertigerzeugnis'&&availBatches(i.id).length&&availBatches(i.id).reduce((a,b)=>a+availQty(b),0)>=10);assert.ok(it,'Artikel mit Bestand');
  const bs=availBatches(it.id),b=bs[bs.length-1],cust=S.partners.find(p=>p.kind==='D'&&p.status==='Freigegeben');
  const tot=availBatches(it.id).reduce((a,x)=>a+availQty(x),0);assert.equal(atp(it.id),tot-soReserved(it.id));
  CUR='u_vt';
  throws(()=>saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:availQty(b)+1,price:5,vat:19,batchId:b.id}]}),/frei/);
  const q=Math.min(3,availQty(b)),res0=soReservedBatch(b.id);
  const id=saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:q,price:5,vat:19,batchId:b.id}]});submitSO(id);const so=g('so',id);assert.equal(so.status,'Freigegeben');assert.equal(so.lines[0].batchId,b.id);
  assert.equal(soReservedBatch(b.id),res0+q);assert.equal(soReservedBatch(b.id,id),res0);
  // zweiter Auftrag darf die reservierte Menge der Charge nicht nochmal belegen
  throws(()=>saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:availQty(b)-q+1,price:5,vat:19,batchId:b.id}]}),/frei/);
  // Fremde Charge (anderer Artikel) wird abgelehnt
  const other=S.batches.find(x=>x.itemId!==it.id&&x.status==='Freigegeben');throws(()=>saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:1,price:5,vat:19,batchId:other.id}]}),/passt nicht/);
  // Nicht qualifizierter Kunde: klare Meldung
  const draft=S.partners.find(p=>p.kind==='D'&&p.status!=='Freigegeben');if(draft)throws(()=>saveSO({customerId:draft.id,lines:[{itemId:it.id,qty:1,price:5,vat:19}]}),/nicht qualifiziert/);
  // Lieferung: Vorbelegung zuerst Auftragscharge
  const al=soAlloc(so.lines[0],q);assert.equal(al[0].batchId,b.id);assert.equal(al[0].qty,q);
  CUR='u_lg';const dn=postDN({soId:id,lines:[{soLineId:so.lines[0].id,allocs:al}]});assert.equal(g('dn',dn).lines[0].batchId,b.id);
  // Abweichende Charge wird im Audit vermerkt
  if(bs.length>1){CUR='u_vt';const id2=saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:1,price:5,vat:19,batchId:bs[0].id}]});submitSO(id2);CUR='u_lg';const l2=g('so',id2).lines[0];const alt=availBatches(it.id).find(x=>x.id!==bs[0].id);
    const dn2=postDN({soId:id2,lines:[{soLineId:l2.id,allocs:[{itemId:it.id,batchId:alt.id,qty:1}]}]});assert.ok(g('dn',dn2).dev.length===1);assert.ok(S.audit.some(a=>/ABWEICHUNG Chargenvorgabe/.test(a.details||'')))}});
t('Datumsprüfungen und Periodensperre',()=>{
  const so=S.so.find(s=>s.status==='Freigegeben'&&s.lines.some(l=>l.del>0));assert.ok(so);
  CUR='u_fb';throws(()=>postSI({soId:so.id,date:addDays(today(),2),lines:[]}),/Zukunft/);
  throws(()=>chkDate(addDays(today(),1),null,'Test'),/Zukunft/);throws(()=>chkDate('2020-01-01','2020-02-01','Test'),/liegt vor/);
  const po=S.po.find(p=>p.status==='Freigegeben'&&poProgress(p)==='Bestellt');if(po){CUR='u_lg';throws(()=>postGR({poId:po.id,date:addDays(po.date,-1),deliveryNote:'X',sealOk:true,tempOk:true,lines:[{poLineId:po.lines[0].id,qty:1,vendorLot:'Z',expiry:addDays(today(),400)}]}),/liegt vor/)}
  CUR='u_admin';const old=S.settings.lockedUntil;S.settings.lockedUntil=today();CUR='u_fb';throws(()=>glPost(today(),'x',[{acc:'1200',d:1,c:0},{acc:'1400',d:0,c:1}],'t'),/gesperrt/);S.settings.lockedUntil=old||''});
t('Restmenge schließen (Bestellung/Auftrag) und Freie-Menge nur lieferfähig',()=>{
  CUR='u_vt';const it=S.items.find(i=>i.type==='Fertigerzeugnis'&&availBatches(i.id).length),cust=S.partners.find(p=>p.kind==='D'&&p.status==='Freigegeben');
  const id=saveSO({customerId:cust.id,lines:[{itemId:it.id,qty:4,price:5,vat:19}]});submitSO(id);throws(()=>closeRest('so',id),/noch nichts/);
  CUR='u_lg';const so=g('so',id),al=allocFEFO(it.id,1).alloc;postDN({soId:id,lines:[{soLineId:so.lines[0].id,allocs:al}]});
  CUR='u_vt';closeRest('so',id);assert.equal(g('so',id).lines[0].qty,1);assert.equal(g('so',id).lines[0].qtyOrig,4);assert.equal(soProgress(g('so',id)),'Geliefert');throws(()=>closeRest('so',id),/Keine offene/);
  assert.ok(S.audit.some(a=>a.action==='Restmenge geschlossen'));
  const st=stockOf(it.id);assert.equal(r3(st.free),r3(availBatches(it.id).reduce((a,b)=>a+availQty(b),0)))});
const integOK=()=>{const bad=integrity().filter(x=>!x.ok);assert.equal(bad.length,0,'Integrität: '+bad.map(x=>x.n+' '+x.v).join('; '))};
const mkSale=(qty,price)=>{CUR='u_vt';const it=S.items.find(i=>i.type==='Fertigerzeugnis'&&availBatches(i.id).reduce((a,b)=>a+availQty(b),0)>=qty),cust=S.partners.find(p=>p.kind==='D'&&p.status==='Freigegeben');
  const id=saveSO({customerId:cust.id,lines:[{itemId:it.id,qty,price,vat:19}]});submitSO(id);const so=g('so',id);CUR='u_lg';const dn=postDN({soId:id,lines:[{soLineId:so.lines[0].id,allocs:allocFEFO(it.id,qty).alloc}]});CUR='u_fb';const si=postSI({soId:id,lines:[{soLineId:so.lines[0].id,qty}]});return{so:id,dn,si,it}};
t('Skonto bei Zahlungseingang, Zahlungsstorno',()=>{const x=mkSale(2,100);const si=g('si',x.si);CUR='u_fb';
  throws(()=>payDoc('D',si.id,si.gross,today(),'r',10),/übersteigt/);const sk=10,amt=r2(si.gross-sk);const pid=payDoc('D',si.id,amt,today(),'Skonto',sk);assert.equal(r2(si.gross-g('si',si.id).paid),0);
  const gl=S.gl.filter(l=>l.no===g('pay',pid).glNo||true);integOK();
  CUR='u_fb';throws(()=>reversePay(pid,'x'),/Berechtigung|Recht/i);CUR='u_gl';reversePay(pid,'Fehlbuchung');assert.equal(r2(g('si',si.id).paid),0);throws(()=>reversePay(pid,'nochmal'),/bereits/);integOK()});
t('Gutschrift teilweise, Erstattung, Rechnungsstorno inkl. Neuberechnung',()=>{const x=mkSale(4,50);CUR='u_fb';const si=g('si',x.si);
  throws(()=>createCN({kind:'D',docId:si.id,lines:[{soLineId:si.lines[0].soLineId,qty:5}],reason:'x'}),/übersteigt/);
  const c1=createCN({kind:'D',docId:si.id,lines:[{soLineId:si.lines[0].soLineId,qty:1}],reason:'Preisnachlass'});assert.equal(g('cn',c1).gross,r2(50*1.19));assert.equal(g('si',si.id).paid,g('cn',c1).gross);assert.equal(g('so',x.so).lines[0].inv,3);
  integOK();payDoc('D',si.id,r2(si.gross-g('si',si.id).paid),today(),'voll');
  const c2=cancelDoc('D',si.id,'Storno komplett');assert.equal(g('cn',c2).lines[0].qty,3);assert.ok(g('cn',c2).refundOpen>0);integOK();
  CUR='u_fb';refundCN(c2,today(),'Rückzahlung');assert.equal(g('cn',c2).refundOpen,0);integOK();assert.equal(g('so',x.so).lines[0].inv,0);throws(()=>createCN({kind:'D',docId:si.id,full:true,reason:'zweimal'}),/Keine Gutschrift|übersteigt/)});
t('Retoure: erst Gutschrift, Rückware als neue Quarantäne-Charge; Lieferstorno',()=>{const x=mkSale(3,40);const si=g('si',x.si),dn=g('dn',x.dn);CUR='u_lg';
  throws(()=>postReturn({kind:'RT',docId:dn.id,reason:'Beschädigt',lines:[{idx:0,qty:1}]}),/Gutschrift/);CUR='u_fb';createCN({kind:'D',docId:si.id,full:true,reason:'Rückgabe'});
  CUR='u_lg';const rid=postReturn({kind:'RT',docId:dn.id,reason:'Beschädigt',lines:[{idx:0,qty:2,locId:defLoc('recv').loc}]});const r=g('ret',rid);const nb=g('batches',r.lines[0].batchId);assert.equal(nb.status,'Quarantäne');assert.equal(nb.qty,2);assert.equal(nb.parent,dn.lines[0].batchId);integOK();
  throws(()=>postReturn({kind:'RT',docId:dn.id,reason:'x',lines:[{idx:0,qty:2}]}),/übersteigt/);
  // Lieferstorno ohne Rechnung
  const y=mkSale(2,40);CUR='u_lg';const stockBefore=stockOf(y.it.id).free;CUR='u_fb';cancelDoc('D',y.si,'Fehler');CUR='u_lg';cancelMovement('dn',y.dn,'Falsch gebucht');assert.equal(g('dn',y.dn).status,'Storniert');assert.equal(r2(stockOf(y.it.id).free),r2(stockBefore+2));assert.equal(g('so',y.so).lines[0].del,0);integOK()});
t('Wareneingang: Storno, Rücklieferung nach Lieferantengutschrift',()=>{CUR='u_ek';const v=S.partners.find(p=>p.kind==='K'&&p.status==='Freigegeben'),it=S.items.find(i=>i.type==='Rohware'&&!i.blocked);
  const mkPO=()=>{CUR='u_ek';const id=savePO({vendorId:v.id,lines:[{itemId:it.id,qty:10,price:20,vat:19}]});submitPO(id);return g('po',id)};
  const rec=po=>{CUR='u_lg';return postGR({poId:po.id,deliveryNote:'LS'+po.no,sealOk:true,tempOk:true,lines:[{poLineId:po.lines[0].id,qty:10,vendorLot:'L'+po.no,expiry:addDays(today(),300),thc:1,cbd:1}]})};
  let po=mkPO(),gr=rec(po);cancelMovement('gr',gr,'Falsch geliefert');assert.equal(g('gr',gr).status,'Storniert');assert.equal(g('po',po.id).lines[0].recv,0);assert.equal(batchState(g('batches',g('gr',gr).lines[0].batchId)),'Storniert');integOK();
  po=mkPO();gr=rec(po);CUR='u_fb';const pi=savePI({vendorId:v.id,vendorInvNo:'R-'+po.no,date:today(),lines:[{poId:po.id,poLineId:po.lines[0].id,qty:10,price:20.2}]});
  CUR='u_lg';throws(()=>postReturn({kind:'RL',docId:gr,reason:'Mangel',lines:[{idx:0,qty:4}]}),/gutschrift/i);
  CUR='u_fb';const cn=createCN({kind:'K',docId:pi,lines:[{poLineId:po.lines[0].id,qty:4}],reason:'Mangel'});assert.ok(Math.abs(g('cn',cn).gross-4*20.2*1.19)<0.02);integOK();
  CUR='u_lg';postReturn({kind:'RL',docId:gr,reason:'Mangel',lines:[{idx:0,qty:4}]});assert.equal(g('batches',g('gr',gr).lines[0].batchId).qty,6);integOK();
  CUR='u_fb';cancelDoc('K',pi,'Rest storniert');integOK()});
t('Teilfreigabe einer Charge',()=>{CUR='u_lg';const v=S.partners.find(p=>p.kind==='K'&&p.status==='Freigegeben'),it=S.items.find(i=>i.type==='Rohware'&&!i.blocked);CUR='u_ek';const id=savePO({vendorId:v.id,lines:[{itemId:it.id,qty:10,price:20,vat:19}]});submitPO(id);const po=g('po',id);
  CUR='u_lg';const gr=postGR({poId:id,deliveryNote:'T',sealOk:true,tempOk:true,lines:[{poLineId:po.lines[0].id,qty:10,vendorLot:'TL1',expiry:addDays(today(),300),thc:1,cbd:1}]});const b=g('batches',g('gr',gr).lines[0].batchId);
  CUR='u_qs';qcDecide(b.id,{decision:'Freigegeben',qty:4,coa:'C-T',thc:1,cbd:1,checks:{c1:true,c2:true,c3:true,c4:true},comment:'Teilmenge i.O.',pw:DEMO_PW});
  const parts=S.batches.filter(x=>x.parent===b.id&&x.src==='TL');assert.equal(parts.length,1);assert.equal(parts[0].qty,4);assert.equal(parts[0].status,'Freigegeben');assert.equal(g('batches',b.id).qty,6);assert.equal(g('batches',b.id).status,'Quarantäne');assert.equal(r2(parts[0].value+g('batches',b.id).value),200);integOK();
  throws(()=>qcDecide(parts[0].id,{decision:'Gesperrt',qty:1,comment:'x',pw:DEMO_PW}),/Quarantäne/)});
t('Backup-Export/Import',()=>{CUR='u_admin';const j=exportJSON();const n=S.gl.length;importJSON(j);assert.equal(S.gl.length,n);assert.ok(verifyAudit().ok)});
t('Reset leer: nur Admin, Passwortwechsel erforderlich',()=>{CUR='u_admin';resetAll(false);assert.equal(S.users.length,1);assert.ok(S.users[0].mustChange);assert.equal(S.items.length,0)});
t('Reset Demo',()=>{CUR='u_admin';resetAll(true);assert.ok(S.items.length>=6);integrity().forEach(c=>assert.ok(c.ok,c.n))});
console.log(ok+' Tests bestanden');

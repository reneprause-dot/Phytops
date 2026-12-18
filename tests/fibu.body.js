let ok=0; const assert=require_('assert');const t=(n,f)=>{try{f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,'→',e.message);process.exitCode=1}};
const throws=(f,re)=>{try{f()}catch(e){if(re&&!re.test(e.message))throw new Error('falsche Meldung: '+e.message);return}throw new Error('Fehler erwartet')};
const integ=()=>integrity().forEach(c=>assert.ok(c.ok,c.n+' '+c.v));
loadState({demo:true});

t('Kontenplan ist SKR03, Pflichtkonten vorhanden',()=>{assert.equal(S.settings.coa,'SKR03');['1200','1400','1600','1576','1776','8400','3400','3970','3980','7110','1780'].forEach(a=>assert.ok(accOf(a),a))});
t('Eigenes Konto: SKR03-Standard nicht überschreibbar, Format, Anlage, Löschen',()=>{CUR='u_fb';throws(()=>saveAccount({no:'8400',name:'x',type:'E'}),/SKR03-Standard/);throws(()=>saveAccount({no:'84',name:'x',type:'E'}),/vierstellig/);
  saveAccount({no:'4999',name:'Sonstige Kosten Test',type:'X'});assert.ok(accOf('4999'));deleteAccount('4999');assert.ok(!accOf('4999'));
  CUR='u_lg';throws(()=>saveAccount({no:'4998',name:'x',type:'X'}),/Keine Berechtigung/)});
t('Buchungsmatrix: Kontoart wird geprüft, Sammelkonto nach Buchung gesperrt',()=>{CUR='u_fb';
  const m=JSON.parse(JSON.stringify({roles:S.settings.matrix||{},items:S.settings.matrixItem||{},tax:taxCodes()}));
  throws(()=>saveMatrix({roles:Object.assign({},m.roles,{bank:'8400'})}),/Kontoart/);
  throws(()=>saveMatrix({roles:Object.assign({},m.roles,{bank:'9999'})}),/existiert nicht/);
  throws(()=>saveMatrix({roles:Object.assign({},m.roles,{ar:'1410'})}),/bereits gebucht|existiert nicht|Kontoart/);
  saveAccount({no:'3955',name:'Inventurdifferenzen Test',type:'X'});const n=saveMatrix({roles:{invdiff:'3955'}});assert.equal(n,1);assert.equal(mx('invdiff'),'3955');
  saveMatrix({roles:{invdiff:'3950'}});assert.equal(mx('invdiff'),'3950');deleteAccount('3955')});
t('Buchungsmatrix-Tabelle liefert alle Vorgänge',()=>{const T=matrixTable();assert.ok(T.length>=12);T.forEach(r=>assert.equal(r.length,4))});

t('Kostenstellen: anlegen, Dublette, Ungültige beim Auftrag',()=>{CUR='u_fb';const id=saveCC({no:'vertrieb',name:'Vertrieb'});assert.equal(g('costCenters',id).no,'VERTRIEB');throws(()=>saveCC({no:'VERTRIEB',name:'x'}),/existiert bereits/);
  CUR='u_vt';const c=S.partners.find(p=>p.kind==='D'&&p.status==='Freigegeben'),it=S.items.find(i=>i.type==='Fertigerzeugnis'||i.type==='Handelsware');
  throws(()=>saveSO({customerId:c.id,cc:'GIBTS-NICHT',lines:[{itemId:it.id,qty:1,price:5}]}),/Kostenstelle/)});
t('Kostenstelle wirkt auf Erlös- und Aufwandsbuchung',()=>{CUR='u_fb';postManual({text:'KST-Test',lines:[{acc:'4900',d:100,cc:'VERTRIEB'},{acc:'1200',c:100}]});const r=ccReport('','');const x=r.find(a=>a.cc==='VERTRIEB');assert.ok(x&&x.auf===100&&x.saldo===-100);
  throws(()=>postManual({text:'x',lines:[{acc:'4900',d:5,cc:'NIX'},{acc:'1200',c:5}]}),/Kostenstelle/)});

t('USt-Voranmeldung: Zahllast = USt − Vorsteuer, Buchung gleicht aus, keine Doppelbuchung',()=>{CUR='u_fb';const from='2000-01-01',to='2999-12-31',c=ustvaCalc(from,to);assert.equal(c.zahllast,r2(c.ust-c.vst));
  const kz83=c.rows.find(r=>r.kz==='83');assert.equal(kz83.tax,c.zahllast);
  const bef={};taxCodes().forEach(t=>{if(t.out)bef[t.out]=accBal(t.out);if(t.inp)bef[t.inp]=accBal(t.inp)});
  const no=ustvaPost(from,to);assert.ok(no);taxCodes().forEach(t=>{if(t.out)assert.equal(accBal(t.out),0,t.out);if(t.inp)assert.equal(accBal(t.inp),0,t.inp)});
  assert.equal(accBal(mx('vatpay')),c.zahllast);throws(()=>ustvaPost(from,to),/bereits verbucht/);
  const c2=ustvaCalc(from,to);assert.equal(c2.zahllast,c.zahllast,'eigene Verrechnung darf die Werte nicht verändern');assert.ok(c2.posted);integ()});
t('USt-Voranmeldung: Zeitraum und CSV',()=>{const p=ustvaPeriod('Q',2026,2);assert.equal(p.from,'2026-04-01');assert.equal(p.to,'2026-06-30');assert.equal(ustvaPeriod('M',2026,2).to,'2026-02-28');
  const csv=ustvaCsv(ustvaCalc('2000-01-01','2999-12-31'));assert.equal(csv[0][0],'Kennzahl');assert.ok(csv.some(r=>r[0]==='66'))});

t('Inventur: Zählung, Differenz, Vier-Augen, Buchung nur gegen Sollmenge',()=>{
  CUR='u_lg';const bq=S.batches.filter(b=>b.qty>0&&b.status==='Freigegeben'),bAid=bq[0].id,bBid=(bq[1]||bq[0]).id;const id=startCount({name:'Test',blind:true});assert.ok(g('invc',id).lines.length>0);
  throws(()=>startCount({}),/läuft bereits/);throws(()=>saveCount(id,[],true),/noch nicht gezählt/);
  const c=g('invc',id),bA=g('batches',bAid),bB=g('batches',bBid);const la=c.lines.find(l=>l.batchId===bA.id),lb=c.lines.find(l=>l.batchId===bB.id&&l.id!==la.id)||la;
  const vals=c.lines.map(l=>({id:l.id,cnt:l.sys}));vals.find(v=>v.id===la.id).cnt=r3(la.sys-5);if(lb!==la)vals.find(v=>v.id===lb.id).cnt=r3(lb.sys+3);
  saveCount(id,vals,true);assert.equal(c.status,'Gezählt');
  const qA=bA.qty,vA=bA.value,glN=S.gl.length;
  throws(()=>postCount(id,DEMO_PW),/Keine Berechtigung/);
  S.settings.fourEyes=true;as('u_qs',()=>{g('invc',id).countedBy='u_qs';throws(()=>postCount(id,DEMO_PW),/Vier-Augen/)});g('invc',id).countedBy='u_lg';
  as('u_qs',()=>postCount(id,DEMO_PW));const c2=g('invc',id),bA2=g('batches',bAid);assert.equal(c2.status,'Gebucht');assert.equal(r3(bA2.qty),r3(qA-5+(lb===la?3:0)));assert.ok(S.ile.some(e=>e.type==='Inventurdifferenz'));
  assert.ok(S.gl.length>glN);const sumQ=posOf(bA2).reduce((a,p)=>a+p.qty,0);assert.equal(r3(sumQ),r3(bA2.qty),'Lagerpositionen = Chargenmenge');integ();
  as('u_qs',()=>throws(()=>postCount(id,DEMO_PW),/nicht zur Buchung bereit/))});
t('Inventur: Bewegung nach Zählbeginn blockiert Buchung, Verwerfen braucht Grund',()=>{
  CUR='u_lg';const id=startCount({name:'Sperrtest'});const c=g('invc',id);saveCount(id,c.lines.map(l=>({id:l.id,cnt:r3(l.sys-1)})),true);
  const b=g('batches',c.lines[0].batchId);const cv=issueILE('Test',b,0.5,'T-1',today(),{loc:c.lines[0].loc,bin:c.lines[0].bin});glPost(today(),'Testabgang',[{acc:mx('scrap'),d:cv,c:0},{acc:invAcc(g('items',b.itemId)),d:0,c:cv}],'T-1');
  as('u_qs',()=>throws(()=>postCount(id,DEMO_PW),/bewegt/));CUR='u_lg';throws(()=>discardCount(id,''),/Grund/);discardCount(id,'Test');assert.equal(g('invc',id).status,'Verworfen')});

t('Anlagen: Zugang, lineare AfA monatsgenau, Doppelbuchung, GWG, Abgang',()=>{CUR='u_fb';
  throws(()=>saveAsset({name:'x',cost:1200,cls:'1200',life:5}),/Klasse 0/);throws(()=>saveAsset({name:'Laptop',cost:900,cls:'0480',method:'gwg'}),/GWG/);
  const d0=today().slice(0,7)+'-01',id=saveAsset({name:'Laborwaage',cost:1200,cls:'0480',acqDate:d0,life:5,vat:19});assert.equal(accBal('0480'),1200);
  const per=today().slice(0,7);const tot=afaRun(per);assert.equal(tot,20);assert.equal(g('assets',id).accDepr,20);throws(()=>afaRun(per),/bereits gebucht/);
  const gid=saveAsset({name:'Tacker',cost:150,cls:'0480',acqDate:d0,method:'gwg'});assert.equal(g('assets',gid).status,'abgeschrieben');assert.equal(accBal(mx('gwg')),150);
  disposeAsset(id,today(),'Defekt');assert.equal(g('assets',id).status,'abgegangen');assert.equal(accBal(mx('assetloss')),1180);integ()});
t('Anlagen: Zukunftsmonat nicht abschreibbar',()=>{CUR='u_fb';throws(()=>afaRun('2999-01'),/zukünftigen/)});

t('Mahnwesen: Konfiguration, Vorschlag, Mahnung, Mahnsperre',()=>{CUR='u_fb';
  throws(()=>saveDunCfg({levels:[]}),/Mahnstufen/);throws(()=>saveDunCfg({levels:[{name:'A',days:10,fee:0},{name:'B',days:5,fee:0}]}),/steigen/);
  CUR='u_admin';saveDunCfg({levels:[{name:'Zahlungserinnerung',days:7,fee:0},{name:'1. Mahnung',days:21,fee:5},{name:'2. Mahnung',days:35,fee:10}],interest:9});
  CUR='u_fb';const far=addDays(today(),400),P=dunProposal(far);assert.ok(P.length>0,'Demo hat offene Rechnungen');const x=P[0];assert.equal(x.level,2);assert.ok(x.interest>0);
  const id=createDun({customerId:x.customerId,level:x.level,docIds:x.docs.map(d=>d.docId),date:far});const m=g('dun',id);assert.equal(m.total,r2(m.open+m.fee+m.interest));
  assert.ok(!dunProposal(far).some(p=>p.customerId===x.customerId&&p.docs.some(d=>m.docs.some(e=>e.docId===d.docId))),'gemahnte Rechnung erscheint nicht erneut in gleicher Stufe');
  const doc=S.si.find(d=>d.status==='Gebucht'&&r2(d.gross-d.paid)>0);if(doc){throws(()=>holdDun(doc.id,true,''),/Grund/);holdDun(doc.id,true,'Reklamation');assert.ok(!dunProposal(far).some(p=>p.docs.some(d=>d.docId===doc.id)));holdDun(doc.id,false)}});
t('Mahnung: nicht fällige Rechnung abgelehnt',()=>{CUR='u_fb';const d=S.si.find(x=>x.status==='Gebucht'&&r2(x.gross-x.paid)>0);throws(()=>createDun({customerId:d.customerId,level:0,docIds:[d.id],date:addDays(d.date,-30)}),/nicht fällig/)});

t('Bank: CSV-Import, Dubletten, Zuordnung zu offener Eingangs-/Ausgangsrechnung',()=>{CUR='u_fb';
  const si=S.si.find(d=>d.status==='Gebucht'&&r2(d.gross-d.paid)>0.01);assert.ok(si);const open=r2(si.gross-si.paid);
  const csv='Buchungstag;Betrag;Name;Verwendungszweck\n'+today().split('-').reverse().join('.')+';'+String(open).replace('.',',')+';Kunde;Zahlung '+si.no+'\n'+today().split('-').reverse().join('.')+';-12,50;Bank;Kontoführung\n';
  const r=bankImport('t.csv',csv);assert.equal(r.n,2);const r2_=bankImport('t.csv',csv);assert.equal(r2_.n,0);assert.equal(r2_.dup,2);
  const l=S.bank.find(x=>x.amount===open);const sg=bankSuggest(l);assert.ok(sg.length&&sg[0].doc.id===si.id&&sg[0].exact);
  const before=accBal(mx('bank')),res=bankAuto();assert.ok(res.n>=1);assert.equal(g('bank',l.id).status,'abgestimmt');assert.equal(r2(accBal(mx('bank'))-before),open);assert.equal(g('si',si.id).paid,si.gross);
  const fid=S.bank.find(x=>x.amount===-12.5).id;throws(()=>bankBook(fid,{acc:'1400'}),/Sammelkonto|Sammelkonten/);throws(()=>bankBook(fid,{acc:'1200'}),/Bankkonto/);
  CUR='u_fb';bankBook(fid,{acc:'4900'});assert.equal(g('bank',fid).status,'gebucht');throws(()=>bankBook(fid,{acc:'4900'}),/bereits bearbeitet/);const rc=bankRecon();assert.equal(rc.nOpen,0);integ()});
t('Bank: CAMT.053 und MT940 werden gelesen, Vorzeichen stimmen',()=>{
  const xml='<Document><Ntry><Amt Ccy="EUR">119.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-03-02</Dt></BookgDt><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>Muster GmbH</Nm></Dbtr><DbtrAcct><Id><IBAN>DE02120300000000202051</IBAN></Id></DbtrAcct></RltdPties><RmtInf><Ustrd>AR-00001 Dank</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry><Ntry><Amt Ccy="EUR">50.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-03-03</Dt></BookgDt></Ntry></Document>';
  const c=parseCAMT(xml);assert.equal(c.length,2);assert.equal(c[0].amount,119);assert.equal(c[0].name,'Muster GmbH');assert.equal(c[0].iban,'DE02120300000000202051');assert.equal(c[1].amount,-50);
  const mt=':20:X\n:61:2603020302C119,00NTRFNONREF\n:86:166?00Gutschrift?20RE-00042?21Danke?32Muster GmbH\n:61:2603030303D50,00NTRFNONREF\n:86:166?20Gebuehr\n';const m=parseMT940(mt);assert.equal(m.length,2);assert.equal(m[0].amount,119);assert.equal(m[1].amount,-50);assert.ok(m[0].ref.includes('RE-00042'))});
t('Bank: Zeile ohne Datum/Betrag wird mit Zeilennummer abgelehnt',()=>{throws(()=>parseBankCSV('Buchungstag;Betrag\n32.13.2026;5'),/Zeile 2.*Datum/);throws(()=>parseBankCSV('Buchungstag;Betrag\n01.02.2026;abc'),/Zeile 2.*Betrag/);throws(()=>parseBankCSV('Name;Zweck\na;b'),/Spalten/)});

t('DATEV: Kopfzeile, Spalten, Paare ausgeglichen, Automatikkonten mit BU 40',()=>{CUR='u_fb';
  const e=datevExport({from:'2000-01-01',to:'2999-12-31',berater:'29098',mandant:'55003'});const L=e.text.split('\r\n');assert.ok(L[0].startsWith('"EXTF";700;21;"Buchungsstapel";12;'));assert.ok(L[0].includes(';29098;55003;'));assert.ok(L[1].startsWith('Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz'));
  assert.equal(L.length-3,e.n);assert.ok(e.n>0);const rows=L.slice(2,-1).map(x=>x.split(';'));rows.forEach(r=>{assert.ok(/^\d+,\d{2}$/.test(r[0]),r[0]);assert.equal(r[1],'"S"');assert.equal(r[9].length,4)});
  const pairs=glPairs(S.gl);const debit=r2(S.gl.reduce((a,x)=>a+x.d,0));assert.equal(r2(pairs.reduce((a,p)=>a+p.v,0)),debit);throws(()=>datevExport({from:'2026-02-01',to:'2026-01-01'}),/Zeitraum/);});
t('Export: JSON mit allen Datensätzen, Kontenplan-CSV',()=>{CUR='u_fb';const j=exportJson(['items','gl']);assert.equal(j.coa,'SKR03');assert.equal(j.gl.length,S.gl.length);const k=exportKontenplan();assert.equal(k.length,ACCOUNTS.length+1)});

t('Webhooks: https Pflicht, Ereignis landet im Ausgang, Fehler blockieren keine Buchung',()=>{CUR='u_admin';
  throws(()=>saveHook({name:'x',url:'http://a.de',events:['si.posted']}),/https/);throws(()=>saveHook({name:'x',url:'https://a.de',events:[]}),/Ereignis/);
  saveHook({name:'Test',url:'https://example.org/hook',events:['pay.posted'],secret:'s'});const n=S.outbox.length;
  CUR='u_fb';const d=S.pi.find(x=>x.status==='Gebucht'&&r2(x.gross-x.paid)>0.01);if(d){payDoc('K',d.id,0.01,today(),'Hook');assert.equal(S.outbox.length,n+1);assert.equal(S.outbox[S.outbox.length-1].event,'pay.posted')}});

t('Integrität und Bilanz nach allen neuen Prozessen',()=>{integ();const b=balances();let A_=0,P_=0,E=0,X=0;ACCOUNTS.forEach(a=>{const v=accBal(a[0],b);if(a[2]==='A')A_+=v;if(a[2]==='P')P_+=v;if(a[2]==='E')E+=v;if(a[2]==='X')X+=v});assert.ok(Math.abs(A_-(P_+E-X))<0.005);assert.ok(verifyAudit().ok)});

const ta=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,'→',e.message);process.exitCode=1}};
const U8=s=>new TextEncoder().encode(s);
(async()=>{
await ta('DMS: Ablage mit Prüfsumme, Dateityp, Größe, Zuordnung',async()=>{CUR='u_ek';const it=S.items[0];
  await assert.rejects(()=>dmsAdd({title:'x',file:{name:'virus.exe',data:U8('MZ')}}),/nicht zugelassen/);
  await assert.rejects(()=>dmsAdd({title:'',file:{name:'a.pdf',data:U8('%PDF')}}),/Bezeichnung/);
  await assert.rejects(()=>dmsAdd({title:'x',file:{name:'a.pdf',data:new Uint8Array(0)}}),/leer/);
  await assert.rejects(()=>dmsAdd({title:'x',file:{name:'a.pdf',data:new Uint8Array(16*1024*1024)}}),/zu groß/);
  await assert.rejects(()=>dmsAdd({title:'x',refType:'item',refId:'nix',file:{name:'a.pdf',data:U8('%PDF')}}),/Zuordnung/);
  const id=await dmsAdd({title:'CoA Charge 1',type:'CoA / Analysenzertifikat',refType:'item',refId:it.id,file:{name:'coa.pdf',data:U8('%PDF-1.4 test')},validUntil:addDays(today(),20)});
  const d=g('dms',id);assert.equal(d.sha,require('crypto').createHash('sha256').update('%PDF-1.4 test').digest('hex'));assert.equal(d.refNo,it.no);
  const r=await dmsRead(id,true);assert.equal(new TextDecoder().decode(r.data),'%PDF-1.4 test');assert.ok(S.audit.some(a=>a.action==='Dokument geöffnet'));
  assert.equal(dmsExpiry(30).length,1);assert.equal(dmsExpiry(5).length,0);assert.equal(dmsFor('item',it.id).length,1);
  CUR='u_lg';await assert.rejects(()=>dmsDelete(id,'x'),/Berechtigung/)});
await ta('DMS: Manipulation am Blob wird erkannt, neue Version ersetzt alte',async()=>{CUR='u_ek';const d0=dmsCurrent()[0];await BLOBS.put(d0.sha,U8('manipuliert'));await assert.rejects(()=>dmsRead(d0.id),/Integrität/);await BLOBS.put(d0.sha,U8('%PDF-1.4 test'));
  const id2=await dmsAdd({title:'CoA Charge 1 (neu)',type:'CoA / Analysenzertifikat',refType:'item',refId:d0.refId,file:{name:'coa2.pdf',data:U8('%PDF-1.4 v2')},replaces:d0.id});assert.equal(g('dms',id2).version,2);assert.equal(g('dms',d0.id).replacedBy,id2);
  assert.equal(dmsFor('item',d0.refId).length,1);await assert.rejects(()=>dmsAdd({title:'x',file:{name:'c.pdf',data:U8('x')},replaces:d0.id}),/nicht mehr aktuell/)});
await ta('DMS: Löschen braucht Grund, entfernt Datei, bleibt im Audit',async()=>{const d=dmsCurrent()[0];CUR='u_qs';await assert.rejects(()=>dmsDelete(d.id,''),/Löschgrund/);await dmsDelete(d.id,'Fehlablage');assert.ok(g('dms',d.id).deleted);assert.equal(await BLOBS.get(d.sha),null);assert.ok(S.audit.some(a=>a.action==='Dokument gelöscht'));assert.ok(!dmsCurrent().some(x=>x.id===d.id))});
await ta('DMS: ZIP enthält Index und Dateien',async()=>{CUR='u_ek';await dmsAdd({title:'Vertrag',type:'Vertrag',file:{name:'v.txt',data:U8('vertrag')}});const z=await dmsZip();assert.equal(z[0],0x50);assert.equal(z[1],0x4b);const txt=Buffer.from(z).toString('latin1');assert.ok(txt.includes('index.csv'));assert.ok(txt.includes('v.txt'))});
await ta('Artikelbild: setzen, ersetzen, entfernen, nur Bildformate',async()=>{CUR='u_ek';const it=S.items[1],png=new Uint8Array([137,80,78,71,13,10,26,10,1,2,3]);
  await assert.rejects(()=>setItemImage(it.id,{name:'a.pdf',data:U8('%PDF')}),/Bildformat|PNG/);
  const id=await setItemImage(it.id,{name:it.no+'.png',data:png},new Uint8Array([1,2,3]));assert.equal(g('items',it.id).img,id);assert.ok(await BLOBS.get('th:'+id));
  const id2=await setItemImage(it.id,{name:it.no+'-2.png',data:new Uint8Array([137,80,78,71,9,9,9])});assert.equal(g('items',it.id).img,id2);assert.equal(g('dms',id).replacedBy,id2);
  CUR='u_qs';await removeItemImage(it.id);assert.equal(g('items',it.id).img,'')});
t('Bildimport: Dateinamen werden Artikeln zugeordnet',()=>{const a=S.items[0].no,b=S.items[1].no;const m=matchImageNames([a+'.jpg',b+'_2.PNG',a+' Rückseite.jpg','unbekannt.jpg','doku.pdf']);assert.equal(m.ok.length,2);assert.equal(m.dup.length,1);assert.equal(m.none.length,1);assert.equal(m.bad.length,1);assert.equal(m.ok[0].item.no,a)});
await ta('Integrität nach DMS',async()=>{integ();assert.ok(verifyAudit().ok)});
console.log(ok+' Tests bestanden');
})();

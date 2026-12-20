/* Erzeugt server/schema.json aus den Datenstrukturen (Demodaten + Prozess-Automat-Durchlauf). Aufruf: node tools/genschema.js */
const fs=require('fs'),path=require('path');
const strip=s=>s.replace(/if \(typeof module[^\n]*\n?/g,'');const R=f=>strip(fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8'));
const store={};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const body=`
S=blank(true);CUR=null;audit('x','System','Init','x',null,{id:'u_admin',login:'admin',name:'S',roleId:'admin'});seedDemo();CUR='u_admin';
paRun({name:'g',skip:true,steps:PA_TEMPLATE()});
try{CUR='u_admin';AUTOMAT=true;const si=S.si[S.si.length-1];createCN({kind:'D',docId:si.id,full:true,reason:'t'});}catch(e){}
return S;`;
const S=new Function('localStorage','sessionStorage','TextEncoder','require',R('skr03.js')+R('core.js')+R('fibu.js')+R('md.js')+R('procauto.js')+'\n'+body)(ls,ls,TextEncoder,require);
const FK={vendorId:'partners',customerId:'partners',partnerId:'partners',itemId:'items',poId:'po',soId:'so',batchId:'batches',roleId:'roles',locId:'locations'};
const scal=v=>v===null||['string','number','boolean'].includes(typeof v);
const type=(vals)=>vals.every(v=>typeof v==='boolean'||v==null)?'bool':vals.every(v=>typeof v==='number'||v==null)?'num':'str';
function cols(rows,skip){const m={};rows.forEach(r=>Object.keys(r).forEach(k=>{if(skip.includes(k))return;if(scal(r[k])||r[k]===undefined){(m[k]=m[k]||[]).push(r[k])}else m[k]=m[k]||[]; if(!scal(r[k]))m[k].__x=true;}));
  return Object.keys(m).filter(k=>!m[k].__x&&/^[A-Za-z][A-Za-z0-9]*$/.test(k)).map(k=>({n:k,t:type(m[k])}));}
const out={scalars:['v','meta','settings'],tables:[]};
const order=['roles','users','locations','bins','uoms','countries','vatGroups','payMeans','shipTerms','einvSchemes','itemCats','dosageForms','strains','hsCodes','shipMethods','payTerms','btmStati','growMethods','qualities','permitKinds','postGroups','costCenters','items','partners','po','mo','batches','gr','pi','so','dn','si','cn','ret','tr','pay','ile','gl','audit','mails','assets','bank','dun','invc','dms','hooks','outbox','ustva','afaRuns'];
const have=Object.keys(S).filter(k=>Array.isArray(S[k]));
order.concat(have.filter(k=>!order.includes(k))).filter(k=>have.includes(k)).forEach(k=>{
  const rows=S[k],key=k==='audit'?'seq':'id';const t={coll:k,table:'ph_'+k,key,append:['audit','ile','gl','mails'].includes(k),cols:[],children:[]};
  const kids={};rows.forEach(r=>Object.keys(r).forEach(f=>{if(Array.isArray(r[f])&&r[f].length&&typeof r[f][0]==='object'&&r[f][0]&&!Array.isArray(r[f][0]))(kids[f]=kids[f]||[]).push(...r[f])}));
  t.cols=cols(rows,[key]);
  for(const f of Object.keys(kids)){if(!/^[A-Za-z]+$/.test(f))continue;const kc=cols(kids[f],[]);t.children.push({field:f,table:'ph_'+k+'_'+f,cols:kc})}
  t.cols.forEach(c=>{if(FK[c.n]&&have.includes(FK[c.n])&&FK[c.n]!==k)c.fk=FK[c.n]});
  t.children.forEach(ch=>ch.cols.forEach(c=>{if(FK[c.n]&&have.includes(FK[c.n]))c.fk=FK[c.n]}));
  out.tables.push(t);
});
fs.writeFileSync(path.join(__dirname,'../server/schema.json'),JSON.stringify(out,null,1));
console.log(out.tables.map(t=>t.coll+':'+t.cols.length+(t.children.length?' +'+t.children.map(c=>c.field+'('+c.cols.length+')').join(','):'')+' '+(S[t.coll].length)).join('\n'));

/* Test des SMTP-Clients gegen lokale Mock-Server (plain+AUTH, Implicit-TLS, STARTTLS) */
const net=require('net'),tls=require('tls'),fs=require('fs'),assert=require('assert'),cp=require('child_process'),os=require('os'),path=require('path');
const {sendRaw}=require('../electron/smtp.js'),{buildMime}=require('../app/js/mime.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'smtp-'));
cp.execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 2 -subj /CN=localhost 2>/dev/null`);
const key=fs.readFileSync(dir+'/k.pem'),cert=fs.readFileSync(dir+'/c.pem');
function session(sock,opt,got){
  let st='cmd',data='',buf='';const w=t=>sock.write(t+'\r\n');w('220 mock ESMTP');
  sock.on('data',d=>{buf+=d.toString('latin1');let i;
    while(st==='cmd'&&(i=buf.indexOf('\r\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+2);got.cmds.push(l.replace(/AUTH PLAIN .*/,'AUTH PLAIN ***'));
      if(/^EHLO/.test(l)){w('250-mock');if(opt.starttls&&!sock.encrypted)w('250-STARTTLS');w('250 AUTH PLAIN LOGIN');}
      else if(l==='STARTTLS'){w('220 go');sock.removeAllListeners('data');const t=new tls.TLSSocket(sock,{isServer:true,key,cert});t.encrypted=true;session2(t);return;}
      else if(/^AUTH PLAIN/.test(l)){const [,u,p]=Buffer.from(l.split(' ')[2],'base64').toString().split('\0');got.auth=[u,p];w(u==='u1'&&p==='geheim'?'235 ok':'535 bad');}
      else if(/^MAIL FROM/.test(l)||/^RCPT TO/.test(l))w('250 ok');
      else if(l==='DATA'){w('354 go');st='data';}
      else if(l==='QUIT'){w('221 bye');}
      else w('500 ?');}
    if(st==='data'){const e=buf.indexOf('\r\n.\r\n');if(e>=0){data=buf.slice(0,e);got.data=Buffer.from(data,'latin1').toString('utf8');st='cmd';buf='';w('250 queued');}}
  });
  function session2(t){got.tls=true;let b2='';const w2=x=>t.write(x+'\r\n');let st2='cmd';t.on('data',d=>{b2+=d.toString('latin1');let i;while(st2==='cmd'&&(i=b2.indexOf('\r\n'))>=0){const l=b2.slice(0,i);b2=b2.slice(i+2);got.cmds.push(l.replace(/AUTH PLAIN .*/,'AUTH PLAIN ***'));
    if(/^EHLO/.test(l)){w2('250-mock');w2('250 AUTH PLAIN');}else if(/^AUTH PLAIN/.test(l)){const [,u,p]=Buffer.from(l.split(' ')[2],'base64').toString().split('\0');got.auth=[u,p];w2('235 ok');}
    else if(/^MAIL|^RCPT/.test(l))w2('250 ok');else if(l==='DATA'){w2('354 go');st2='data';}else if(l==='QUIT')w2('221 bye');}
    if(st2==='data'){const e=b2.indexOf('\r\n.\r\n');if(e>=0){got.data=Buffer.from(b2.slice(0,e),'latin1').toString('utf8');st2='cmd';w2('250 queued');}}});}
}
const srv=(opt,got)=>new Promise(r=>{const s=(opt.ssl?tls.createServer({key,cert},k=>session(k,opt,got)):net.createServer(k=>session(k,opt,got)));s.listen(0,'127.0.0.1',()=>r(s));});
const xml='<?xml version="1.0"?><a>Größe € ä</a>';
const msg={from:'rechnung@firma.de',fromName:'Müller & Söhne',to:'kunde@apo.de',bcc:'archiv@firma.de',subject:'Rechnung RE-00001 – Größe',text:'Guten Tag,\n.Punkt am Zeilenanfang\nÄÖÜ €',attachments:[{name:'RE-00001_xrechnung.xml',mime:'application/xml',bytes:new TextEncoder().encode(xml)}]};
let ok=0;const T=async(n,f)=>{try{await f();ok++;console.log('✔',n)}catch(e){console.log('✘',n,e.message);process.exitCode=1}};
(async()=>{
 const m=buildMime(msg);
 await T('MIME: Header, Umlaut-Betreff kodiert, Anhang base64',()=>{assert(/Subject: =\?UTF-8\?B\?/.test(m.raw));assert(/multipart\/mixed/.test(m.raw));assert(m.recipients.length===2);const b=m.raw.split('name="RE-00001_xrechnung.xml"')[2].split('\r\n\r\n')[1].split('\r\n--')[0].replace(/\r\n/g,'');assert.equal(Buffer.from(b,'base64').toString(),xml);});
 for(const [name,opt,cfg] of [
  ['unverschlüsselt + AUTH PLAIN',{},{security:'none',allowPlainAuth:true}],
  ['Implicit-TLS (Port 465-Stil) mit selbstsigniertem Zertifikat',{ssl:true},{security:'ssl',allowSelfSigned:true}],
  ['STARTTLS (Port 587-Stil)',{starttls:true},{security:'starttls',allowSelfSigned:true}]]){
  await T('SMTP '+name,async()=>{const got={cmds:[]};const s=await srv(opt,got);const port=s.address().port;
   const r=await sendRaw({host:'127.0.0.1',port,user:'u1',pass:'geheim',...cfg},m.raw,msg.from,m.recipients);s.close();
   assert(r.ok);assert.deepEqual(got.auth,['u1','geheim']);assert(got.cmds.some(c=>c==='RCPT TO:<archiv@firma.de>'));
   assert(got.data.includes('\r\n.Punkt')===false&&true);assert(got.data.includes('RE-00001_xrechnung.xml'));if(cfg.security==='starttls')assert(got.tls);});}
 await T('Falsches Kennwort wird gemeldet',async()=>{const got={cmds:[]};const s=await srv({},got);let err;try{await sendRaw({host:'127.0.0.1',port:s.address().port,user:'u1',pass:'falsch',security:'none',allowPlainAuth:true},m.raw,msg.from,m.recipients)}catch(e){err=e}s.close();assert(err&&/AUTH/.test(err.message))});
 await T('Selbstsigniertes Zertifikat wird ohne Freigabe abgelehnt',async()=>{const got={cmds:[]};const s=await srv({ssl:true},got);let err;try{await sendRaw({host:'127.0.0.1',port:s.address().port,security:'ssl'},m.raw,msg.from,m.recipients)}catch(e){err=e}s.close();assert(err)});
 await T('Server nicht erreichbar → verständlicher Fehler',async()=>{let err;try{await sendRaw({host:'127.0.0.1',port:1,security:'none',timeout:3000},m.raw,msg.from,m.recipients)}catch(e){err=e}assert(err)});
 console.log(ok+' Mail-Tests bestanden');process.exit(process.exitCode||0);
})();

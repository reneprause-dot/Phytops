const fs=require('fs'),path=require('path');
const store={};const ls={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]}};
const RDJ=f=>fs.readFileSync(path.join(__dirname,'../app/js/'+f),'utf8');const core=RDJ('skr03.js')+'\n'+RDJ('core.js')+'\n'+RDJ('fibu.js')+'\n'+RDJ('md.js')+'\n'+'\n'+fs.readFileSync(path.join(__dirname,'../app/js/rapid.js'),'utf8').replace("'use strict';",'').replace("if (typeof module !== 'undefined') module.exports = { };","");
const body=fs.readFileSync(path.join(__dirname,'fibu.body.js'),'utf8');
new Function('localStorage','sessionStorage','require_','TextEncoder','require',core+"\n"+body)(ls,ls,require,TextEncoder,require);

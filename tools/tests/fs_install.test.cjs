// Installing effects over USB, against a simulated pedal that speaks the file
// commands of docs/EFFECT-INSTALL-PROTOCOL.md section 5 (fsAsk is replaced).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../patch_editor.html'),'utf8').replace(/\r\n/g,'\n');
const between=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i,a);return src.slice(i,j);};
const LIST='FLST_SEQ.ZDT';
function zdl(fxid,size=5000,fill=1,{gid=8,head=0x4c}={}){
 const b=Array(size).fill(fill);for(let i=0;i<head;i++)b[i]=0;
 [...'SIZE'].forEach((c,i)=>{b[4+i]=c.charCodeAt(0);});const h=head-0x14;b[12]=h&255;b[13]=h>>8;
 b[0x3c]=gid;b[0x40]=fxid&255;b[0x41]=fxid>>8;[...'0.30'].forEach((c,i)=>{b[0x44+i]=c.charCodeAt(0);});
 [0x7f,0x45,0x4c,0x46].forEach((c,i)=>{b[head+i]=c;});return b;
}
function list(names){
 const out=[];for(const g of [0,1,8,9]){out.push(0x3e,0x3e,0x3e,0,g,0,0,0,0,0,0,0,0);
  for(const n of g===8?names:g===0?['']:[]){const r=Array(13).fill(0);[...n].forEach((c,i)=>{r[i]=c.charCodeAt(0);});out.push(...r);}
  out.push(0x3c,0x3c,0x3c,...Array(10).fill(0));}   // every step is 13 bytes, as in Zoom's own list
 while(out.length<4108)out.push(0);return out;
}
// opts.fail(op,name,count): true = the pedal does not answer that write block.
// A DOM element stand-in: keeps what is set, and any method called on it does nothing (progress bars, rows).
const QUIET=new Set(['then','textContent','value','hidden','checked','open','disabled','title','href','download','onclick','onchange']);
function fake(){const t={dataset:{},files:[],style:{},classList:{add(){},remove(){},toggle(){},contains:()=>false}};
 return new Proxy(t,{get:(o,k)=>k in o||typeof k!=='string'||QUIET.has(k)?o[k]:()=>fake(),set:(o,k,v)=>{o[k]=v;return true;}});}
function pedal(files,{dev=0x58,trial=true,fw=dev===0x61?'2.10':'3.10',confirm=()=>true}={}){
 const P={files:new Map(Object.entries(files)),writes:[],asked:[],fail:()=>false};
 let open=null,chunk=null,iter=[],blocks=0;
 const el=new Proxy({},{get:(t,k)=>k==='appendChild'||k==='click'?()=>{}:t[k],set:(t,k,v)=>{t[k]=v;return true;}}),els={};
 const c=vm.createContext({console,setTimeout,clearTimeout,Promise,Map,Set,Math,Array,Number,String,Error,Object,Uint8Array,Blob,TextEncoder,JSON,
  URL:{createObjectURL:()=>'blob:'},DEVID:dev,PEDAL_ID:{id:dev,model:'pedal',fw},READ_ONLY:dev!==0x61&&!trial,WRITE_TRIAL:dev!==0x61&&trial,midiOut:{},sleep:async()=>{},log:()=>{},banner:()=>{},
  $:id=>els[id]??=fake(),document:{querySelector:()=>null,querySelectorAll:()=>[],body:fake(),createElement:()=>fake()},confirm:m=>{P.asked.push(m);return confirm(m);},fsRender:()=>{},fsRenderNam:()=>{},fxCheckRender:()=>{},fsRenderStock:()=>{},fsVersion:parseFloat,PatchLabel:require('../patch_label.js'),
  fetch:async()=>({ok:true,json:async()=>({effects:[]})}),localStorage:{getItem:()=>null,setItem:()=>{}},location:{hostname:'example.com',href:'https://example.com/tools/patch_editor.html',origin:'https://example.com'}});
 vm.runInContext(between('const ZOOM_SITE=','\n}\n')+'\n}\n',c);
 vm.runInContext('let fsWaiter=null,fsFiles=null,fsIndex=null,fsStock=null,fsListSaved=false,fsZoomShown=false;\n'+between('const fsHeads=new Map();','function fsRender(){')
  +between('function fsOffer(','async function fsInstallIndexed(')+between('function fsRestorePlan(','$("fwBtn").onclick'),c);
 const name=b=>String.fromCharCode(...b.slice(0,b.indexOf(0))).toUpperCase();
 const pack=c.fsPack,crc7=d=>{const x=(c.fsCrc(d)^0xffffffff)>>>0;return [x&127,(x>>>7)&127,(x>>>14)&127,(x>>>21)&127,(x>>>28)&15];};
 const reply=b=>[0xf0,0x52,0,dev,...b,0xf7],ok=reply([0x60,4,0]);
 const entry=()=>{const n=iter.shift();if(!n)return reply([0x60,3,0x7a]);const s=P.files.get(n).length,nm=Array(12).fill(0);[...n].forEach((ch,i)=>{nm[i]=ch.charCodeAt(0);});
  return reply([0x60,4,0x25,...Array(8).fill(0),...nm,0,0,0,s&127,(s>>7)&127,(s>>14)&127,(s>>21)&127,0]);};
 P.ask=body=>{
  const [,op]=body;
  if(op===0x25){if(body[4]===0x2a){iter=[...P.files.keys()];return entry();}return ok;}
  if(op===0x26)return entry();
  if(op===0x20){open={name:name(body.slice(12)),mode:body[2],at:0};if(open.mode===1){P.files.set(open.name,[]);P.writes.push('write '+open.name);blocks=0;}return ok;}
  if(op===0x24){const n=name(body.slice(2));if(P.files.delete(n))P.writes.push('delete '+n);return ok;}
  if(op===0x22){const d=(P.files.get(open.name)||[]).slice(open.at,open.at+512);open.at+=512;chunk=reply([0x60,4,0x22,1,0,d.length&127,d.length>>7,...pack(d),...crc7(d)]);return ok;}
  if(op===0x05){const r=chunk||ok;chunk=null;return r;}
  if(op===0x23){if(P.fail(open.name,++blocks))return null;const len=body[7]+body[8]*128;P.files.get(open.name).push(...c.fsUnpack(body.slice(12,-5)).slice(0,len));
   assert.deepEqual(Array.from(body.slice(-5)),crc7(P.files.get(open.name).slice(-len)));return ok;}
  if(op===0x21)open=null;
  if(op===0x29)return null;
  return ok;
 };
 // The editor sees replies with the leading status byte kept, as onMidi hands them over.
 c.fsAsk=async body=>P.ask(Array.from(body));
 P.c=c;P.list=()=>c.fsRecords(P.files.get(LIST)).map(r=>r.name).filter(Boolean);return P;
}
const base=()=>({[LIST]:list(['A.ZDL','B.ZDL']),'A.ZDL':zdl(10),'B.ZDL':zdl(11)});
const same=(a,b)=>assert.deepEqual(Array.from(a),Array.from(b));

test('MS-50G: a new effect is written before the list names it, and both read back',async()=>{
 const P=pedal(base()),data=zdl(930,15970,7);
 assert.equal(await P.c.fsInstall('C01abc.ZDL',data),true);
 same(P.files.get('C01ABC.ZDL'),data);assert.deepEqual(Array.from(P.list()),['A.ZDL','B.ZDL','C01ABC.ZDL']);
 assert.deepEqual(P.writes.filter(w=>w.startsWith('write')),['write C01ABC.ZDL','write '+LIST]);
 assert.equal(P.files.get(LIST).length,4108);
});
test('MS-50G: locked until the write test passed; refusing the confirm writes nothing; other models stay locked',async()=>{
 for(const [opts,why] of [[{trial:false},/Enable writes/],[{confirm:()=>false},/Nothing was changed/],[{dev:0x5f},/only enabled/]]){
  const P=pedal(base(),opts);await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),why);assert.deepEqual(P.writes,[]);
 }
});
// The G1Xon has no limits from its updater: room comes from the free space it reports (0x60 29).
// G1X_USAGE is the reply a real G1Xon 1.21 gave: 801640 bytes free (195 blocks).
const G1X_USAGE=[0xf0,0x52,0,0x64,0x60,4,0x29,0,0,8,0,0x44,0x1b,0x42,1,0,0x68,0x76,0x30,0,0,0,0,0,0,0,0xf7];
const g1x=(opts,usage=G1X_USAGE)=>{const P=pedal(base(),{dev:0x64,...opts}),ask=P.ask;P.ask=b=>b[1]===0x29?usage:ask(b);return P;};
test('G1Xon: installs behind its write test, with room estimated from the free space it reports',async()=>{
 for(const [opts,why] of [[{trial:false},/Enable writes/],[{confirm:()=>false},/Nothing was changed/]]){
  const P=g1x(opts);await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),why);assert.deepEqual(P.writes,[]);
 }
 const P=g1x(),data=zdl(930,15970,7);
 assert.equal(await P.c.fsInstall('C01abc.ZDL',data),true);
 same(P.files.get('C01ABC.ZDL'),data);assert.deepEqual(Array.from(P.list()),['A.ZDL','B.ZDL','C01ABC.ZDL']);
 const r=P.c.fsRoom();assert.equal(r.estimated,true);assert.equal(r.free,Math.floor(801640/4096));
 // 10 blocks free, 8 kept spare: a 4-block cab doesn't fit, and nothing is written.
 const f=10*4096,small=G1X_USAGE.slice();[16,17,18].forEach((i,k)=>{small[i]=(f>>(7*k))&127;});
 const Q=g1x({},small);await assert.rejects(Q.c.fsInstall('C01abc.ZDL',data),/Not enough room/);assert.deepEqual(Q.writes,[]);
});
test('old firmware, or update mode: installing is refused before anything is sent',async()=>{
 for(const [dev,fw] of [[0x58,'2.01'],[0x58,'1.10'],[0x61,'2.00']]){const P=pedal(base(),{dev,fw});await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),/needs firmware/);assert.deepEqual(P.writes,[]);assert.deepEqual(P.asked,[]);}
 const P=pedal(base(),{fw:'M204'});assert.equal(await P.c.fsInstall('C01abc.ZDL',zdl(930)),true);
});
test('a list write that fails puts the original list back',async()=>{
 const P=pedal(base()),before=P.files.get(LIST).slice();let failed=0;
 P.fail=(n,b)=>n===LIST&&b===3&&!failed++;
 await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),/original effect list was written back/);
 same(P.files.get(LIST),before);
});
test('an effect file that fails to write leaves the list alone',async()=>{
 const P=pedal(base()),before=P.files.get(LIST).slice();P.fail=(n,b)=>n!==LIST&&b===2;
 await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),/stopped answering/);
 same(P.files.get(LIST),before);assert(!P.writes.includes('write '+LIST));assert(!P.files.has('C01ABC.ZDL'),'no half-written file stays');
});
test('an ID already on the pedal is refused, also under an amp with the longer header',async()=>{
 const f=base();f['AMP.ZDL']=zdl(930,9000,3,{head:0x14c});const P=pedal(f);
 await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),/AMP\.ZDL on the pedal already uses/);assert.deepEqual(P.writes,[]);
});
test('no room in blocks or file slots: nothing is written',async()=>{
 const f=base();f['BIG.ZDL']=zdl(12,4090*690);let P=pedal(f);
 await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930,15970)),/Not enough room/);assert.deepEqual(P.writes,[]);
 const g=base();for(let i=0;i<197;i++)g['T'+i+'.TXT']=[1];P=pedal(g);
 await assert.rejects(P.c.fsInstall('C01abc.ZDL',zdl(930)),/no free file slot/);assert.deepEqual(P.writes,[]);
});
test('a patch label installs, and installing it again replaces it without a second list entry',async()=>{
 const P=pedal(base());await P.c.fsInstall('LBL01.ZDL',zdl(899,15970,1));await P.c.fsInstall('LBL01.ZDL',zdl(899,15970,2));
 assert.equal(P.files.get('LBL01.ZDL').at(-1),2);assert.deepEqual(Array.from(P.list()),['A.ZDL','B.ZDL','LBL01.ZDL']);
 await assert.rejects(P.c.fsInstall('LBL02.ZDL',zdl(899)),/not one of this project/);
});
test('a list in an unknown layout is never changed',async()=>{
 for(const harm of [l=>{l.splice(13,9);l.push(...Array(9).fill(0));},l=>{l[4000]=5;},l=>{l.fill(0);}]){
  const f=base();harm(f[LIST]);const P=pedal(f);
  await assert.rejects(P.c.fsInstall('LBL01.ZDL',zdl(899)),/layout this editor doesn't know/);assert.deepEqual(P.writes,[]);
 }
});
test('remove takes the list entry out before the file',async()=>{
 const f=base();f['C01ABC.ZDL']=zdl(930);f[LIST]=list(['A.ZDL','C01ABC.ZDL','B.ZDL']);const P=pedal(f);
 await P.c.fsRemove('C01ABC.ZDL');
 assert.deepEqual(Array.from(P.list()),['A.ZDL','B.ZDL']);assert(!P.files.has('C01ABC.ZDL'));
 assert(P.writes.indexOf('write '+LIST)<P.writes.lastIndexOf('delete C01ABC.ZDL'));
});
test('restore puts back missing effects and the list, and removes nothing',async()=>{
 const full={...base(),'C01ABC.ZDL':zdl(930,15970,9)};full[LIST]=list(['A.ZDL','B.ZDL','C01ABC.ZDL']);
 const now=base();now['NEW.ZDL']=zdl(40);now[LIST]=list(['A.ZDL','B.ZDL','NEW.ZDL']);const P=pedal(now);
 P.c.ZdlStrip={unzipAll:async()=>Object.entries(full).map(([n,d])=>({name:'files/'+n,data:Uint8Array.from(d)}))};
 P.c.$('fxRestoreFile').files=[{name:'b.zip',arrayBuffer:async()=>new ArrayBuffer(1)}];
 await P.c.fsRestore();
 same(P.files.get('C01ABC.ZDL'),full['C01ABC.ZDL']);assert.deepEqual(Array.from(P.list()).sort(),['A.ZDL','B.ZDL','C01ABC.ZDL','NEW.ZDL']);assert(P.files.has('NEW.ZDL'));
});
module.exports={pedal,zdl,list,LIST,base,src,between};

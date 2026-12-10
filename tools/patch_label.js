// Patch labels: an effect that does nothing to the sound and shows a patch's
// number and name on the pedal's screen. After a Program Change the pedal shows
// the patch's first effect, so a label there tells which patch is on.
//
// Made from the cab engine template (cab_loader.js): an identity cab with Mix
// defaulting to 0. Off, the engine leaves the signal untouched; on at Mix 0 it
// is exact dry. Only coefficient, picture, name and default bytes change.
// Patch n has its own effect ID, 900 - n (cab slots 216 down to 167; the cab
// loaders use slots 1-99), so a patch keeps its label when it is renamed.
(function(root){
'use strict';
const node=typeof module!=='undefined';
const CabLoader=node?require('./cab_loader.js'):root.CabLoader,CoverArt=node?require('./cover_art.js'):root.CoverArt;
const PATCHES=50,ENTRY=48,DEFAULT_AT=16;   // the effect's descriptor: 48-byte entries, the default at +16
function need(ok,msg){if(!ok)throw Error(msg);}
const patchNo=n=>{n=Number(n);need(Number.isInteger(n)&&n>=1&&n<=PATCHES,'Choose a patch from 1 to '+PATCHES+'.');return n;};
const slotOf=n=>217-patchNo(n),fxidOf=n=>900-patchNo(n);
const patchOfSlot=slot=>slot>=217-PATCHES&&slot<=216?217-slot:0;
const fileName=n=>'LBL'+String(patchNo(n)).padStart(2,'0')+'.ZDL';
// Is this file a label: its name and effect ID belong to the same patch.
function isLabel(file,info){const m=/^LBL(\d\d)\.ZDL$/i.exec(file);return !!m&&!!info&&info.gid===8&&+m[1]>=1&&+m[1]<=PATCHES&&info.fxid===900-m[1];}
function labelName(v){const s=String(v).trim().toUpperCase();need(/^[A-Z0-9][A-Z0-9 _-]{0,7}$/.test(s),'Use 1-8 letters (no accents), numbers, spaces or hyphens for the label.');return s;}
// The pedal shows at most 9 characters.
const pedalName=(n,name)=>(patchNo(n)+'-'+labelName(name)).slice(0,9).trim();
// pixels: 128x64, 1 = ink, row-major (cover_art.js). template: the manifest's generated.file.
async function make(template,manifest,n,name,pixels){
 const slot=slotOf(n),g=manifest.generated;name=labelName(name);
 need(g&&manifest.params[0]==='Mix'&&slot<=g.last,'Unsupported cab engine template.');
 need(pixels&&pixels.length===128*64,'Invalid label picture.');
 const cab={fir:Array.from({length:manifest.taps},(_,i)=>i?0:1),sos:Array.from({length:manifest.biquads},()=>[1,0,0,0,0]),gain:1};
 const {bytes,report}=await CabLoader.fillCab(template,manifest,slot,cab,'label');
 need(report.fxid===fxidOf(n),'Unexpected effect ID.');
 bytes.set(CoverArt.picture(manifest.cover,pixels),g.picture_offset);
 const at=g.name_offset,mix=at+ENTRY,v=new DataView(bytes.buffer,bytes.byteOffset),enc=new TextEncoder();
 need(String.fromCharCode(...bytes.slice(mix,mix+4))==='Mix\0'&&v.getUint32(mix+12,true)===100&&v.getUint32(mix+DEFAULT_AT,true)===100,'Unexpected cab engine descriptor.');
 v.setUint32(mix+DEFAULT_AT,0,true);
 bytes.fill(0,at,at+12);bytes.set(enc.encode(pedalName(n,name)),at);
 return {bytes,file:fileName(n),fxid:report.fxid,name};
}
// Browser only: number in a box, name beside it, the knob values' row left free below.
function draw(n,name){
 const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d',{willReadFrequently:true});
 const put=(t,x,y,w,h,color)=>{
  g.fillStyle=color;g.textBaseline='alphabetic';g.textAlign='left';
  for(let s=60;s>=6;s--){g.font='bold '+s+'px Arial, Helvetica, sans-serif';const m=g.measureText(t),tw=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,th=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent;
   if(tw<=w&&th<=h){g.fillText(t,Math.round(x+(w-tw)/2+m.actualBoundingBoxLeft),Math.round(y+(h-th)/2+m.actualBoundingBoxAscent));return;}}
 };
 g.fillStyle='#fff';g.fillRect(0,0,128,64);g.fillStyle='#000';g.fillRect(0,0,128,41);
 g.fillStyle='#fff';g.fillRect(3,3,31,35);put(String(n),5,6,27,29,'#000');put(String(name),37,5,88,31,'#fff');
 const d=g.getImageData(0,0,128,64).data,p=new Uint8Array(128*64);for(let i=0;i<p.length;i++)p[i]=d[4*i]<128?1:0;return p;
}
const api={PATCHES,slotOf,fxidOf,patchOfSlot,fileName,isLabel,labelName,pedalName,make,draw};
if(node)module.exports=api;else root.PatchLabel=api;
})(globalThis);

const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const L=require('../patch_label.js'),C=require('../cab_loader.js'),dir=path.join(__dirname,'../cab_template');
const manifest=JSON.parse(fs.readFileSync(path.join(dir,'cab.json'))),base=()=>fs.readFileSync(path.join(dir,manifest.generated.file)),g=manifest.generated;
const px=Uint8Array.from({length:128*64},(_,i)=>i<128*41?1:0);
test('each patch has its own ID and file, clear of the cab loaders\' slots',()=>{
 const ids=new Set(),files=new Set();
 for(let n=1;n<=50;n++){ids.add(L.fxidOf(n));files.add(L.fileName(n));assert.equal(C.cabFxid(L.slotOf(n)),L.fxidOf(n));assert.equal(L.patchOfSlot(L.slotOf(n)),n);assert(L.slotOf(n)>99);}
 assert.equal(ids.size,50);assert.equal(files.size,50);assert.equal(L.patchOfSlot(99),0);assert.throws(()=>L.slotOf(51));
});
test('a label is the cab engine with an identity cab, Mix 0, its own name and picture; no code byte changes',async()=>{
 for(const n of [1,7,50]){
  const {bytes,file,fxid}=await L.make(base(),manifest,n,'crunch',px),v=new DataView(bytes.buffer);
  assert.equal(bytes[0x40]|bytes[0x41]<<8,fxid);assert.equal(bytes[0x3c],8);assert(L.isLabel(file,{gid:8,fxid}));assert(!L.isLabel(file,{gid:8,fxid:fxid-1}));
  for(let i=0;i<manifest.taps;i++)assert.equal(v.getFloat32(g.fir_offset+4*i,true),i?0:1);
  for(let i=0;i<5*manifest.biquads;i++)assert.equal(v.getFloat32(g.sos_offset+4*i,true),i%5?0:1);
  assert.equal(v.getFloat32(g.gain_offset,true),1);assert.equal(v.getUint32(g.name_offset+48+16,true),0);
  assert.equal(String.fromCharCode(...bytes.slice(g.name_offset,g.name_offset+12)).replace(/\0+$/,''),L.pedalName(n,'crunch'));
  // against an ordinary cab in the same slot, only data areas differ
  const cab={fir:Array(32).fill(.5),sos:Array.from({length:6},()=>[1,0,0,0,0]),gain:2},ref=(await C.fillCab(base(),manifest,L.slotOf(n),cab,'ref')).bytes;
  const areas=[[g.picture_offset,manifest.cover.capacity],[g.name_offset,12],[g.name_offset+64,4],[g.gain_offset,4],[g.fir_offset,128],[g.sos_offset,120]];
  assert.equal(ref.length,bytes.length);
  for(let i=0;i<ref.length;i++)if(ref[i]!==bytes[i])assert(areas.some(([a,s])=>i>=a&&i<a+s),'byte '+i);
 }
});
test('names the pedal cannot show are refused',()=>{
 assert.equal(L.pedalName(12,'crunchy'),'12-CRUNCH');
 for(const bad of ['','ĐỘC TẤU','toolongname','a.b'])assert.throws(()=>L.labelName(bad));
});

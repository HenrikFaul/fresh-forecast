import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';

// This static, same-origin worker is the only resource allowed to compile
// the bundled decoder. It has no network access and cannot run JS eval.
const modes=new Set(['ATTRIBUTES','TRIANGLES','INDICES']);
const filters=new Set(['NONE','OCTAHEDRAL','QUATERNION','EXPONENTIAL','COLOR']);
self.onmessage=async({data})=>{
 const {id,count,stride,source,mode,filter}=data;
 try{
  if(!Number.isSafeInteger(count)||count<=0||!Number.isSafeInteger(stride)||stride<=0||
     count*stride>32*1024*1024||!(source instanceof Uint8Array)||!modes.has(mode)||
     (filter!==undefined&&!filters.has(filter)))throw new Error('Invalid mesh data');
  await MeshoptDecoder.ready;
  const decoded=new Uint8Array(count*stride);
  MeshoptDecoder.decodeGltfBuffer(decoded,count,stride,source,mode,filter);
  self.postMessage({id,decoded},[decoded.buffer]);
 }catch(e){self.postMessage({id,error:String(e?.message||e)});}
};

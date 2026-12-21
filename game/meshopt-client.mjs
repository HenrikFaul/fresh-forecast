// Adapt GLTFLoader's async decoder interface to the static, isolated worker.
// Copy just the compressed buffer view; never transfer GLTFLoader's source.
let worker,seq=0;
const pending=new Map();
function decoderWorker(){
 if(worker)return worker;
 const w=new Worker(new URL('meshopt-worker.js?v=20261221-carry2',document.baseURI));
 worker=w;
 w.onmessage=({data})=>{
  const task=pending.get(data.id);
  if(!task)return;
  pending.delete(data.id);clearTimeout(task.timer);
  if(data.error)task.reject(new Error(data.error));else task.resolve(data.decoded);
 };
 const onFailure=()=>{
  if(worker!==w)return;
  worker=null;w.terminate();
  for(const task of pending.values()){
   clearTimeout(task.timer);task.reject(new Error('3D mesh worker unavailable'));
  }
  pending.clear();
 };
 w.onerror=onFailure;
 w.onmessageerror=onFailure;
 return w;
}
export const MeshoptDecoder={
 get supported(){return typeof Worker==='function'&&typeof WebAssembly==='object';},
 decodeGltfBufferAsync(count,stride,view,mode,filter){
  return new Promise((resolve,reject)=>{
   const w=decoderWorker(),id=++seq,source=view.slice();
   const timer=setTimeout(()=>{pending.delete(id);reject(new Error('3D mesh decode timed out'));},20000);
   pending.set(id,{timer,resolve,reject});
   try{w.postMessage({id,count,stride,source,mode,filter},[source.buffer]);}
   catch(e){pending.delete(id);clearTimeout(timer);reject(e);}
  });
 }
};

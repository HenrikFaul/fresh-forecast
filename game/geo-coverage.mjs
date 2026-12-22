/** FF-223 demo: a local metre grid, never geocoded or joined to receipts. */
export const GRID = Object.freeze({id:'leda-coverage-grid-v1', synthetic:true,
  crs:'fictional-local-metres', cellMetres:200, width:5, height:3, directMetresPerMinute:80,
  graph:'synthetic-walk-v1', timeProfile:'static-demo', unit:'grid-cell-centre'});
const stores = {'FF-07':6,'FF-12':8,'FF-19':2,'FF-23':13};
const missing = 14, disconnected = 4;
const xy = i => [i % GRID.width, Math.floor(i / GRID.width)];
const all = Array.from({length:GRID.width*GRID.height},(_,i)=>i);
const edgeList = Object.freeze([
  [0,1,3],[1,2,3],[2,3,3],[0,5,3],[1,6,3],[2,7,3],[3,8,3],
  [5,6,3],[6,7,3],[7,8,2],[8,9,3],[5,10,3],[6,11,3],[7,12,4],[8,13,3],
  [10,11,3],[11,12,3],[12,13,3],
].map(([a,b,m])=>Object.freeze({a,b,minutes:m})));
function walk(start, closure) {
  const best = new Map([[start,0]]), pending = new Set(all);
  while (pending.size) {
    let pick, cost=Infinity;
    for(const i of pending) if((best.get(i)??Infinity)<cost) {pick=i;cost=best.get(i);}
    if(pick===undefined) break;
    pending.delete(pick);
    for(const {a,b,minutes} of edgeList) {
      if(closure&&a===7&&b===8) continue;
      const to=a===pick?b:b===pick?a:null;
      if(pending.has(to)&&cost+minutes<(best.get(to)??Infinity)) best.set(to,cost+minutes);
    }
  }
  return best;
}
export function coverage({a='FF-07',b='FF-12',minutes=5,mode='walk',closure=false}={}) {
  if(!Object.hasOwn(stores,a)||!Object.hasOwn(stores,b)||a===b
    ||![5,8,12].includes(minutes)||!['direct','walk'].includes(mode)||typeof closure!=='boolean') {
    throw new RangeError('Invalid coverage comparison');
  }
  const route=mode==='walk', closed=route&&closure;
  const times=[a,b].map(id=>route?walk(stores[id],closed):null);
  const storesAt=[stores[a],stores[b]];
  const rows=all.map((i)=>{
    const [x,y]=xy(i);
    const results=storesAt.map((start,which)=>{
      if(route&&i===missing) return {state:'unknown',reason:'unmapped',value:null};
      if(route&&!times[which].has(i)) return {state:'unreachable',reason:i===disconnected?'isolated':'no-path',value:null};
      const [px,py]=xy(start);
      const value=route?times[which].get(i):Math.hypot(x-px,y-py)*GRID.cellMetres;
      return {state:value<=(route?minutes:minutes*GRID.directMetresPerMinute)?'within':'outside',value};
    });
    const [l,r]=results.map(e=>e.state);
    const group=l==='unknown'||r==='unknown'?'unknown':l==='within'?(r==='within'?'shared':'left'):r==='within'?'right':'neither';
    return {id:'C'+String(i+1).padStart(2,'0'),x,y,stores:[a,b].filter(id=>stores[id]===i),results,group};
  });
  const counts={left:0,right:0,shared:0,neither:0,unknown:0};
  rows.forEach(r=>counts[r.group]++);
  const radiusMetres=route?null:minutes*GRID.directMetresPerMinute;
  return {source:GRID,selection:{a,b,minutes,mode,closure:closed,radiusMetres},measurement:'NOT_MEASURED',
    counts,total:rows.length,known:rows.length-counts.unknown,uniqueCovered:counts.left+counts.right+counts.shared,
    edges:route?edgeList.filter(({a,b})=>!(closed&&a===7&&b===8)):null,
    stores:storesAt.map(i=>({x:xy(i)[0],y:xy(i)[1]})),rows};
}

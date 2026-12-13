/** The only private PDF data retained here is a labelled PNG crop.
 * Do not use the shared paper thumbnail endpoint for a reader's own PDF.
 */
export type PrivateCrop = {url:string; label:string; caption:string; pageNumber:number};
export type LocalCrop = {crop:PrivateCrop|null; storage:"device"|"legacy"|"visit"};
type RecordValue = {title:string; crop:PrivateCrop};

const dbName = "pi-private-paper-figures-v2";
const legacyCache = "pi-private-paper-figures-v1";
const storeName = "crops";

// The non-secret view generation rotates on sign-out and account changes.
// Space and paper IDs keep unrelated documents separate in the same view.
export function currentFigureView() {
  try { return document.cookie.split(";").map(part=>part.trim()).find(part=>part.startsWith("pi_workspace_view="))||""; }
  catch { return null; }
}

export function clearPrivateCrops() {
  try { indexedDB.deleteDatabase(dbName); } catch { /* Storage disabled. */ }
}

// CacheStorage can lose its contents on the next WebKit navigation, even
// after a successful put. Resolve only once the IndexedDB transaction commits.
function transact<T>(mode:IDBTransactionMode, run:(store:IDBObjectStore)=>IDBRequest<T>) {
  return new Promise<T>((resolve,reject)=>{
    const open=indexedDB.open(dbName,1);
    let blocked=false;
    open.onblocked=()=>{blocked=true;reject(Error("storage_blocked"))};
    open.onerror=()=>reject(open.error);
    open.onupgradeneeded=()=>open.result.createObjectStore(storeName);
    open.onsuccess=()=>{
      const db=open.result;
      try {
        if(blocked)return;
        const tx=db.transaction(storeName,mode);
        const request=run(tx.objectStore(storeName));
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(tx.error);
      } catch(error){ reject(error); }
      finally { db.close(); }
    };
  });
}

function validCrop(record:RecordValue|undefined,title:string) {
  const crop=record?.crop;
  return record?.title===title&&typeof crop?.url==="string"&&crop.url.startsWith("data:image/png;base64,")&&
    typeof crop.label==="string"&&typeof crop.caption==="string"&&Number.isInteger(crop.pageNumber)&&crop.pageNumber>0?crop:null;
}

type PersistentStorage = Exclude<LocalCrop["storage"],"visit">;

// A reload can cancel an IndexedDB open even after a click was delivered.
// Record only which local entry to remove, synchronously, until confirmed.
// The workspace exit boundary clears these markers on an identity change.
function removalKey(view:string,path:string) {
  return "pi-figure-removal:"+JSON.stringify([view,path]);
}
const stores=["localStorage","sessionStorage"] as const;
function pendingRemoval(key:string) {
  for(const name of stores) {
    try {
      const storage=window[name].getItem(key);
      if(storage==="legacy"||storage==="device")return storage;
    } catch { /* Storage can be restricted independently. */ }
  }
  return null;
}
function markRemoval(key:string,storage:PersistentStorage) {
  for(const name of stores) {
    try { window[name].setItem(key,storage);return; }
    catch { /* Still attempt a direct deletion when Web Storage is off. */ }
  }
}
function forgetRemoval(key:string) {
  for(const name of stores) {
    try { window[name].removeItem(key); } catch { /* Storage disabled. */ }
  }
}

async function finishRemoval(view:string,path:string,storage:PersistentStorage) {
  const key=removalKey(view,path);
  if(storage==="legacy"){
    const cache=await caches.open(legacyCache);
    if(currentFigureView()!==view)throw Error("workspace_changed");
    await cache.delete(path);
  }else{
    await transact("readwrite",store=>store.delete([view,path]));
  }
  forgetRemoval(key);
}

export async function readPrivateCrop(path:string,title:string):Promise<LocalCrop|null> {
  const view=currentFigureView();
  if(view===null)throw Error("storage_unavailable");
  const key=[view,path];
  const pending=pendingRemoval(removalKey(view,path));
  if(pending){
    try { await finishRemoval(view,path,pending);return null; }
    catch { return view===currentFigureView()?{crop:null,storage:pending}:null; }
  }
  const record=await transact<RecordValue|undefined>("readonly",store=>store.get(key)).catch(()=>undefined);
  const crop=validCrop(record,title);
  if(key[0]!==currentFigureView())return null;
  if(crop)return {crop,storage:"device"};
  // Read the previous cache in place. No duplicate copy is created.
  if(!("caches" in window))return null;
  const response=await caches.match(path,{cacheName:legacyCache});
  const previous=validCrop(await response?.json(),title);
  return previous&&key[0]===currentFigureView()?{crop:previous,storage:"legacy"}:null;
}

export async function savePrivateCrop(path:string,title:string,crop:PrivateCrop,view:string|null,signal:AbortSignal) {
  if(view===null||pendingRemoval(removalKey(view,path)))throw Error("storage_unavailable");
  await transact("readwrite",store=>{
    signal.throwIfAborted();
    if(view===null||view!==currentFigureView())throw Error("workspace_changed");
    return store.put({title,crop},[view,path]);
  });
}

export async function removePrivateCrop(path:string,storage:LocalCrop["storage"]) {
  if(storage==="visit")return;
  const view=currentFigureView();
  if(view===null)throw Error("storage_unavailable");
  markRemoval(removalKey(view,path),storage);
  await finishRemoval(view,path,storage);
}

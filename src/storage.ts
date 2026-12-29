import { fresh, type Data } from "./model";
let db: IDBDatabase,
  revision = 0;
export async function load(): Promise<Data> {
  db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("stronglifts", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("log");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return new Promise((resolve, reject) => {
    const req = db.transaction("log").objectStore("log").get("state");
    req.onsuccess = () => {
      revision = req.result?.revision ?? 0;
      resolve(req.result?.data ?? fresh());
    };
    req.onerror = () => reject(req.error);
  });
}
export function persist(data: Data) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("log", "readwrite"),
      store = tx.objectStore("log");
    const read = store.get("state");
    let conflict = false;
    read.onsuccess = () => {
      if ((read.result?.revision ?? 0) !== revision) {
        conflict = true;
        tx.abort();
        return;
      }
      store.put({ revision: revision + 1, data }, "state");
    };
    tx.oncomplete = () => {
      revision++;
      resolve();
    };
    tx.onabort = () => reject(conflict ? "conflict" : "failed");
  });
}

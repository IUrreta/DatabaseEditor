import { get, set } from 'idb-keyval';

const DB_NAME = "SaveEditorDB";
const STORE_NAME = "recentFileHandles";
const DB_VERSION = 1; 

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "name" });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject("Error opening DB");
    });
}

export async function saveHandleToRecents(handle) {
    let recents = (await get('recentFiles')) || [];
    
    recents = recents.filter(r => r.name !== handle.name);
    
    const newEntry = {
        name: handle.name,
        handle: handle,
        lastOpened: new Date()
    };
    recents.unshift(newEntry);

    try {
        await set('recentFiles', recents);
    } catch (e) {
        // Old stored handles can become unserializable after a browser update; start the list over
        console.error("Could not write recents list, resetting it:", e);
        await set('recentFiles', [newEntry]);
    }
}

export async function getRecentHandles() {
    return (await get('recentFiles')) || [];
}

export async function removeRecentHandle(name) {
    let recents = (await get('recentFiles')) || [];
    recents = recents.filter(r => r.name !== name);
    await set('recentFiles', recents);
}

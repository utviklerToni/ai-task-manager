// Tracks in-flight task requests for the header save pill.
// idle -> saving (any request pending) -> saved (all succeeded, 2s) -> idle.
// If any request in a burst fails it goes straight back to idle: the failure
// toast covers it, and "Saved ✓" would be wrong.

export type SavePhase = 'idle' | 'saving' | 'saved';

const SAVED_VISIBLE_MS = 2000;

let phase: SavePhase = 'idle';
let pending = 0;
let failed = false;
let savedTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function setPhase(next: SavePhase) {
   phase = next;
   listeners.forEach((listener) => listener());
}

export function subscribeSaveStatus(listener: () => void) {
   listeners.add(listener);
   return () => {
      listeners.delete(listener);
   };
}

export const getSavePhase = () => phase;
export const getServerSavePhase = (): SavePhase => 'idle';

async function trackSave(request: Promise<Response>): Promise<Response> {
   clearTimeout(savedTimer);
   if (pending === 0) failed = false;
   pending++;
   setPhase('saving');
   try {
      const res = await request;
      if (!res.ok) failed = true;
      return res;
   } catch (error) {
      failed = true;
      throw error;
   } finally {
      pending--;
      if (pending === 0) {
         if (failed) {
            setPhase('idle');
         } else {
            setPhase('saved');
            savedTimer = setTimeout(() => setPhase('idle'), SAVED_VISIBLE_MS);
         }
      }
   }
}

/** fetch() for task requests; drives the header save pill. */
export function saveFetch(input: RequestInfo | URL, init?: RequestInit) {
   return trackSave(fetch(input, init));
}

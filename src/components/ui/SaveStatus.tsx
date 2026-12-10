'use client';

import { useSyncExternalStore } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { Loader2 } from 'lucide-react';
import {
   getSavePhase,
   getServerSavePhase,
   subscribeSaveStatus,
} from '@/lib/save-status';

// Header pill: "Saving…" while any task request is pending, "Saved ✓" for 2s,
// then fades out. Visual only: the task list's aria-live region already
// announces each change, so this would be a duplicate announcement.
export default function SaveStatus() {
   const phase = useSyncExternalStore(
      subscribeSaveStatus,
      getSavePhase,
      getServerSavePhase,
   );

   return (
      <div aria-hidden className='inline-grid min-w-[5.5rem] justify-items-end'>
         <AnimatePresence initial={false}>
            {phase !== 'idle' && (
               <m.span
                  key={phase}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.4 } }}
                  transition={{ duration: 0.15 }}
                  className={`col-start-1 row-start-1 pill inline-flex items-center gap-1.5 ${
                     phase === 'saving' ? 'tone-slate' : 'tone-green'
                  }`}
               >
                  {phase === 'saving' ? (
                     <>
                        <Loader2 className='w-3 h-3 animate-spin' />
                        Saving…
                     </>
                  ) : (
                     'Saved ✓'
                  )}
               </m.span>
            )}
         </AnimatePresence>
      </div>
   );
}

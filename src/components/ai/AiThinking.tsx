'use client';

import { useEffect, useState } from 'react';
import Skeleton from '@/components/ui/Skeleton';

interface AiThinkingProps {
   /** Number of ghost cards (2-3 reads well). */
   ghosts: number;
   /** "task" = title bar + pills (a task card); "line" = one row (a subtask). */
   variant: 'task' | 'line';
   /** Shown with the gradient shimmer. */
   label?: string;
   /** performance.now() when the request started, so switching tabs and
    *  remounting doesn't reset the counter. */
   startedAt: number;
   /** Omit to hide the Cancel button (e.g. while saving results). */
   onCancel?: () => void;
}

// Show the elapsed time only once the wait is long enough to notice.
const SHOW_ELAPSED_AFTER_S = 3;

export default function AiThinking({
   ghosts,
   variant,
   label = 'Claude is thinking…',
   startedAt,
   onCancel,
}: AiThinkingProps) {
   const [elapsed, setElapsed] = useState(0);

   // Real elapsed time. No fake progress, no timed "steps".
   useEffect(() => {
      const tick = () =>
         setElapsed(Math.floor((performance.now() - startedAt) / 1000));
      const id = setInterval(tick, 1000);
      return () => clearInterval(id);
   }, [startedAt]);

   return (
      <div className='space-y-3'>
         <div className='flex items-center justify-between gap-3'>
            <p className='text-sm font-medium'>
               {/* Announced once; the ticking seconds stay out of the live region. */}
               <span role='status' className='text-shimmer'>
                  {label}
               </span>
               {elapsed > SHOW_ELAPSED_AFTER_S && (
                  <span
                     aria-hidden
                     className='ml-2 text-xs text-content-muted tabular-nums'
                  >
                     {elapsed}s
                  </span>
               )}
            </p>
            {onCancel && (
               <button
                  type='button'
                  onClick={onCancel}
                  className='text-xs font-medium text-content-secondary hover:text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-2.5 py-1 transition-colors'
               >
                  Cancel
               </button>
            )}
         </div>

         <div aria-hidden className='space-y-2'>
            {Array.from({ length: ghosts }, (_, i) =>
               variant === 'task' ? (
                  <div
                     key={i}
                     className='bg-dark-card border border-dark-border rounded-lg p-3'
                  >
                     <Skeleton className={`h-3.5 ${i % 2 ? 'w-1/2' : 'w-2/3'}`} />
                     <div className='flex gap-2 mt-3'>
                        <Skeleton className='h-4 w-12 rounded-full' />
                        <Skeleton className='h-4 w-16 rounded-full' />
                        <Skeleton className='h-4 w-10 rounded-full' />
                     </div>
                  </div>
               ) : (
                  <div
                     key={i}
                     className='flex items-center gap-2 bg-dark-card border border-dark-border rounded-lg px-3 py-2.5'
                  >
                     <Skeleton className='h-1.5 w-1.5 rounded-full' />
                     <Skeleton
                        className={`h-3 ${['w-3/4', 'w-1/2', 'w-2/3'][i % 3]}`}
                     />
                  </div>
               ),
            )}
         </div>
      </div>
   );
}

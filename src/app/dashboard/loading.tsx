import Skeleton from '@/components/ui/Skeleton';

// Mirrors TaskList's layout (hero + stats, side panel, filters, card grid)
// so nothing jumps when the real page streams in.

function SkeletonTaskCard({ wide }: { wide: boolean }) {
   return (
      <div className='bg-dark-card border border-dark-border rounded-xl shadow-card p-4'>
         <div className='flex items-start gap-3'>
            {/* Status circle */}
            <Skeleton className='mt-0.5 w-6 h-6 rounded-full flex-shrink-0' />
            <div className='flex-1 min-w-0'>
               {/* Title bar */}
               <Skeleton className={`h-4 ${wide ? 'w-3/4' : 'w-1/2'}`} />
               {/* 3 pills: priority, status, category */}
               <div className='flex gap-2 mt-3'>
                  <Skeleton className='h-5 w-14 rounded-full' />
                  <Skeleton className='h-5 w-20 rounded-full' />
                  <Skeleton className='h-5 w-16 rounded-full' />
               </div>
               {/* Footer: status select + edit/delete */}
               <div className='border-t border-dark-border mt-3 pt-3 flex items-center justify-between'>
                  <Skeleton className='h-[30px] w-28 rounded-lg' />
                  <div className='flex gap-2'>
                     <Skeleton className='h-5 w-8' />
                     <Skeleton className='h-5 w-12' />
                  </div>
               </div>
            </div>
         </div>
      </div>
   );
}

export default function DashboardLoading() {
   return (
      <div className='max-w-7xl mx-auto' aria-busy='true'>
         <p role='status' className='sr-only'>
            Loading your tasks…
         </p>

         {/* ── Hero ── */}
         <div className='grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8'>
            <div className='flex flex-col gap-6'>
               <div>
                  <Skeleton className='h-3 w-28 mb-4' />
                  <Skeleton className='h-8 w-48 mb-2' />
                  <Skeleton className='h-8 w-32 mb-4' />
                  <Skeleton className='h-4 w-full max-w-md mb-2' />
                  <Skeleton className='h-4 w-2/3 max-w-sm' />
               </div>

               {/* Action buttons */}
               <div className='flex gap-3 mt-9'>
                  <Skeleton className='h-10 w-28 rounded-lg' />
                  <Skeleton className='h-10 w-36 rounded-lg' />
               </div>

               {/* Header stats: Total, In Progress, Done, To Do */}
               <div className='flex gap-8 px-1'>
                  {['w-10', 'w-16', 'w-10', 'w-12'].map((w, i) => (
                     <div key={i}>
                        <Skeleton className='h-8 w-8 mb-1.5' />
                        <Skeleton className={`h-3 ${w}`} />
                     </div>
                  ))}
               </div>
            </div>

            {/* Side panel (status carousel) */}
            <div className='flex flex-col gap-4'>
               <div className='bg-dark-card border border-dark-border rounded-xl shadow-card flex flex-col h-80'>
                  <div className='flex-shrink-0 flex gap-2 px-5 py-3.5 border-b border-dark-border'>
                     <Skeleton className='h-8 w-28 rounded-md' />
                     <Skeleton className='h-8 w-20 rounded-md' />
                     <Skeleton className='h-8 w-16 rounded-md' />
                  </div>
                  <div className='flex-1 min-h-0 divide-y divide-dark-border overflow-hidden'>
                     {['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5', 'w-3/5'].map(
                        (w, i) => (
                           <div key={i} className='px-5 py-3 flex items-center gap-3'>
                              <Skeleton className='w-1.5 h-1.5 rounded-full' />
                              <div className='flex-1'>
                                 <Skeleton className={`h-3.5 ${w}`} />
                              </div>
                              <Skeleton className='h-3 w-8' />
                              <Skeleton className='h-3 w-12' />
                           </div>
                        ),
                     )}
                  </div>
                  <div className='flex-shrink-0 px-5 py-3 border-t border-dark-border'>
                     <Skeleton className='h-3 w-32' />
                  </div>
               </div>
            </div>
         </div>

         <div className='border-t border-dark-border mb-6' />

         {/* ── Filters ── */}
         <div className='bg-dark-card border border-dark-border rounded-xl shadow-card p-4 mb-4 flex flex-wrap gap-3'>
            <Skeleton className='h-[34px] flex-1 min-w-[160px] rounded-lg' />
            <Skeleton className='h-[34px] w-28 rounded-lg' />
            <Skeleton className='h-[34px] w-32 rounded-lg' />
            <Skeleton className='h-[34px] w-36 rounded-lg' />
         </div>

         <Skeleton className='h-4 w-40 mb-3' />

         {/* ── Card grid ── */}
         <div className='grid gap-3 grid-cols-1 md:grid-cols-2 items-start'>
            {Array.from({ length: 6 }, (_, i) => (
               <SkeletonTaskCard key={i} wide={i % 3 !== 1} />
            ))}
         </div>
      </div>
   );
}

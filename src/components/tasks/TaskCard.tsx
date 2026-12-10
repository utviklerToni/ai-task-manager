'use client';

import { Subtask, Task, TaskStatus } from '@/types';
import { Bot, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AnimatePresence, m, useAnimationControls } from 'motion/react';
import { toast } from 'sonner';
import Select from '@/components/ui/Select';
import { saveFetch } from '@/lib/save-status';

interface TaskCardProps {
   task: Task;
   onStatusChange: (id: string, status: TaskStatus) => void;
   statusPending?: boolean;
   /** Increment to shake the card (e.g. a status change failed). */
   shakeSignal?: number;
   onEdit: () => void;
   onDelete: () => void;
}

// Pill tones (globals.css): Radix step 3 bg, step 6 border, step 11 text.
const priorityStyles = {
   high: 'pill tone-red',
   medium: 'pill tone-amber',
   low: 'pill tone-green',
};

const statusStyles = {
   todo: 'pill tone-slate',
   'in-progress': 'pill tone-indigo',
   done: 'pill tone-green',
};

const SHAKE = { x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.3 } };

export default function TaskCard({
   task,
   onStatusChange,
   statusPending = false,
   shakeSignal = 0,
   onEdit,
   onDelete,
}: TaskCardProps) {
   const [expanded, setExpanded] = useState(false);
   const [subtasks, setSubTasks] = useState<Subtask[]>(task.subtasks || []);
   const shake = useAnimationControls();
   const done = task.status === 'done';

   useEffect(() => {
      if (shakeSignal > 0) shake.start(SHAKE);
   }, [shakeSignal, shake]);

   const toggleSubtask = async (subtaskId: string) => {
      const previous = subtasks;
      const updated = subtasks.map((s) =>
         s.id === subtaskId ? { ...s, completed: !s.completed } : s,
      );
      setSubTasks(updated);

      try {
         const res = await saveFetch(`/api/tasks/${task.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subtasks: updated }),
         });
         if (!res.ok) throw new Error();
      } catch {
         setSubTasks(previous);
         toast.error("Couldn't update subtask");
      }
   };

   const completedCount = subtasks.filter((s) => s.completed).length;

   return (
      <m.div
         aria-busy={statusPending}
         animate={shake}
         className={`bg-dark-card border border-dark-border rounded-xl shadow-card p-4 transition-opacity ${done ? 'opacity-80' : ''}`}
      >
         <div className='flex items-start gap-3'>
            <button
               onClick={() =>
                  onStatusChange(
                     task.id,
                     task.status === 'done' ? 'todo' : 'done',
                  )
               }
               disabled={statusPending}
               className={`mt-0.5 w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors duration-200 disabled:cursor-not-allowed ${done ? 'bg-success border-success text-dark-page' : 'border-dark-border enabled:hover:border-accent-green'}`}
               aria-label={done ? 'Mark as todo' : 'Mark as done'}
            >
               {/* The check is drawn on (pathLength) as soon as the task is
                   marked done; the optimistic update makes this instant. */}
               <svg viewBox='0 0 24 24' className='w-3.5 h-3.5' aria-hidden>
                  <m.path
                     d='M5 12.5l4.5 4.5L19 7.5'
                     fill='none'
                     stroke='currentColor'
                     strokeWidth={3}
                     strokeLinecap='round'
                     strokeLinejoin='round'
                     initial={false}
                     animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
                     transition={{
                        pathLength: { duration: 0.3, ease: 'easeOut' },
                        opacity: { duration: 0.1 },
                     }}
                  />
               </svg>
            </button>

            {/* Content */}
            <div className='flex-1 min-w-0'>
               {/* Title row */}
               <h3
                  className={`font-medium text-sm transition-colors duration-300 ${
                     done ? 'text-content-muted' : 'text-content-primary'
                  }`}
               >
                  {/* Strikethrough drawn as an inline background, so it sweeps
                      left to right across every line of a wrapped title. */}
                  <m.span
                     className='bg-no-repeat [background-image:linear-gradient(currentColor,currentColor)] [background-position:0_55%]'
                     initial={false}
                     animate={{ backgroundSize: done ? '100% 1px' : '0% 1px' }}
                     transition={{ duration: 0.35, ease: 'easeOut' }}
                  >
                     {task.title}
                  </m.span>
                  {task.ai_generated && (
                     <span className='ml-2 inline-flex items-center gap-1 text-xs font-medium px-1.5 py-0.5 rounded-full border tone-purple'>
                        <Bot size={14} />
                        <span>AI</span>
                     </span>
                  )}
               </h3>

               {/* Description */}
               {task.description && (
                  <p className='text-xs text-content-muted mt-1'>
                     {task.description}
                  </p>
               )}

               {/* Badges */}
               <div className='flex flex-wrap gap-2 mt-2'>
                  <span className={priorityStyles[task.priority]}>
                     {task.priority}
                  </span>
                  {/* Old and new status pills share one grid cell and cross-fade. */}
                  <span className='inline-grid'>
                     <AnimatePresence initial={false}>
                        <m.span
                           key={task.status}
                           className={`${statusStyles[task.status]} col-start-1 row-start-1 justify-self-start`}
                           initial={{ opacity: 0 }}
                           animate={{ opacity: 1 }}
                           exit={{ opacity: 0 }}
                           transition={{ duration: 0.2 }}
                        >
                           {task.status}
                        </m.span>
                     </AnimatePresence>
                  </span>
                  <span className='pill tone-slate'>
                     {task.category}
                  </span>
                  {task.estimated_minutes && (
                     <span className='pill tone-cyan'>
                        ⏱ {task.estimated_minutes}m
                     </span>
                  )}
               </div>

               {/* Footer row */}
               <div className='border-t border-dark-border mt-3 pt-3 flex items-center justify-between'>
                  <div className='flex items-center gap-2'>
                     <Select<TaskStatus>
                        aria-label='Task status'
                        size='xs'
                        value={task.status}
                        onValueChange={(status) =>
                           onStatusChange(task.id, status)
                        }
                        disabled={statusPending}
                        options={[
                           { value: 'todo', label: 'To Do' },
                           { value: 'in-progress', label: 'In Progress' },
                           { value: 'done', label: 'Done' },
                        ]}
                     />
                     {statusPending && (
                        <Loader2
                           className='w-3.5 h-3.5 animate-spin text-content-muted'
                           aria-hidden
                        />
                     )}
                  </div>

                  <div className='flex items-center gap-1'>
                     <button
                        onClick={onEdit}
                        className='text-xs text-content-secondary hover:text-accent-indigo px-2 py-1 rounded hover:bg-dark-hover transition-colors'
                     >
                        Edit
                     </button>
                     <button
                        onClick={onDelete}
                        className='text-xs text-content-secondary hover:text-accent-red px-2 py-1 rounded hover:bg-dark-hover transition-colors'
                     >
                        Delete
                     </button>
                  </div>
               </div>

               {/* Subtasks */}
               {subtasks.length > 0 && (
                  <div className='mt-3'>
                     <button
                        onClick={() => setExpanded(!expanded)}
                        className='text-xs text-content-muted hover:text-content-primary flex items-center gap-1'
                     >
                        {expanded ? '▼' : '▶'} Subtasks ({completedCount}/
                        {subtasks.length})
                     </button>

                     {expanded && (
                        <div className='mt-2 space-y-1.5'>
                           {subtasks.map((subtask) => (
                              <label
                                 key={subtask.id}
                                 className='flex items-center gap-2 cursor-pointer'
                              >
                                 <input
                                    type='checkbox'
                                    checked={subtask.completed}
                                    onChange={() => toggleSubtask(subtask.id)}
                                    className='rounded accent-[var(--indigo-9)]'
                                 />
                                 <span
                                    className={`text-xs ${subtask.completed ? 'line-through text-content-muted' : 'text-content-secondary'}`}
                                 >
                                    {subtask.title}
                                 </span>
                              </label>
                           ))}
                        </div>
                     )}
                  </div>
               )}
            </div>
         </div>
      </m.div>
   );
}

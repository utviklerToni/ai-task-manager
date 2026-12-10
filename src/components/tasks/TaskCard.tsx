'use client';

import { Subtask, Task, TaskStatus } from '@/types';
import { Bot, Loader2 } from 'lucide-react';
import { CSSProperties, useState } from 'react';
import toast from 'react-hot-toast';
import Select from '@/components/ui/Select';

interface TaskCardProps {
   task: Task;
   onStatusChange: (id: string, status: TaskStatus) => void;
   statusPending?: boolean;
   /** Set for freshly AI-created cards: their place in the staggered entrance. */
   enterIndex?: number;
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
   'in-progress': 'pill tone-blue',
   done: 'pill tone-green',
};

export default function TaskCard({
   task,
   onStatusChange,
   statusPending = false,
   enterIndex,
   onEdit,
   onDelete,
}: TaskCardProps) {
   const [expanded, setExpanded] = useState(false);
   const [subtasks, setSubTasks] = useState<Subtask[]>(task.subtasks || []);

   const toggleSubtask = async (subtaskId: string) => {
      const previous = subtasks;
      const updated = subtasks.map((s) =>
         s.id === subtaskId ? { ...s, completed: !s.completed } : s,
      );
      setSubTasks(updated);

      const res = await fetch(`/api/tasks/${task.id}`, {
         method: 'PATCH',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ subtasks: updated }),
      });
      if (!res.ok) {
         setSubTasks(previous);
         toast.error('Failed to update subtask');
      }
   };

   const completedCount = subtasks.filter((s) => s.completed).length;

   return (
      <div
         aria-busy={statusPending}
         style={
            enterIndex !== undefined
               ? ({ '--i': enterIndex } as CSSProperties)
               : undefined
         }
         className={`bg-dark-card border border-dark-border rounded-xl shadow-card p-4 transition-all ${enterIndex !== undefined ? 'animate-enter' : ''} ${task.status === 'done' ? 'opacity-80' : ''}`}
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
               className={`mt-0.5 w-6 h-6 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors disabled:cursor-not-allowed ${task.status === 'done' ? 'bg-success border-success text-dark-page' : 'border-dark-border enabled:hover:border-accent-green'}`}
               aria-label={
                  task.status === 'done' ? 'Mark as todo' : 'Mark as done'
               }
            >
               {statusPending ? (
                  <Loader2 className='w-3.5 h-3.5 animate-spin' aria-hidden />
               ) : (
                  task.status === 'done' && <span className='text-xs'>✓</span>
               )}
            </button>

            {/* Content */}
            <div className='flex-1 min-w-0'>
               {/* Title row */}
               <h3
                  className={`font-medium text-content-primary text-sm ${
                     task.status === 'done'
                        ? 'line-through text-content-muted'
                        : ''
                  }`}
               >
                  {task.title}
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
                  <span className={statusStyles[task.status]}>
                     {task.status}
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
                        className='text-xs text-content-secondary hover:text-accent-blue px-2 py-1 rounded hover:bg-dark-hover transition-colors'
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
                                    className='rounded accent-[var(--blue-9)]'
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
      </div>
   );
}

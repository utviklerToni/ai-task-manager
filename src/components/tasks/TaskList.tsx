'use client';

import { Task, TaskFilters, TaskPriority, TaskStatus } from '@/types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { toast } from 'sonner';
import { saveFetch } from '@/lib/save-status';
import AnimatedNumber from '../ui/AnimatedNumber';
import TaskForm from './TaskForm';
import TaskCard from './TaskCard';
import AiAssistant from '../ai/AiAssistant';
import RandomQuote from '../ui/RandomQuote';
import Select from '../ui/Select';

const STATUS_TABS: {
   key: TaskStatus;
   label: string;
   dot: string;
}[] = [
   { key: 'in-progress', label: 'In Progress', dot: 'bg-accent-amber' },
   { key: 'todo', label: 'To Do', dot: 'bg-accent-indigo' },
   { key: 'done', label: 'Done', dot: 'bg-accent-green' },
];

const STATUS_LABEL: Record<TaskStatus, string> = {
   todo: 'To Do',
   'in-progress': 'In Progress',
   done: 'Done',
};

// First render: stagger the first few items, render the rest immediately.
const INTRO_STAGGER_S = 0.04;
const INTRO_MAX_ITEMS = 8;
// Toasts with Undo stay 6s; Retry errors stay until dismissed.
const UNDO_TOAST_MS = 6000;
// One Retry toast per task: a repeat failure updates it, a success clears it.
const statusErrorToastId = (taskId: string) => `status-error-${taskId}`;

const introProps = (introDone: boolean, index: number, delay = 0) => ({
   initial:
      !introDone && index >= INTRO_MAX_ITEMS
         ? (false as const)
         : { opacity: 0, y: 8 },
   animate: {
      opacity: 1,
      y: 0,
      transition: {
         duration: 0.25,
         delay: !introDone ? index * INTRO_STAGGER_S : delay,
      },
   },
   exit: { opacity: 0, scale: 0.96, transition: { duration: 0.15 } },
});

interface PendingDelete {
   task: Task;
   index: number;
   toastId: string | number;
}

interface TaskListProps {
   initialTasks: Task[];
   userName?: string;
}

export default function TaskList({ initialTasks, userName }: TaskListProps) {
   const [tasks, setTasks] = useState<Task[]>(initialTasks);
   const [filters, setFilters] = useState<TaskFilters>({
      status: 'all',
      priority: 'all',
      category: 'all',
      search: '',
   });
   const [showForm, setShowForm] = useState(false);
   const [editTask, setEditTask] = useState<Task | null>(null);
   const [showAi, setShowAi] = useState(false);
   const [tabIndex, setTabIndex] = useState(0);
   // Tasks with a status PATCH in flight. The ref gives a synchronous guard
   // against double clicks; the state drives the card's pending UI.
   const pendingStatusRef = useRef<Set<string>>(new Set());
   const [pendingStatusIds, setPendingStatusIds] = useState<Set<string>>(
      new Set(),
   );
   // Position of each task in the latest AI batch, for the staggered entrance.
   const [enterOrder, setEnterOrder] = useState<Map<string, number>>(
      new Map(),
   );
   // Per-task counter; bumping it shakes that card.
   const [shakeSignals, setShakeSignals] = useState<Record<string, number>>(
      {},
   );
   // Screen-reader announcements (the aria-live region below).
   const [announcement, setAnnouncement] = useState({ id: 0, text: '' });
   // False during the first render, so only the intro gets the stagger.
   const [introDone, setIntroDone] = useState(false);
   // Deleted tasks waiting for their Undo toast to close.
   const pendingDeletes = useRef<Map<string, PendingDelete>>(new Map());
   // Latest tasks for callbacks that run later (toast Undo/Retry buttons).
   const tasksRef = useRef(tasks);

   useEffect(() => {
      tasksRef.current = tasks;
   }, [tasks]);

   useEffect(() => {
      const id = requestAnimationFrame(() => setIntroDone(true));
      return () => cancelAnimationFrame(id);
   }, []);

   // Send pending deletes if the page goes away or the list unmounts before
   // their toasts close. keepalive lets the request outlive the page.
   useEffect(() => {
      const pending = pendingDeletes.current;
      const flush = () => {
         const entries = [...pending];
         pending.clear();
         for (const [id, { toastId }] of entries) {
            fetch(`/api/tasks/${id}`, { method: 'DELETE', keepalive: true }).catch(
               () => {},
            );
            toast.dismiss(toastId);
         }
      };
      window.addEventListener('pagehide', flush);
      return () => {
         window.removeEventListener('pagehide', flush);
         flush();
      };
   }, []);

   const announce = (text: string) =>
      setAnnouncement((a) => ({ id: a.id + 1, text }));

   const firstName =
      userName?.split(' ')[0] || userName?.split('@')[0] || 'there';

   const currentTab = STATUS_TABS[tabIndex];

   const stats = useMemo(
      () => ({
         total: tasks.length,
         todo: tasks.filter((t) => t.status === 'todo').length,
         inProgress: tasks.filter((t) => t.status === 'in-progress').length,
         done: tasks.filter((t) => t.status === 'done').length,
      }),
      [tasks],
   );

   const carouselTasks = useMemo(
      () => tasks.filter((t) => t.status === currentTab.key),
      [tasks, currentTab],
   );

   const filtered = useMemo(() => {
      return tasks.filter((t) => {
         if (filters.status !== 'all' && t.status !== filters.status)
            return false;
         if (filters.priority !== 'all' && t.priority !== filters.priority)
            return false;
         if (filters.category !== 'all' && t.category !== filters.category)
            return false;
         if (
            filters.search &&
            !t.title.toLowerCase().includes(filters.search.toLowerCase())
         )
            return false;
         return true;
      });
   }, [tasks, filters]);

   const categories = useMemo(
      () => ['all', ...Array.from(new Set(tasks.map((t) => t.category)))],
      [tasks],
   );

   const handleCreate = async (data: Partial<Task>) => {
      const res = await saveFetch('/api/tasks', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(data),
      });
      if (!res.ok) {
         toast.error('Failed to create task');
         return;
      }
      const json = await res.json();
      if (json.task) {
         setTasks((prev) => [json.task, ...prev]);
         setShowForm(false);
         toast.success('Task created');
         announce(`Created “${json.task.title}”.`);
      }
   };

   const handleUpdate = async (id: string, data: Partial<Task>) => {
      const res = await saveFetch(`/api/tasks/${id}`, {
         method: 'PATCH',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(data),
      });
      if (!res.ok) {
         toast.error('Failed to update task');
         return;
      }
      const json = await res.json();
      if (json.task) {
         setTasks((prev) => prev.map((t) => (t.id === id ? json.task : t)));
         setEditTask(null);
         toast.success('Task updated');
         announce(`Saved changes to “${json.task.title}”.`);
      }
   };

   const restoreTask = ({ task, index }: PendingDelete) =>
      setTasks((prev) =>
         prev.some((t) => t.id === task.id)
            ? prev
            : [...prev.slice(0, index), task, ...prev.slice(index)],
      );

   // Runs when the Undo toast closes (timeout, swipe or close button).
   const commitDelete = async (id: string) => {
      const pending = pendingDeletes.current.get(id);
      if (!pending) return; // undone, or already flushed
      pendingDeletes.current.delete(id);
      try {
         const res = await saveFetch(`/api/tasks/${id}`, { method: 'DELETE' });
         if (!res.ok) throw new Error();
      } catch {
         restoreTask(pending);
         toast.error("Couldn't delete task");
         announce(`Couldn't delete “${pending.task.title}”. It's back in the list.`);
      }
   };

   const undoDelete = (id: string) => {
      const pending = pendingDeletes.current.get(id);
      if (!pending) return;
      pendingDeletes.current.delete(id);
      restoreTask(pending);
      announce(`Restored “${pending.task.title}”.`);
   };

   // Hide now, delete for real only when the Undo toast closes.
   const handleDelete = (task: Task) => {
      const index = tasksRef.current.findIndex((t) => t.id === task.id);
      if (index === -1 || pendingDeletes.current.has(task.id)) return;
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      const toastId = toast('Task deleted', {
         duration: UNDO_TOAST_MS,
         action: { label: 'Undo', onClick: () => undoDelete(task.id) },
         onAutoClose: () => commitDelete(task.id),
         onDismiss: () => commitDelete(task.id),
      });
      pendingDeletes.current.set(task.id, { task, index, toastId });
      announce(`Deleted “${task.title}”. Undo is available for 6 seconds.`);
   };

   const setStatusPending = (id: string, pending: boolean) => {
      if (pending) pendingStatusRef.current.add(id);
      else pendingStatusRef.current.delete(id);
      setPendingStatusIds(new Set(pendingStatusRef.current));
   };

   const handleStatusChange = async (
      id: string,
      status: TaskStatus,
      { isUndo = false }: { isUndo?: boolean } = {},
   ) => {
      // Ignore new changes while this task's previous PATCH is still pending.
      if (pendingStatusRef.current.has(id)) return;
      // Read through the ref: Undo/Retry run from toasts after re-renders.
      const task = tasksRef.current.find((t) => t.id === id);
      if (!task || task.status === status) return;
      const previousStatus = task.status;
      const label = STATUS_LABEL[status];

      setStatusPending(id, true);
      // Optimistic update: card, stats and status panel all read from `tasks`.
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));

      try {
         const res = await saveFetch(`/api/tasks/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status }),
         });
         if (!res.ok) throw new Error('Failed to update task');
         const json = await res.json();
         if (json.task) {
            setTasks((prev) => prev.map((t) => (t.id === id ? json.task : t)));
         }
         // An earlier failure's Retry toast is stale now.
         toast.dismiss(statusErrorToastId(id));
         if (isUndo) {
            toast(`Moved back to ${label}`);
            announce(`Moved “${task.title}” back to ${label}.`);
         } else {
            toast.success(`Moved to ${label}`, {
               duration: UNDO_TOAST_MS,
               action: {
                  label: 'Undo',
                  onClick: () =>
                     handleStatusChange(id, previousStatus, { isUndo: true }),
               },
            });
            announce(`Moved “${task.title}” to ${label}.`);
         }
      } catch {
         setTasks((prev) =>
            prev.map((t) =>
               t.id === id ? { ...t, status: previousStatus } : t,
            ),
         );
         setShakeSignals((s) => ({ ...s, [id]: (s[id] ?? 0) + 1 }));
         toast.error("Couldn't update task", {
            id: statusErrorToastId(id),
            duration: Infinity,
            closeButton: true,
            action: {
               label: 'Retry',
               onClick: () => handleStatusChange(id, status, { isUndo }),
            },
         });
         announce(`Couldn't update “${task.title}”. It's back in ${STATUS_LABEL[previousStatus]}.`);
      } finally {
         setStatusPending(id, false);
      }
   };

   // `done` is false when some AI tasks failed to save: keep the panel open
   // so its Retry button stays reachable.
   const handleAiTasksCreated = (newTasks: Task[], done: boolean) => {
      setEnterOrder(new Map(newTasks.map((t, i) => [t.id, i])));
      setTasks((prev) => [...newTasks, ...prev]);
      if (done) setShowAi(false);
      announce(
         `Created ${newTasks.length} task${newTasks.length > 1 ? 's' : ''} with AI.`,
      );
   };

   return (
      <div className='max-w-7xl mx-auto'>
         {/* ── Hero ── */}
         <div className='grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8'>
            {/* Left — welcome + quote + actions */}
            <div className='flex flex-col gap-6'>
               <div>
                  <p className='text-xs text-content-muted uppercase tracking-widest mb-4'>
                     AI Task Manager
                  </p>
                  <h1 className='text-3xl font-bold text-content-primary leading-snug mb-4'>
                     Welcome back,
                     <br />
                     {firstName}.
                  </h1>
                  <RandomQuote />
               </div>

               {/* Action buttons */}
               <div className='flex gap-3 mt-9'>
                  <button
                     onClick={() => {
                        setShowForm(true);
                        setEditTask(null);
                        setShowAi(false);
                     }}
                     className='bg-primary hover:bg-primary-hover text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors'
                  >
                     + New Task
                  </button>
                  <button
                     onClick={() => {
                        setShowAi(!showAi);
                        setShowForm(false);
                        setEditTask(null);
                     }}
                     className='flex items-center gap-2 text-content-primary hover:text-accent-purple text-sm font-medium px-5 py-2.5 rounded-lg transition-colors'
                  >
                     <span className='text-base leading-none'>
                        <Bot size={18} />
                     </span>
                     <span>AI Assistant</span>
                  </button>
               </div>

               {/* Stats below carousel */}
               <div className='flex gap-8 px-1'>
                  <div>
                     <p className='text-2xl font-bold text-content-primary'>
                        <AnimatedNumber value={stats.total} />
                     </p>
                     <p className='text-xs text-content-muted mt-0.5'>Total</p>
                  </div>
                  <div>
                     <p className='text-2xl font-bold text-accent-amber'>
                        <AnimatedNumber value={stats.inProgress} />
                     </p>
                     <p className='text-xs text-content-muted mt-0.5'>
                        In Progress
                     </p>
                  </div>
                  <div>
                     <p className='text-2xl font-bold text-accent-green'>
                        <AnimatedNumber value={stats.done} />
                     </p>
                     <p className='text-xs text-content-muted mt-0.5'>Done</p>
                  </div>
                  <div>
                     <p className='text-2xl font-bold text-accent-indigo'>
                        <AnimatedNumber value={stats.todo} />
                     </p>
                     <p className='text-xs text-content-muted mt-0.5'>To Do</p>
                  </div>
               </div>
            </div>

            {/* Right — carousel */}
            <div className='flex flex-col gap-4'>
               <div className='bg-dark-card border border-dark-border rounded-xl shadow-card flex flex-col h-80'>
                  {/* Carousel header */}
                  <div className='flex-shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-dark-border'>
                     <div className='flex gap-1'>
                        {STATUS_TABS.map((tab, i) => (
                           <button
                              key={tab.key}
                              onClick={() => setTabIndex(i)}
                              className={`text-sm px-3 py-1.5 rounded-md font-medium transition-colors ${
                                 i === tabIndex
                                    ? 'bg-dark-hover text-content-primary'
                                    : 'text-content-muted hover:text-content-secondary'
                              }`}
                           >
                              {tab.label}
                              <span className='ml-1.5 tabular-nums opacity-80'>
                                 {
                                    tasks.filter((t) => t.status === tab.key)
                                       .length
                                 }
                              </span>
                           </button>
                        ))}
                     </div>
                  </div>

                  {/* Task rows */}
                  {/* layoutScroll: layout animations measure correctly when scrolled. */}
                  <m.div
                     layoutScroll
                     className='relative flex-1 overflow-y-auto min-h-0 divide-y divide-dark-border'
                  >
                     {carouselTasks.length === 0 && (
                        <div className='flex items-center justify-center py-12'>
                           <p className='text-content-muted text-sm'>
                              No {currentTab.label.toLowerCase()} tasks
                           </p>
                        </div>
                     )}
                     <AnimatePresence mode='popLayout'>
                        {carouselTasks.map((task, i) => (
                           <m.div
                              key={task.id}
                              layout
                              {...introProps(introDone, i)}
                              className='px-5 py-3 flex items-center gap-3 hover:bg-dark-hover transition-colors group cursor-default'
                           >
                              <span
                                 className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${currentTab.dot}`}
                              />
                              <span className='text-sm text-content-primary flex-1 truncate'>
                                 {task.title}
                              </span>
                              <div className='flex items-center gap-2 flex-shrink-0'>
                                 {task.estimated_minutes && (
                                    <span className='text-xs text-content-muted tabular-nums'>
                                       {task.estimated_minutes}m
                                    </span>
                                 )}
                                 <span
                                    className={`text-xs font-medium ${
                                       task.priority === 'high'
                                          ? 'text-accent-red'
                                          : task.priority === 'medium'
                                            ? 'text-accent-amber'
                                            : 'text-accent-green'
                                    }`}
                                 >
                                    {task.priority}
                                 </span>
                              </div>
                           </m.div>
                        ))}
                     </AnimatePresence>
                  </m.div>

                  {/* Footer count */}
                  <div className='flex-shrink-0 px-5 py-3 border-t border-dark-border'>
                     <p className='text-xs text-content-muted'>
                        {carouselTasks.length}{' '}
                        {carouselTasks.length === 1 ? 'task' : 'tasks'} ·{' '}
                        {currentTab.label}
                     </p>
                  </div>
               </div>
            </div>
         </div>

         {/* ── Divider ── */}
         <div className='border-t border-dark-border mb-6' />

         {/* AI assistant panel */}
         {showAi && (
            <div className='mb-4'>
               <AiAssistant onTasksCreated={handleAiTasksCreated} />
            </div>
         )}

         {/* ── Filters ── */}
         <div className='bg-dark-card border border-dark-border rounded-xl shadow-card p-4 mb-4 flex flex-wrap gap-3'>
            <input
               type='text'
               placeholder='Search tasks...'
               value={filters.search}
               onChange={(e) =>
                  setFilters((f) => ({ ...f, search: e.target.value }))
               }
               className='bg-dark-input text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-3 py-1.5 text-sm flex-1 min-w-[160px] placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent transition-colors'
            />

            <Select<TaskStatus | 'all'>
               aria-label='Filter by status'
               value={filters.status ?? 'all'}
               onValueChange={(status) => setFilters((f) => ({ ...f, status }))}
               options={[
                  { value: 'all', label: 'All status' },
                  { value: 'todo', label: 'To Do' },
                  { value: 'in-progress', label: 'In Progress' },
                  { value: 'done', label: 'Done' },
               ]}
            />

            <Select<TaskPriority | 'all'>
               aria-label='Filter by priority'
               value={filters.priority ?? 'all'}
               onValueChange={(priority) =>
                  setFilters((f) => ({ ...f, priority }))
               }
               options={[
                  { value: 'all', label: 'All priorities' },
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
               ]}
            />

            <Select
               aria-label='Filter by category'
               value={filters.category ?? 'all'}
               onValueChange={(category) =>
                  setFilters((f) => ({ ...f, category }))
               }
               options={categories.map((c) => ({
                  value: c,
                  label: c === 'all' ? 'All categories' : c,
               }))}
            />
         </div>

         {/* Results count */}
         <p className='text-sm text-content-muted mb-3'>
            Showing {filtered.length} of {tasks.length} tasks
         </p>

         {/* Empty state */}
         {filtered.length === 0 && (
            <div className='text-center py-16 bg-dark-card rounded-xl border border-dark-border'>
               <p className='text-4xl mb-3'>📋</p>
               <p className='font-medium text-content-primary'>
                  No tasks found
               </p>
               <p className='text-sm text-content-muted mt-1'>
                  {tasks.length === 0
                     ? 'Create your first task to get started'
                     : 'Try adjusting your filters'}
               </p>
            </div>
         )}

         {/* Task grid */}
         <div className='relative grid gap-3 grid-cols-1 md:grid-cols-2 items-start'>
            <AnimatePresence mode='popLayout'>
               {filtered.map((task, i) => (
                  <m.div
                     key={task.id}
                     layout
                     // AI batches stagger in; other new cards enter at once.
                     {...introProps(introDone, i, (enterOrder.get(task.id) ?? 0) * 0.07)}
                  >
                     <TaskCard
                        task={task}
                        onStatusChange={handleStatusChange}
                        statusPending={pendingStatusIds.has(task.id)}
                        shakeSignal={shakeSignals[task.id]}
                        onEdit={() => setEditTask(task)}
                        onDelete={() => handleDelete(task)}
                     />
                  </m.div>
               ))}
            </AnimatePresence>
         </div>

         {/* Announces status changes, deletes and restores. */}
         <div aria-live='polite' aria-atomic='true' className='sr-only'>
            <p key={announcement.id}>{announcement.text}</p>
         </div>

         {(showForm || editTask) && (
            <div className='fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4'>
               <div className='bg-dark-card border border-dark-border rounded-xl shadow-card w-full max-w-lg max-h-[90vh] overflow-y-auto'>
                  <div className='flex items-center justify-between p-5 border-b border-dark-border'>
                     <h2 className='font-semibold text-content-primary'>
                        {editTask ? 'Edit task' : 'New task'}
                     </h2>
                     <button
                        onClick={() => {
                           setShowForm(false);
                           setEditTask(null);
                        }}
                        className='text-content-muted hover:text-content-primary transition-colors p-1 rounded hover:bg-dark-hover'
                     >
                        <X className='w-4 h-4' />
                     </button>
                  </div>
                  <div className='p-5'>
                     <TaskForm
                        task={editTask || undefined}
                        onSubmit={
                           editTask
                              ? (data) => handleUpdate(editTask.id, data)
                              : handleCreate
                        }
                        onCancel={() => {
                           setShowForm(false);
                           setEditTask(null);
                        }}
                     />
                  </div>
               </div>
            </div>
         )}

      </div>
   );
}

'use client';

import { CSSProperties, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Task, TaskPriority, TaskStatus } from '@/types';
import { isAbortError } from '@/lib/abort';
import AiUsageWarning from '@/components/ai/AiUsageWarning';
import AiThinking from '@/components/ai/AiThinking';
import Select from '@/components/ui/Select';

interface TaskFormProps {
   task?: Task;
   onSubmit: (data: Partial<Task>) => Promise<void>;
   onCancel: () => void;
}

const inputClass =
   'w-full bg-dark-input text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-3 py-2 text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent transition-colors';

const labelClass = 'block text-sm text-content-secondary mb-1.5';

const CATEGORY_OPTIONS = [
   { value: 'general', label: 'General' },
   { value: 'work', label: 'Work' },
   { value: 'personal', label: 'Personal' },
   { value: 'health', label: 'Health' },
   { value: 'learning', label: 'Learning' },
];

export default function TaskForm({ task, onSubmit, onCancel }: TaskFormProps) {
   const [title, setTitle] = useState(task?.title || '');
   const [description, setDescription] = useState(task?.description || '');
   const [priority, setPriority] = useState<TaskPriority>(
      task?.priority || 'medium',
   );
   const [status, setStatus] = useState<TaskStatus>(task?.status || 'todo');
   const [category, setCategory] = useState(task?.category || 'general');
   const [estimatedMinutes, setEstimatedMinutes] = useState(
      task?.estimated_minutes?.toString() || '',
   );
   const [loading, setLoading] = useState(false);
   // Keep a custom category (e.g. from the AI assistant) selectable when editing.
   const categoryOptions =
      task?.category && !CATEGORY_OPTIONS.some((o) => o.value === task.category)
         ? [...CATEGORY_OPTIONS, { value: task.category, label: task.category }]
         : CATEGORY_OPTIONS;
   const [aiLoading, setAiLoading] = useState(false);
   const [aiStartedAt, setAiStartedAt] = useState(0);
   const [aiError, setAiError] = useState('');
   const [aiSuggestion, setAiSuggestion] = useState<{
      priority?: TaskPriority;
      estimated_minutes?: number;
      message?: string;
   } | null>(null);
   const aiAbort = useRef<AbortController | null>(null);

   // Closing the modal cancels an in-flight suggestion.
   useEffect(() => () => aiAbort.current?.abort(), []);

   const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!title.trim()) return;
      setLoading(true);

      await onSubmit({
         title: title.trim(),
         description: description.trim() || undefined,
         priority,
         status,
         category,
         estimated_minutes: estimatedMinutes
            ? parseInt(estimatedMinutes)
            : undefined,
      });

      setLoading(false);
   };

   const handleAiSuggest = async () => {
      if (!title.trim()) return;
      const controller = new AbortController();
      aiAbort.current = controller;
      setAiStartedAt(performance.now());
      setAiLoading(true);
      setAiError('');
      setAiSuggestion(null);

      try {
         const res = await fetch('/api/ai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'priority', title, description }),
            signal: controller.signal,
         });
         const data = await res.json();
         if (controller.signal.aborted) return;
         if (!res.ok) {
            throw new Error(data.error || 'AI suggestion failed. Try again.');
         }
         if (data.priority) setPriority(data.priority);
         if (data.estimated_minutes)
            setEstimatedMinutes(data.estimated_minutes.toString());
         setAiSuggestion(data);
      } catch (error) {
         // A cancelled request is not an error: no message, no toast.
         if (!isAbortError(error)) {
            const message = error instanceof Error
               ? error.message
               : 'AI suggestion failed. Try again.';
            setAiError(message);
            toast.error(message);
         }
      } finally {
         if (aiAbort.current === controller) {
            aiAbort.current = null;
            setAiLoading(false);
         }
      }
   };

   return (
      <form onSubmit={handleSubmit} className='space-y-3'>
            <div>
               <label className={labelClass}>
                  Title <span className='text-accent-red'>*</span>
               </label>
               <input
                  type='text'
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder='What needs to be done?'
                  required
                  className={inputClass}
               />
            </div>

            <div>
               <label className={labelClass}>Description</label>
               <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder='Optional details...'
                  rows={2}
                  className={`${inputClass} resize-none`}
               />
            </div>

            <div className='grid grid-cols-3 gap-3'>
               <div>
                  <label className={labelClass}>Priority</label>
                  <Select<TaskPriority>
                     aria-label='Task priority'
                     value={priority}
                     onValueChange={setPriority}
                     className='w-full'
                     options={[
                        { value: 'low', label: 'Low' },
                        { value: 'medium', label: 'Medium' },
                        { value: 'high', label: 'High' },
                     ]}
                  />
               </div>

               <div>
                  <label className={labelClass}>Status</label>
                  <Select<TaskStatus>
                     aria-label='Task status'
                     value={status}
                     onValueChange={setStatus}
                     className='w-full'
                     options={[
                        { value: 'todo', label: 'To Do' },
                        { value: 'in-progress', label: 'In Progress' },
                        { value: 'done', label: 'Done' },
                     ]}
                  />
               </div>

               <div>
                  <label className={labelClass}>Category</label>
                  <Select
                     aria-label='Task category'
                     value={category}
                     onValueChange={setCategory}
                     className='w-full'
                     options={categoryOptions}
                  />
               </div>
            </div>

            <div>
               <label className={labelClass}>Estimated minutes</label>
               <input
                  type='number'
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder='e.g. 30'
                  min={0}
                  className={inputClass}
               />
            </div>

            <AiUsageWarning />

            <button
               type='button'
               onClick={handleAiSuggest}
               disabled={aiLoading || !title.trim()}
               className='w-full border border-accent-purple text-accent-purple hover:bg-ai-subtle text-sm font-medium py-2 rounded-lg transition-colors disabled:opacity-40'
            >
               ✦ AI: Suggest priority & estimate
            </button>

            {aiLoading && (
               <AiThinking
                  ghosts={2}
                  variant='line'
                  startedAt={aiStartedAt}
                  onCancel={() => aiAbort.current?.abort()}
               />
            )}

            {aiSuggestion && !aiLoading && (
               <div className='animate-enter bg-dark-hover border border-dark-border rounded-lg p-3 space-y-1.5 text-sm'>
                  {aiSuggestion.priority && (
                     <p
                        className='animate-enter text-content-secondary'
                        style={{ '--i': 1 } as CSSProperties}
                     >
                        Priority set to{' '}
                        <span className='font-medium text-content-primary'>
                           {aiSuggestion.priority}
                        </span>
                     </p>
                  )}
                  {aiSuggestion.estimated_minutes && (
                     <p
                        className='animate-enter text-content-secondary'
                        style={{ '--i': 2 } as CSSProperties}
                     >
                        Estimate set to{' '}
                        <span className='font-medium text-content-primary tabular-nums'>
                           {aiSuggestion.estimated_minutes} min
                        </span>
                     </p>
                  )}
                  {aiSuggestion.message && (
                     <p
                        className='animate-enter text-xs text-content-muted italic'
                        style={{ '--i': 3 } as CSSProperties}
                     >
                        {aiSuggestion.message}
                     </p>
                  )}
               </div>
            )}

            {aiError && (
               <p role='alert' className='text-xs text-accent-red'>
                  {aiError}
               </p>
            )}

            <div className='flex gap-2 pt-1'>
               <button
                  type='submit'
                  disabled={loading || !title.trim()}
                  className='flex-1 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2 rounded-lg text-sm transition-colors'
               >
                  {loading ? (
                     <Loader2 className='w-4 h-4 animate-spin mx-auto' />
                  ) : task ? (
                     'Save changes'
                  ) : (
                     'Create task'
                  )}
               </button>
               <button
                  type='button'
                  onClick={onCancel}
                  className='flex-1 bg-dark-hover hover:bg-dark-border text-content-secondary font-medium py-2 rounded-lg text-sm transition-colors'
               >
                  Cancel
               </button>
            </div>
      </form>
   );
}

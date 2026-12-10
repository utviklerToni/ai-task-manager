'use client';

import { Task } from '@/types';
import { CSSProperties, useEffect, useRef, useState } from 'react';
import { Sparkles, Wrench } from 'lucide-react';
import { isAbortError } from '@/lib/abort';
import { friendlyAiError, requestAi } from '@/lib/ai-client';
import { saveFetch } from '@/lib/save-status';
import AiUsageWarning from './AiUsageWarning';
import AiThinking from './AiThinking';

interface AiAssistantProps {
   /** `done` is false when some tasks still failed to save (panel stays open). */
   onTasksCreated: (tasks: Task[], done: boolean) => void;
}

// A task as Claude returned it, before it is saved.
type AiTaskDraft = Partial<Task>;

interface BreakdownResult {
   subtasks: Array<{ id: string; title: string; completed: boolean }>;
   estimated_minutes?: number;
   message?: string;
}

const SAVE_TASKS_ERROR = "Couldn't save the tasks. Try again.";
const SAVE_TASK_ERROR = "Couldn't save the task. Try again.";

const inputClass =
   'w-full bg-dark-input text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-3 py-2 text-sm placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-focus focus:border-transparent transition-colors';

export default function AiAssistant({ onTasksCreated }: AiAssistantProps) {
   const [activeTab, setActiveTab] = useState<'natural' | 'breakdown'>(
      'natural',
   );

   const [input, setInput] = useState('');
   // thinking = waiting on Claude (cancellable); saving = creating the tasks.
   const [nlPhase, setNlPhase] = useState<'idle' | 'thinking' | 'saving'>(
      'idle',
   );
   const [nlStartedAt, setNlStartedAt] = useState(0);
   const [nlMessage, setNlMessage] = useState('');
   const [nlError, setNlError] = useState('');
   // Tasks Claude returned that failed to save; Retry re-saves just these.
   const [unsavedTasks, setUnsavedTasks] = useState<AiTaskDraft[]>([]);
   const nlAbort = useRef<AbortController | null>(null);

   const [breakdownTitle, setBreakdownTitle] = useState('');
   const [breakdownLoading, setBreakdownLoading] = useState(false);
   const [breakdownStartedAt, setBreakdownStartedAt] = useState(0);
   const breakdownAbort = useRef<AbortController | null>(null);
   const [breakdownError, setBreakdownError] = useState('');
   const [breakdownResult, setBreakdownResult] =
      useState<BreakdownResult | null>(null);
   const [createLoading, setCreateLoading] = useState(false);
   const [createError, setCreateError] = useState('');

   // Closing the panel cancels any in-flight Claude request.
   useEffect(
      () => () => {
         nlAbort.current?.abort();
         breakdownAbort.current?.abort();
      },
      [],
   );

   // Saves tasks Claude already returned. Used for the first save and Retry,
   // so retrying never makes another AI call.
   const saveAiTasks = async (drafts: AiTaskDraft[]) => {
      setNlError('');
      const created: Task[] = [];
      const failed: AiTaskDraft[] = [];
      for (const draft of drafts) {
         try {
            const res = await saveFetch('/api/tasks', {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({ ...draft, ai_generated: true }),
            });
            const json = res.ok ? await res.json() : null;
            if (json?.task) created.push(json.task);
            else failed.push(draft);
         } catch {
            failed.push(draft);
         }
      }

      setUnsavedTasks(failed);
      if (failed.length > 0) {
         setNlError(SAVE_TASKS_ERROR);
      } else {
         setInput('');
         setNlMessage(
            `Created ${created.length} task${created.length > 1 ? 's' : ''}`,
         );
      }
      // Show what did save right away; close the panel only when all did.
      if (created.length > 0) onTasksCreated(created, failed.length === 0);
   };

   const handleNaturalLanguage = async () => {
      if (!input.trim()) return;
      const controller = new AbortController();
      nlAbort.current = controller;
      setNlStartedAt(performance.now());
      setNlPhase('thinking');
      setNlMessage('');
      setNlError('');
      setUnsavedTasks([]);

      try {
         const aiData = await requestAi<{ tasks?: AiTaskDraft[] }>(
            { action: 'natural-language', input },
            controller.signal,
         );
         // Cancel clicked after the body arrived: drop the result.
         if (controller.signal.aborted) return;

         if (!aiData.tasks?.length) {
            setNlMessage('No tasks generated. Try being more specific.');
            return;
         }

         // Claude has answered; saving is not cancellable so we never leave
         // half the tasks created.
         setNlPhase('saving');
         await saveAiTasks(aiData.tasks);
      } catch (error) {
         // A cancelled request is not an error: no message, no toast.
         if (!isAbortError(error)) setNlError(friendlyAiError(error));
      } finally {
         if (nlAbort.current === controller) {
            nlAbort.current = null;
            setNlPhase('idle');
         }
      }
   };

   // Drop the unsaved tasks so Generate can start a fresh request.
   const handleDiscardUnsaved = () => {
      setUnsavedTasks([]);
      setNlError('');
   };

   const handleRetrySave = async () => {
      if (unsavedTasks.length === 0 || nlPhase !== 'idle') return;
      setNlPhase('saving');
      try {
         await saveAiTasks(unsavedTasks);
      } finally {
         setNlPhase('idle');
      }
   };

   const handleBreakdown = async () => {
      if (!breakdownTitle.trim()) return;
      const controller = new AbortController();
      breakdownAbort.current = controller;
      setBreakdownStartedAt(performance.now());
      setBreakdownLoading(true);
      setBreakdownResult(null);
      setBreakdownError('');

      setCreateError('');

      try {
         const data = await requestAi<BreakdownResult>(
            { action: 'breakdown', title: breakdownTitle },
            controller.signal,
         );
         if (controller.signal.aborted) return;
         setBreakdownResult(data);
      } catch (error) {
         setBreakdownResult(null);
         if (!isAbortError(error)) setBreakdownError(friendlyAiError(error));
      } finally {
         if (breakdownAbort.current === controller) {
            breakdownAbort.current = null;
            setBreakdownLoading(false);
         }
      }
   };

   const handleCreateFromBreakdown = async () => {
      if (!breakdownResult) return;
      setCreateLoading(true);
      setCreateError('');

      // Re-saves the breakdown Claude already returned; no new AI call.
      try {
         const res = await saveFetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               title: breakdownTitle,
               subtasks: breakdownResult.subtasks,
               estimated_minutes: breakdownResult.estimated_minutes,
               ai_generated: true,
            }),
         });
         const json = res.ok ? await res.json() : null;
         if (!json?.task) throw new Error();
         onTasksCreated([json.task], true);
         setBreakdownTitle('');
         setBreakdownResult(null);
      } catch {
         setCreateError(SAVE_TASK_ERROR);
      }

      setCreateLoading(false);
   };

   return (
      <div className='bg-dark-card border border-dark-border rounded-xl shadow-card p-5'>
         {/* Header */}
         <div className='flex items-center gap-2 mb-4'>
            <Sparkles className='w-4 h-4 text-accent-purple' />
            <h2 className='font-semibold text-content-primary text-sm'>
               AI Assistant
            </h2>
         </div>

         {/* Tabs */}
         <div className='flex gap-1.5 mb-4'>
            {[
               { id: 'natural', label: 'Natural Language', icon: Sparkles },
               { id: 'breakdown', label: 'Task Breakdown', icon: Wrench },
            ].map((tab) => (
               <button
                  key={tab.id}
                  onClick={() =>
                     setActiveTab(tab.id as 'natural' | 'breakdown')
                  }
                  className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                     activeTab === tab.id
                        ? 'bg-ai text-white'
                        : 'bg-dark-hover text-content-secondary hover:text-content-primary'
                  }`}
               >
                  <tab.icon className='w-3 h-3' />
                  {tab.label}
               </button>
            ))}
         </div>

         {activeTab === 'natural' && (
            <div className='space-y-3'>
               <p className='text-xs text-content-muted'>
                  Describe what you need to do and AI will create structured
                  tasks.
               </p>

               <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder='e.g. Plan a product launch including marketing, dev work and team coordination'
                  rows={3}
                  className={`${inputClass} resize-none`}
               />

               <AiUsageWarning />

               <button
                  onClick={handleNaturalLanguage}
                  // Blocked while tasks await Retry/Discard, so a new
                  // generation can't silently replace them.
                  disabled={
                     nlPhase !== 'idle' ||
                     !input.trim() ||
                     unsavedTasks.length > 0
                  }
                  className='w-full bg-ai hover:bg-ai-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium py-2 rounded-lg text-sm transition-colors'
               >
                  ✦ Generate tasks
               </button>

               {nlPhase !== 'idle' && (
                  <AiThinking
                     ghosts={3}
                     variant='task'
                     startedAt={nlStartedAt}
                     label={
                        nlPhase === 'saving'
                           ? 'Adding tasks…'
                           : 'Claude is thinking…'
                     }
                     onCancel={
                        nlPhase === 'thinking'
                           ? () => nlAbort.current?.abort()
                           : undefined
                     }
                  />
               )}

               {nlMessage && (
                  <p
                     role='status'
                     className={`text-xs ${
                        nlMessage.startsWith('Created')
                           ? 'text-accent-green'
                           : 'text-content-muted'
                     }`}
                  >
                     {nlMessage}
                  </p>
               )}

               {nlError && (
                  <div
                     role='alert'
                     className='flex items-center justify-between gap-3 text-xs text-accent-red'
                  >
                     <p>{nlError}</p>
                     {unsavedTasks.length > 0 && (
                        <div className='flex flex-shrink-0 gap-2'>
                           <button
                              type='button'
                              onClick={handleDiscardUnsaved}
                              disabled={nlPhase !== 'idle'}
                              className='font-medium text-content-secondary hover:text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-2.5 py-1 transition-colors disabled:opacity-40'
                           >
                              Discard
                           </button>
                           <button
                              type='button'
                              onClick={handleRetrySave}
                              disabled={nlPhase !== 'idle'}
                              className='font-medium text-content-primary border border-dark-border hover:border-dark-border2 rounded-lg px-2.5 py-1 transition-colors disabled:opacity-40'
                           >
                              Retry
                           </button>
                        </div>
                     )}
                  </div>
               )}
            </div>
         )}

         {activeTab === 'breakdown' && (
            <div className='space-y-3'>
               <p className='text-xs text-content-muted'>
                  Enter a task and AI will break it into actionable subtasks.
               </p>

               <input
                  type='text'
                  value={breakdownTitle}
                  onChange={(e) => setBreakdownTitle(e.target.value)}
                  placeholder='e.g. Build a login system with JWT authentication'
                  className={inputClass}
               />

               <AiUsageWarning />

               <button
                  onClick={handleBreakdown}
                  disabled={breakdownLoading || !breakdownTitle.trim()}
                  className='w-full bg-ai hover:bg-ai-hover disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium py-2 rounded-lg text-sm transition-colors'
               >
                  ✦ Break down task
               </button>

               {breakdownLoading && (
                  <AiThinking
                     ghosts={3}
                     variant='line'
                     startedAt={breakdownStartedAt}
                     onCancel={() => breakdownAbort.current?.abort()}
                  />
               )}

               {breakdownError && (
                  <p role='alert' className='text-xs text-accent-red'>
                     {breakdownError}
                  </p>
               )}

               {breakdownResult && (
                  <div className='animate-enter bg-dark-hover border border-dark-border rounded-lg p-4 space-y-3'>
                     <div className='flex items-center justify-between'>
                        <p className='text-xs font-medium text-content-secondary'>
                           Suggested subtasks
                        </p>
                        {breakdownResult.estimated_minutes && (
                           <span className='text-xs text-content-muted tabular-nums'>
                              ~{breakdownResult.estimated_minutes} min
                           </span>
                        )}
                     </div>

                     <ul className='space-y-1.5'>
                        {breakdownResult.subtasks?.map(
                           (
                              s: {
                                 id: string;
                                 title: string;
                                 completed: boolean;
                              },
                              i: number,
                           ) => (
                              <li
                                 key={s.id}
                                 style={{ '--i': i + 1 } as CSSProperties}
                                 className='animate-enter flex items-center gap-2 text-sm text-content-primary'
                              >
                                 <span className='w-1 h-1 rounded-full bg-accent-purple flex-shrink-0' />
                                 {s.title}
                              </li>
                           ),
                        )}
                     </ul>

                     {breakdownResult.message && (
                        <p className='text-xs text-content-muted italic'>
                           {breakdownResult.message}
                        </p>
                     )}

                     <button
                        onClick={handleCreateFromBreakdown}
                        disabled={createLoading}
                        className='w-full bg-success hover:bg-success-hover disabled:opacity-40 text-dark-page font-medium py-2 rounded-lg text-sm transition-colors'
                     >
                        {createLoading
                           ? 'Creating...'
                           : createError
                             ? 'Retry'
                             : 'Create task with subtasks'}
                     </button>

                     {createError && (
                        <p role='alert' className='text-xs text-accent-red'>
                           {createError}
                        </p>
                     )}
                  </div>
               )}
            </div>
         )}
      </div>
   );
}

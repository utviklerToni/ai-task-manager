import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { createSupabaseAdminClient } from '@/lib/supabase';
import {
   AiCallResult,
   breakdownTask,
   suggestPriority,
   createTasksFromNaturalLanguage,
} from '@/lib/anthropic';
import { createTimer, Timer } from '@/lib/timing';

export async function POST(request: NextRequest) {
   const timer = createTimer();
   let response: NextResponse;
   try {
      response = await handlePost(request, timer);
   } catch (error) {
      // Log timing for unexpected errors too, then keep the original behaviour.
      timer.log('ai');
      throw error;
   }
   response.headers.set('Server-Timing', timer.serverTimingHeader());
   timer.log('ai');
   return response;
}

async function handlePost(request: NextRequest, timer: Timer) {
   const session = await timer.step('auth', () => auth());
   if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
   }

   let body;
   try {
      body = await request.json();
   } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
   }

   if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
   }

   const { action, title, description, input } = body;

   const allowedActions = ['breakdown', 'priority', 'natural-language'];
   if (!allowedActions.includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
   }

   // Validate before consuming a request so invalid input does not use quota.
   if (action === 'natural-language') {
      if (typeof input !== 'string' || !input.trim()) {
         return NextResponse.json({ error: 'Input required' }, { status: 400 });
      }
   } else {
      if (typeof title !== 'string' || !title.trim()) {
         return NextResponse.json({ error: 'Title required' }, { status: 400 });
      }
      if (description !== undefined && typeof description !== 'string') {
         return NextResponse.json(
            { error: 'Description must be text' },
            { status: 400 },
         );
      }
   }

   let headers: Record<string, string> = {};
   try {
      // A fresh client cannot inherit a user's token from credential sign-in.
      const userId = session.user.id;
      const { data: quota, error } = await timer.step('quota', async () =>
         createSupabaseAdminClient()
            .rpc('consume_ai_request', { p_user_id: userId })
            .single<{ allowed: boolean; remaining: number; reset_at: string }>(),
      );

      // Fail closed if the database/migration is unavailable.
      if (error || !quota || typeof quota.allowed !== 'boolean') {
         console.error('AI usage check failed:', error);
         return NextResponse.json(
            { error: 'Unable to check your AI allowance. Please try again later.' },
            { status: 503 },
         );
      }

      const resetAt = new Date(quota.reset_at).getTime();
      headers = {
         'X-RateLimit-Limit': '6',
         'X-RateLimit-Remaining': String(quota.remaining),
         'X-RateLimit-Reset': String(Math.ceil(resetAt / 1000)),
      };

      if (!quota.allowed) {
         return NextResponse.json(
            {
               error: 'You’ve used your 6 AI requests for today. Try again after midnight UTC.',
               resetAt: quota.reset_at,
            },
            {
               status: 429,
               headers: {
                  ...headers,
                  'Retry-After': String(
                     Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
                  ),
               },
            },
         );
      }

      // Only token counts and stop_reason are logged, never prompts or output.
      const callClaude = async (fn: () => Promise<AiCallResult>) => {
         const { result, usage, stop_reason } = await timer.step('claude', fn);
         timer.set('output_tokens', usage.output_tokens);
         timer.set('stop_reason', stop_reason);
         return result;
      };

      switch (action) {
         case 'breakdown':
            const breakdown = await callClaude(() =>
               breakdownTask(title, description, request.signal),
            );
            return NextResponse.json(breakdown, { headers });

         case 'priority':
            const priority = await callClaude(() =>
               suggestPriority(title, description, request.signal),
            );
            return NextResponse.json(priority, { headers });

         case 'natural-language':
            const tasks = await callClaude(() =>
               createTasksFromNaturalLanguage(input, request.signal),
            );
            return NextResponse.json(tasks, { headers });

         default:
            return NextResponse.json(
               { error: 'Invalid action' },
               { status: 400 },
            );
      }
   } catch (error) {
      // The client cancelled (AbortController) and request.signal stopped the
      // Claude call. Nobody is listening, so skip the error log and send 499.
      if (request.signal.aborted) {
         timer.set('aborted', 'true');
         return new NextResponse(null, { status: 499, headers });
      }
      console.error('AI API error:', error);
      return NextResponse.json(
         { error: 'AI service unavailable' },
         { status: 503, headers },
      );
   }
}

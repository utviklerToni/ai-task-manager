import { auth } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { NextRequest, NextResponse } from 'next/server';
import { createTimer, Timer } from '@/lib/timing';

type RouteContext = { params: Promise<{ id: string }> };

// Adds the Server-Timing header and one [timing] log line to every response.
async function timed(
   route: string,
   handler: (timer: Timer) => Promise<NextResponse>,
) {
   const timer = createTimer();
   let response: NextResponse;
   try {
      response = await handler(timer);
   } catch (error) {
      // Log timing for unexpected errors too, then keep the original behaviour.
      timer.log(route);
      throw error;
   }
   response.headers.set('Server-Timing', timer.serverTimingHeader());
   timer.log(route);
   return response;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
   return timed('tasks.patch', (timer) => handlePatch(request, context, timer));
}

export async function DELETE(request: NextRequest, context: RouteContext) {
   return timed('tasks.delete', (timer) => handleDelete(context, timer));
}

async function handlePatch(
   request: NextRequest,
   { params }: RouteContext,
   timer: Timer,
) {
   const session = await timer.step('auth', () => auth());

   if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
   }

   const { id } = await params;
   const body = await request.json();

   const { data: existing, error: fetchError } = await timer.step(
      'lookup',
      async () =>
         supabaseAdmin.from('tasks').select('user_id').eq('id', id).single(),
   );

   if (fetchError || !existing || existing.user_id !== session.user.id) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
   }

   const { data, error } = await timer.step('db', async () =>
      supabaseAdmin.from('tasks').update(body).eq('id', id).select().single(),
   );

   if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
   }

   return NextResponse.json({ task: data });
}

async function handleDelete({ params }: RouteContext, timer: Timer) {
   const session = await timer.step('auth', () => auth());
   if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
   }

   const { id } = await params;

   const { data: existing, error: fetchError } = await timer.step(
      'lookup',
      async () =>
         supabaseAdmin.from('tasks').select('user_id').eq('id', id).single(),
   );

   if (fetchError || !existing || existing.user_id !== session.user.id) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
   }

   const { error } = await timer.step('db', async () =>
      supabaseAdmin.from('tasks').delete().eq('id', id),
   );

   if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
   }

   return NextResponse.json({ success: true });
}

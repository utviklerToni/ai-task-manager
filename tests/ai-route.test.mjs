import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const transpile = (path) => ts.transpileModule(
   readFileSync(path, 'utf8'),
   { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } },
).outputText;
const source = transpile('src/app/api/ai/route.ts');
const timingSource = transpile('src/lib/timing.ts');

// The real timing helper (no dependencies), with its log lines captured.
function loadTiming(logs) {
   const context = {
      exports: {},
      performance,
      process: { env: {} },
      console: { log: (line) => logs.push(line) },
   };
   vm.runInNewContext(timingSource, context);
   return context.exports;
}

// Exercise the actual route with auth, storage, and paid API calls replaced.
function setup({ signedIn = true, databaseFails = false, aiFails = false, onAiCall } = {}) {
   const state = { reservations: 0, aiCalls: 0 };
   const logs = [];
   const errors = [];
   const signals = [];
   const resetAt = new Date(Date.now() + 86_400_000).toISOString();
   const ai = async (...args) => {
      state.aiCalls++;
      signals.push(args.at(-1));
      if (onAiCall) await onAiCall();
      if (aiFails) throw new Error('Provider unavailable');
      return {
         result: { message: 'OK' },
         usage: { output_tokens: 42 },
         stop_reason: 'end_turn',
      };
   };
   const imports = {
      'next/server': { NextResponse: Response },
      '@/lib/timing': loadTiming(logs),
      '@/lib/auth': { auth: async () => signedIn ? { user: { id: 'session-user' } } : null },
      '@/lib/anthropic': {
         breakdownTask: ai,
         suggestPriority: ai,
         createTasksFromNaturalLanguage: ai,
      },
      '@/lib/supabase': {
         createSupabaseAdminClient: () => ({
            rpc(name, args) {
               assert.equal(name, 'consume_ai_request');
               assert.equal(args.p_user_id, 'session-user');
               return {
                  async single() {
                     if (databaseFails) return { error: new Error('Database unavailable') };
                     const allowed = state.reservations < 6;
                     if (allowed) state.reservations++;
                     return { data: { allowed, remaining: 6 - state.reservations, reset_at: resetAt } };
                  },
               };
            },
         }),
      },
   };
   const context = {
      exports: {},
      require(name) {
         assert.ok(imports[name], `Unexpected import: ${name}`);
         return imports[name];
      },
      console: { error: (...args) => errors.push(args) },
   };
   vm.runInNewContext(source, context);
   return {
      state,
      logs,
      errors,
      signals,
      post(body, raw = false, signal) {
         return context.exports.POST(new Request('http://localhost/api/ai', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: raw ? body : JSON.stringify(body),
            signal,
         }));
      },
   };
}

test('unauthenticated requests never consume quota or reach Anthropic', async () => {
   const { post, state } = setup({ signedIn: false });
   assert.equal((await post({ action: 'priority', title: 'Task' })).status, 401);
   assert.deepEqual(state, { reservations: 0, aiCalls: 0 });
});

test('invalid requests never consume quota', async () => {
   const { post, state } = setup();
   for (const body of [null, [], {}, { action: 'unknown' },
      { action: 'priority', title: ' ' }, { action: 'breakdown', title: 1 },
      { action: 'priority', title: 'Task', description: {} },
      { action: 'natural-language', input: '' },
      { action: 'natural-language', input: {} }]) {
      assert.equal((await post(body)).status, 400);
   }
   assert.equal((await post('{', true)).status, 400);
   assert.deepEqual(state, { reservations: 0, aiCalls: 0 });
});

test('all actions share six requests; the seventh is blocked before Anthropic', async () => {
   const { post, state } = setup();
   const actions = ['priority', 'breakdown', 'natural-language'];
   for (let i = 0; i < 6; i++) {
      const response = await post({ action: actions[i % 3], title: 'Task', input: 'Task', user_id: 'forged-user' });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('X-RateLimit-Remaining'), String(5 - i));
   }
   const blocked = await post({ action: 'priority', title: 'Task' });
   assert.equal(blocked.status, 429);
   assert.equal(blocked.headers.get('X-RateLimit-Remaining'), '0');
   assert.ok(Number(blocked.headers.get('Retry-After')) > 0);
   assert.match((await blocked.json()).error, /6 AI requests/);
   assert.deepEqual(state, { reservations: 6, aiCalls: 6 });
});

test('database failures block Anthropic calls', async () => {
   const { post, state } = setup({ databaseFails: true });
   assert.equal((await post({ action: 'breakdown', title: 'Task' })).status, 503);
   assert.deepEqual(state, { reservations: 0, aiCalls: 0 });
});

test('failed Anthropic attempts still consume quota', async () => {
   const { post, state } = setup({ aiFails: true });
   for (let i = 0; i < 6; i++) {
      assert.equal((await post({ action: 'priority', title: 'Task' })).status, 503);
   }
   assert.equal((await post({ action: 'priority', title: 'Task' })).status, 429);
   assert.deepEqual(state, { reservations: 6, aiCalls: 6 });
});

test('clients receive only the AI result, not usage metadata', async () => {
   const { post } = setup();
   const response = await post({ action: 'priority', title: 'Task' });
   assert.equal(response.status, 200);
   assert.deepEqual(await response.json(), { message: 'OK' });
});

test('every response gets Server-Timing and one [timing] log line', async () => {
   const cases = [
      [{ signedIn: false }, { action: 'priority', title: 'Task' }, 401],
      [{}, { action: 'unknown' }, 400],
      [{ databaseFails: true }, { action: 'priority', title: 'Task' }, 503],
      [{ aiFails: true }, { action: 'priority', title: 'Task' }, 503],
      [{}, { action: 'priority', title: 'Task' }, 200],
   ];
   for (const [options, body, status] of cases) {
      const { post, logs } = setup(options);
      const response = await post(body);
      assert.equal(response.status, status);
      assert.match(response.headers.get('Server-Timing'), /total;dur=\d+/);
      assert.equal(logs.length, 1);
      assert.match(logs[0], /^\[timing\] route=ai /);
   }
});

test('timing logs contain no user data', async () => {
   const { post, logs } = setup();
   await post({ action: 'priority', title: 'Secret task title', user_id: 'forged-user' });
   assert.match(logs[0], /auth=\d+ quota=\d+ claude=\d+ output_tokens=42 stop_reason=end_turn total=\d+$/);
   for (const secret of ['session-user', 'forged-user', 'Secret task title', 'OK']) {
      assert.ok(!logs[0].includes(secret), `log line leaked: ${secret}`);
   }
});

test('each action passes the request signal through to the Claude call', async () => {
   const { post, signals } = setup();
   const bodies = [
      { action: 'priority', title: 'Task' },
      { action: 'breakdown', title: 'Task' },
      { action: 'natural-language', input: 'Task' },
   ];
   for (const [i, body] of bodies.entries()) {
      const controller = new AbortController();
      assert.equal((await post(body, false, controller.signal)).status, 200);
      const signal = signals[i];
      assert.ok(signal instanceof AbortSignal);
      assert.equal(signal.aborted, false);
      controller.abort();
      assert.equal(signal.aborted, true, 'route must forward request.signal');
   }
});

test('a client abort mid-call returns 499 without an error log', async () => {
   const controller = new AbortController();
   const { post, errors, logs } = setup({
      aiFails: true,
      onAiCall: () => controller.abort(),
   });
   const response = await post({ action: 'breakdown', title: 'Task' }, false, controller.signal);
   assert.equal(response.status, 499);
   assert.equal(errors.length, 0);
   assert.match(logs[0], / aborted=true /);
});

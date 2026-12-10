import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(readFileSync('src/lib/save-status.ts', 'utf8'), {
   compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

// Fresh store per test, with fetch and timers we control.
function load() {
   const responses = [];
   const timers = [];
   const context = {
      exports: {},
      fetch: () => new Promise((resolve, reject) => responses.push({ resolve, reject })),
      setTimeout: (fn, ms) => (timers.push({ fn, ms }), timers.length),
      clearTimeout: () => {},
   };
   vm.runInNewContext(source, context);
   const store = context.exports;
   const phases = [];
   store.subscribeSaveStatus(() => phases.push(store.getSavePhase()));
   return { store, responses, timers, phases };
}

test('saving -> saved -> idle after 2s', async () => {
   const { store, responses, timers, phases } = load();
   const request = store.saveFetch('/api/tasks/1');
   assert.equal(store.getSavePhase(), 'saving');
   responses[0].resolve({ ok: true });
   await request;
   assert.equal(store.getSavePhase(), 'saved');
   assert.equal(timers.at(-1).ms, 2000);
   timers.at(-1).fn();
   assert.deepEqual(phases, ['saving', 'saved', 'idle']);
});

test('stays "saving" until every overlapping request settles', async () => {
   const { store, responses } = load();
   const a = store.saveFetch('/a');
   const b = store.saveFetch('/b');
   responses[0].resolve({ ok: true });
   await a;
   assert.equal(store.getSavePhase(), 'saving');
   responses[1].resolve({ ok: true });
   await b;
   assert.equal(store.getSavePhase(), 'saved');
});

test('a failed request (HTTP error or network) never shows "Saved"', async () => {
   const { store, responses, phases } = load();
   const a = store.saveFetch('/a');
   const b = store.saveFetch('/b');
   responses[0].resolve({ ok: false });
   responses[1].reject(new Error('offline'));
   await a;
   await assert.rejects(b);
   assert.equal(store.getSavePhase(), 'idle');
   assert.ok(!phases.includes('saved'));
});

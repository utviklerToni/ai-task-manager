import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const transpile = (path) => ts.transpileModule(readFileSync(path, 'utf8'), {
   compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const abortSource = transpile('src/lib/abort.ts');
const source = transpile('src/lib/ai-client.ts');

function load(fetch) {
   const abort = { exports: {} };
   vm.runInNewContext(abortSource, { exports: abort.exports, Error });
   const context = {
      exports: {},
      fetch,
      Error,
      require: (name) => {
         assert.equal(name, '@/lib/abort');
         return abort.exports;
      },
   };
   vm.runInNewContext(source, context);
   return context.exports;
}

const SECRET = 'relation "ai_usage" does not exist';
const reply = (status) => async () =>
   new Response(JSON.stringify({ error: SECRET }), { status });

test('HTTP errors map to our own wording, never the server text', async () => {
   const expected = {
      400: /rephrasing/,
      401: /session has expired/,
      429: /6 AI requests/,
      500: /unavailable/,
      503: /unavailable/,
   };
   for (const [status, pattern] of Object.entries(expected)) {
      const { requestAi, friendlyAiError } = load(reply(Number(status)));
      const error = await requestAi({ action: 'priority' }).catch((e) => e);
      const message = friendlyAiError(error);
      assert.match(message, pattern);
      assert.ok(!message.includes(SECRET), `leaked server text for ${status}`);
   }
});

test('network failures get a connection message', async () => {
   const { requestAi, friendlyAiError } = load(async () => {
      throw new TypeError('Failed to fetch');
   });
   const error = await requestAi({}).catch((e) => e);
   assert.match(friendlyAiError(error), /reach the server/);
});

test('a non-JSON success body is not shown raw', async () => {
   const { requestAi, friendlyAiError } = load(async () => new Response('<html>oops'));
   const error = await requestAi({}).catch((e) => e);
   assert.ok(!friendlyAiError(error).includes('html'));
});

test('aborts are rethrown untouched so Cancel stays silent', async () => {
   const { requestAi } = load(async () => {
      throw new DOMException('aborted', 'AbortError');
   });
   const error = await requestAi({}).catch((e) => e);
   assert.equal(error.name, 'AbortError');
});

test('unknown errors get a generic message', () => {
   const { friendlyAiError } = load(async () => {});
   assert.equal(friendlyAiError(new Error(SECRET)), 'Something went wrong. Please try again.');
});

// Throwaway smoke test: calls the 3 AI helpers against the real API. Do not commit.
import {
   breakdownTask,
   suggestPriority,
   createTasksFromNaturalLanguage,
} from '../src/lib/anthropic';

const input = 'Bake a cake for guests tomorrow';

async function main() {
   console.log('MODEL env override:', process.env.ANTHROPIC_MODEL ?? '(none, default claude-sonnet-5-5)');

   console.log('\n=== suggestPriority ===');
   console.log(JSON.stringify(await suggestPriority(input), null, 2));

   console.log('\n=== breakdownTask ===');
   console.log(JSON.stringify(await breakdownTask(input), null, 2));

   console.log('\n=== createTasksFromNaturalLanguage ===');
   console.log(JSON.stringify(await createTasksFromNaturalLanguage(input), null, 2));
}

main().catch((err) => {
   console.error('SMOKE FAILED:', err);
   process.exit(1);
});

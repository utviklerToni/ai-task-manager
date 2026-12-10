import Anthropic from '@anthropic-ai/sdk';
import { AiResponse, TaskPriority } from '@/types';

const client = new Anthropic({
   apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5';

// Each helper takes an optional AbortSignal (pass `request.signal` from the
// route) so a client cancelling its fetch also cancels the upstream call.

// `result` is what the API route sends to the client; `usage` and
// `stop_reason` are for server-side timing logs only.
export interface AiCallResult {
   result: AiResponse;
   usage: Anthropic.Usage;
   stop_reason: Anthropic.Message['stop_reason'];
}

// Break down a natural language task description into subtasks
export async function breakdownTask(
   title: string,
   description?: string,
   signal?: AbortSignal,
): Promise<AiCallResult> {
   const prompt = `You are a productivity assistant. Break down this task into actionable subtasks.

Task: "${title}"
${description ? `Description: "${description}"` : ''}

Respond with ONLY a JSON object in this exact format, no other text:
{
  "subtasks": [
    { "id": "1", "title": "subtask title", "completed": false },
    { "id": "2", "title": "subtask title", "completed": false }
  ],
  "estimated_minutes": 60,
  "message": "brief helpful note"
}

Generate 3-6 specific, actionable subtasks. Be concise.`;

   const response = await client.messages.create({
      model: MODEL,
      max_tokens: 2048,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: prompt }],
   }, { signal });

   if (response.stop_reason === 'max_tokens') {
      console.warn('[ai] breakdownTask hit max_tokens', response.usage);
   }

   const block = response.content.find((b) => b.type === 'text');
   const text = block?.type === 'text' ? block.text : '';
   const meta = { usage: response.usage, stop_reason: response.stop_reason };

   try {
      const clean = text.replace(/```json|```/g, '').trim();
      return { result: JSON.parse(clean), ...meta };
   } catch {
      return {
         result: { message: 'Could not parse AI response', subtasks: [] },
         ...meta,
      };
   }
}

// Suggest priority based on task title and description
export async function suggestPriority(
   title: string,
   description?: string,
   signal?: AbortSignal,
): Promise<AiCallResult> {
   const prompt = `You are a productivity assistant. Suggest a priority level for this task.

Task: "${title}"
${description ? `Description: "${description}"` : ''}

Respond with ONLY a JSON object in this exact format, no other text:
{
  "priority": "high",
  "estimated_minutes": 30,
  "message": "brief reason for priority"
}

Priority must be exactly one of: "low", "medium", "high"`;

   const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: prompt }],
   }, { signal });

   if (response.stop_reason === 'max_tokens') {
      console.warn('[ai] suggestPriority hit max_tokens', response.usage);
   }

   const block = response.content.find((b) => b.type === 'text');
   const text = block?.type === 'text' ? block.text : '';
   const meta = { usage: response.usage, stop_reason: response.stop_reason };

   try {
      const clean = text.replace(/```json|```/g, '').trim();
      return { result: JSON.parse(clean), ...meta };
   } catch {
      return {
         result: {
            priority: 'medium' as TaskPriority,
            message: 'Default priority assigned',
         },
         ...meta,
      };
   }
}

// Create tasks from natural language
export async function createTasksFromNaturalLanguage(
   input: string,
   signal?: AbortSignal,
): Promise<AiCallResult> {
   const prompt = `You are a productivity assistant. Convert this natural language input into structured tasks.

Input: "${input}"

Respond with ONLY a JSON object in this exact format, no other text:
{
  "tasks": [
    {
      "title": "task title",
      "description": "brief description",
      "priority": "medium",
      "estimated_minutes": 30,
      "category": "general",
      "subtasks": [
        { "id": "1", "title": "subtask", "completed": false }
      ]
    }
  ],
  "message": "brief note"
}

Priority must be: "low", "medium", or "high"
Category suggestions: "work", "personal", "health", "learning", "general"
Generate 1-4 tasks maximum. Be specific and actionable.`;

   const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: prompt }],
   }, { signal });

   if (response.stop_reason === 'max_tokens') {
      console.warn('[ai] createTasksFromNaturalLanguage hit max_tokens', response.usage);
   }

   const block = response.content.find((b) => b.type === 'text');
   const text = block?.type === 'text' ? block.text : '';
   const meta = { usage: response.usage, stop_reason: response.stop_reason };

   try {
      const clean = text.replace(/```json|```/g, '').trim();
      return { result: JSON.parse(clean), ...meta };
   } catch {
      return {
         result: { message: 'Could not parse AI response', tasks: [] },
         ...meta,
      };
   }
}

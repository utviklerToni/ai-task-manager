import { isAbortError } from '@/lib/abort';

// Client-side calls to /api/ai. Failures become AiRequestError with wording we
// control: raw server or exception text never reaches the screen.

export function aiErrorMessage(status?: number): string {
   switch (status) {
      case undefined:
         return "Couldn't reach the server. Check your connection and try again.";
      case 401:
         return "Your session has expired. Sign in again to use the AI assistant.";
      case 429:
         return "You've used today's 6 AI requests. They reset at midnight UTC.";
      case 400:
         return "Claude couldn't work with that. Try rephrasing it.";
      default:
         return "Claude is unavailable right now. Try again in a moment.";
   }
}

export class AiRequestError extends Error {
   constructor(readonly status?: number) {
      super(aiErrorMessage(status));
      this.name = 'AiRequestError';
   }
}

/** Friendly text for anything thrown by requestAi (or other client code). */
export function friendlyAiError(error: unknown): string {
   return error instanceof AiRequestError
      ? error.message
      : 'Something went wrong. Please try again.';
}

/** POST /api/ai. Rethrows aborts as-is so callers can stay silent on Cancel. */
export async function requestAi<T>(
   body: Record<string, unknown>,
   signal?: AbortSignal,
): Promise<T> {
   let res: Response;
   try {
      res = await fetch('/api/ai', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify(body),
         signal,
      });
   } catch (error) {
      if (isAbortError(error)) throw error;
      throw new AiRequestError(); // network failure
   }
   if (!res.ok) throw new AiRequestError(res.status);
   try {
      return (await res.json()) as T;
   } catch (error) {
      if (isAbortError(error)) throw error;
      throw new AiRequestError(res.status);
   }
}

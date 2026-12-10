// Per-request step timing for API routes: a Server-Timing header plus one
// "[timing]" log line. Only record durations and non-identifying metadata
// here — never user ids, emails, task content, prompts or AI output.

// Module-level: false until this server instance has handled a request.
let warm = false;

type MetaValue = string | number | null | undefined;

export function createTimer() {
   const start = performance.now();
   const steps: [name: string, ms: number][] = [];
   const meta: [key: string, value: MetaValue][] = [];
   let total: number | undefined;

   const round = (ms: number) => Math.round(ms);
   // Frozen on first read so the header and the log line agree.
   const getTotal = () => (total ??= round(performance.now() - start));

   return {
      async step<T>(name: string, fn: () => Promise<T>): Promise<T> {
         const t0 = performance.now();
         try {
            return await fn();
         } finally {
            steps.push([name, round(performance.now() - t0)]);
         }
      },

      // Extra non-sensitive fields for the log line (token counts, stop_reason).
      set(key: string, value: MetaValue) {
         meta.push([key, value]);
      },

      serverTimingHeader(): string {
         return [...steps, ['total', getTotal()] as const]
            .map(([name, ms]) => `${name};dur=${ms}`)
            .join(', ');
      },

      log(route: string) {
         const cold = !warm;
         warm = true;
         const fields = [
            `route=${route}`,
            `region=${process.env.VERCEL_REGION ?? 'unknown'}`,
            `cold=${cold}`,
            ...steps.map(([name, ms]) => `${name}=${ms}`),
            ...meta.map(([key, value]) => `${key}=${value ?? '-'}`),
            `total=${getTotal()}`,
         ];
         console.log(`[timing] ${fields.join(' ')}`);
      },
   };
}

export type Timer = ReturnType<typeof createTimer>;

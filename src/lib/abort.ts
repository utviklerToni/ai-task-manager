// True when a fetch (or body read) rejected because its AbortController fired.
export function isAbortError(error: unknown): boolean {
   return error instanceof Error && error.name === 'AbortError';
}

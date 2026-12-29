/** The message itself, without the English prefix Electron adds to errors
    that cross from the main process ("Error invoking remote method …"). */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  return error.message.match(/Error: (.+)$/)?.[1] ?? error.message;
}

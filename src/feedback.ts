/**
 * Turn a failed API call into one plain sentence a person can act on.
 * The server's own message wins when it is short and specific; the status
 * code covers the cases where the server says nothing useful.
 */
export function describeError(status: number, error?: string): string {
  if (status === 0) return "No connection. Check your network and try again.";
  if (status === 401) return "Your session expired. Sign in again.";
  if (status === 403) return "This account is not allowed to do that.";
  if (status === 404) return "That item is gone. Refresh the page and try again.";
  if (status === 409) return "Someone changed this first. Refresh and try again.";
  if (status === 413) return "That file is too large.";
  if (status === 429) return "Too many tries. Wait a minute, then retry.";
  if (status >= 500) return "The server had a problem. Try again in a moment.";
  return error?.trim() || "Something went wrong. Try again.";
}

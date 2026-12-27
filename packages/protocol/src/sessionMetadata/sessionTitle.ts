/**
 * Titles that name no task: what an agent writes when the first message is only "hi". They do not count as
 * a title, so the Session gets named properly once the real task comes up.
 */
const PLACEHOLDER_TITLE =
  /^(?:(?:user |casual |friendly |simple |initial )?(?:greetings?|hello|hi|hey|salut|bonjour|small talk|chat|chit[- ]?chat|check[- ]?in|introduction)|(?:new |untitled )?(?:session|chat|conversation)|untitled|test(?: session| chat)?)[.!]?$/i;

export function isPlaceholderSessionTitle(title: string): boolean {
  return PLACEHOLDER_TITLE.test(title.trim());
}

/** Whether the Session already has a title that automatic initialization must preserve. */
export function hasSessionTitleInMetadata(sessionMetadata: unknown): boolean {
  const metadata = sessionMetadata && typeof sessionMetadata === 'object' && !Array.isArray(sessionMetadata)
    ? sessionMetadata as Record<string, unknown>
    : null;
  const summary = metadata?.summary;
  const summaryText = summary && typeof summary === 'object' && !Array.isArray(summary) && 'text' in summary
    ? summary.text
    : null;
  // summary.text is the title writer's current shape; name also covers legacy named Sessions.
  return [summaryText, metadata?.name].some(
    (title) => typeof title === 'string' && title.trim().length > 0 && !isPlaceholderSessionTitle(title),
  );
}

export type ReviewKeyAction = "save" | "cancel";

/**
 * Keyboard for an open review or reply field.
 * Enter in the text starts a new line, so it is not a save.
 * Ctrl+Enter and Cmd+Enter save. Escape cancels an edit.
 */
export function reviewComposerKey(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
}): ReviewKeyAction | null {
  if (event.key === "Escape") return "cancel";
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) return "save";
  return null;
}

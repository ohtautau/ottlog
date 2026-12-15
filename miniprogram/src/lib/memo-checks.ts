import { clearMarkdownTaskChecks, markdownTasks } from './markdown';
import { checklistItems, isEditorChecklist } from './editor-checklist-data';
import type { Memo } from './tool-records';

export function memoChecklistProgress(note: Pick<Memo, 'body' | 'checklist'>) {
  const markdown = markdownTasks(note.body), checklist = checklistItems(note.checklist);
  return { total: markdown.length + checklist.length, completed: markdown.filter(task => task.checked).length + checklist.filter(task => task.completed).length };
}
/** A single draft change preserves source formatting, item IDs, order and all other fields. */
export function clearMemoChecks(note: Memo): Memo {
  const body = clearMarkdownTaskChecks(note.body);
  const changed = isEditorChecklist(note.checklist) && note.checklist.some(item => item.completed);
  if (body === note.body && !changed) return note;
  return { ...note, body, ...(changed ? { checklist: note.checklist!.map(item => item.completed ? { ...item, completed: false } : item) } : {}) };
}

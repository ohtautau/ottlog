import { useMemo } from 'react';
import { RichText, Text, View } from '@tarojs/components';
import { imageUrl } from '../api';
import { createMarkdownRenderer, setMarkdownTaskChecked, type MarkdownBlock } from '../lib/markdown';
import ActionButton from './ui-button';
import CheckSymbol from './check-symbol';
import './markdown-content.css';

const renderer = createMarkdownRenderer(imageUrl, { attachmentImages: true });
const summaryRenderer = createMarkdownRenderer(imageUrl, { inheritTypography: true, compact: true, passive: true });
/** Task controls stay native; ordinary Markdown retains the shared safe RichText renderer. */
export default function MarkdownContent({ value, onChange, disabled = false, compact = false }: { value: string; onChange?: (value: string) => void; disabled?: boolean; compact?: boolean }) {
  const interactive = !!onChange;
  const blocks = useMemo(() => interactive ? renderer.blocks(value) : null, [value, interactive]);
  const html = useMemo(() => interactive ? '' : (compact ? summaryRenderer : renderer)(value), [value, interactive, compact]);
  function block(node: MarkdownBlock, index: number, marker = '•') {
    if (node.kind === 'html') return <RichText key={index} nodes={node.html} selectable={!compact} />;
    if (node.kind === 'list') return <View key={index} className='markdown-task-list'>{node.children.map((child, at) => block(child, at, node.start === undefined ? '•' : `${node.start + at}.`))}</View>;
    if (node.kind === 'quote') return <View key={index} className='markdown-task-quote'>{node.children.map((child, at) => block(child, at))}</View>;
    const task = node.task;
    return <View key={index} className={`markdown-task-item${task?.checked ? ' is-checked' : ''}`}>
      {task ? <ActionButton appearance='icon' size='compact' className='markdown-task-toggle' ariaLabel={`${task.checked ? '取消勾选' : '勾选'}：${task.label}`} aria-pressed={task.checked} disabled={disabled} onClick={event => { event.stopPropagation(); if (!disabled) { const next = setMarkdownTaskChecked(value, task, !task.checked); if (next !== value) onChange?.(next); } }}><View className='markdown-task-box' aria-hidden>{task.checked && <CheckSymbol />}</View></ActionButton> : <Text className='markdown-task-bullet'>{marker}</Text>}
      <View className='markdown-task-copy'>{node.children.map((child, at) => block(child, at))}</View>
    </View>;
  }
  return <View className={`markdown-content${compact ? ' is-compact' : ''}`}>{blocks ? blocks.map((node, index) => block(node, index)) : <RichText nodes={html} selectable={!compact} />}</View>;
}

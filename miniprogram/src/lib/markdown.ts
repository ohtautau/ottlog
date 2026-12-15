import MarkdownIt from 'markdown-it';
import { trimTextEnd } from './text-whitespace';
import type Token from 'markdown-it/lib/token.mjs';

export type MarkdownTask = { line: number; offset: number; checked: boolean; label: string };
export type MarkdownBlock = { kind: 'html'; html: string } | { kind: 'list' | 'item' | 'quote'; children: MarkdownBlock[]; task?: MarkdownTask; start?: number };
const taskParser = new MarkdownIt({ html: false });
function taskEntries(content: string, tokens: Token[]) {
  const starts = [0];
  for (const match of content.matchAll(/\r\n|\r|\n/g)) starts.push(match.index! + match[0].length);
  const entries = new Map<number, { task: MarkdownTask; inline: Token }>();
  tokens.forEach((token, index) => {
    const inline = tokens[index + 2];
    if (token.type !== 'list_item_open' || tokens[index + 1]?.type !== 'paragraph_open' || inline?.type !== 'inline') return;
    const marker = inline.content.match(/^\[([ xX])\](?:[ \t]+|$)/);
    const line = token.map?.[0];
    if (!marker || line === undefined || inline.children?.[0]?.type !== 'text') return;
    const source = content.slice(starts[line], starts[line + 1]);
    const prefix = source.match(/^([ \t]*(?:>[ \t]*)*(?:[-+*]|\d+[.)])[ \t]+\[)([ xX])\](?:\s|$)/);
    if (!prefix) return;
    const label = inline.children.map(child => ['text', 'code_inline', 'image'].includes(child.type) ? child.content : child.type === 'softbreak' || child.type === 'hardbreak' ? '\n' : '').join('').replace(/^\[[ xX]\](?:[ \t]+|$)/, '').split('\n')[0];
    entries.set(index, { inline, task: { line, offset: starts[line] + prefix[1].length, checked: marker[1] !== ' ', label } });
  });
  return entries;
}
export function markdownTasks(content: string): MarkdownTask[] {
  return [...taskEntries(content, taskParser.parse(content, {})).values()].map(entry => entry.task);
}
/** Only change the original marker; code blocks, spacing and line endings stay intact. */
export function setMarkdownTaskChecked(content: string, task: MarkdownTask, checked: boolean): string {
  const current = markdownTasks(content).find(item => item.line === task.line && item.offset === task.offset && item.label === task.label && item.checked === task.checked);
  return current && current.checked !== checked ? content.slice(0, current.offset) + (checked ? 'x' : ' ') + content.slice(current.offset + 1) : content;
}
export function clearMarkdownTaskChecks(content: string): string {
  const checked = markdownTasks(content).filter(task => task.checked);
  if (!checked.length) return content;
  const characters = content.split('');
  checked.forEach(task => { characters[task.offset] = ' '; });
  return characters.join('');
}

/** RichText does not inherit browser stylesheet selectors consistently. Style each node. */
export function createMarkdownRenderer(resolveImage: (source: string) => string, { inheritTypography = false, compact = false, attachmentImages = false, passive = false }: { inheritTypography?: boolean; compact?: boolean; attachmentImages?: boolean; passive?: boolean } = {}) {
  const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true, typographer: false });
  const textStyle = (style: string) => inheritTypography ? `${style}font-size:inherit;color:inherit;` : style;
  const styles: Record<string, string> = {
    paragraph_open: `margin:0 0 ${passive ? 0 : compact ? 4 : 18}px;line-height:${compact ? 1.65 : 1.95};word-wrap:break-word;`,
    blockquote_open: `margin:${compact ? 6 : 22}px 0;padding:${compact ? '6px 8px' : '14px 18px'};border-left:4px solid #91ccbc;background:#182b38;color:#d3e3e5;`,
    bullet_list_open: `padding-left:24px;margin:${passive ? '0' : compact ? '4px 0 6px' : '12px 0 20px'};`,
    ordered_list_open: `padding-left:26px;margin:${passive ? '0' : compact ? '4px 0 6px' : '12px 0 20px'};`,
    list_item_open: `margin:${passive ? 0 : compact ? 2 : 6}px 0;line-height:${compact ? 1.65 : 1.9};`,
    strong_open: 'font-weight:700;color:#f3eee4;',
    em_open: 'font-style:italic;color:#bed9ea;',
    s_open: 'text-decoration:line-through;color:#8c9aad;',
    link_open: 'color:#a9cdff;text-decoration:underline;word-break:break-all;',
    thead_open: 'background:#233a54;color:#f5f2e9;',
    th_open: `padding:${compact ? 6 : 10}px;border:1px solid #496079;text-align:left;font-weight:bold;`,
    td_open: `padding:${compact ? 6 : 10}px;border:1px solid #35495f;vertical-align:top;`,
  };
  Object.entries(styles).forEach(([rule, style]) => {
    const original = markdown.renderer.rules[rule];
    markdown.renderer.rules[rule] = (tokens, index, options, env, renderer) => {
      tokens[index].attrJoin('style', textStyle(style));
      return original ? original(tokens, index, options, env, renderer) : renderer.renderToken(tokens, index, options);
    };
  });
  markdown.renderer.rules.heading_open = (tokens, index, options, _env, renderer) => {
    const level = Number(tokens[index].tag.slice(1));
    const size = (compact ? [22, 20, 18, 17, 16, 16] : [30, 27, 23, 20, 18, 17])[level - 1] || 20;
    tokens[index].attrSet('style', textStyle(`font-size:${size}px;font-weight:800;line-height:1.5;margin:${passive ? '0 0 4px' : compact ? '8px 0 4px' : '30px 0 14px'};color:#f3eee4;`));
    return renderer.renderToken(tokens, index, options);
  };
  markdown.renderer.rules.code_inline = (tokens, index) => `<code style="${textStyle(`padding:2px 5px;background:#21364c;color:#acd8ce;font-family:monospace;font-size:0.9em;word-break:break-word;${compact ? 'white-space:pre-wrap;' : ''}`)}">${markdown.utils.escapeHtml(tokens[index].content)}</code>`;
  const codeBlock = (content: string, language = '') => `<div style="margin:${compact ? 6 : 22}px 0;background:#0b1522;border:1px solid #334a61;padding:${compact ? 8 : 16}px;">${language ? `<div style="${textStyle(`font-family:monospace;font-size:11px;color:#92b2d6;margin-bottom:${compact ? 4 : 10}px;`)}">${markdown.utils.escapeHtml(language)}</div>` : ''}<pre style="${textStyle(`margin:0;font-size:13px;line-height:${compact ? 1.65 : 1.8};color:#d8e9ee;white-space:pre-wrap;word-break:break-all;font-family:monospace;`)}">${markdown.utils.escapeHtml(content)}</pre></div>`;
  markdown.renderer.rules.fence = (tokens, index) => codeBlock(tokens[index].content, tokens[index].info.trim().split(/\s+/)[0]);
  markdown.renderer.rules.code_block = (tokens, index) => codeBlock(tokens[index].content);
  markdown.renderer.rules.hr = () => `<div style="height:2px;background:#38546e;margin:${compact ? 8 : 28}px 0;"></div>`;
  markdown.renderer.rules.table_open = () => `<div style="overflow-x:auto;margin:${compact ? 6 : 22}px 0;"><table style="${textStyle('width:100%;border-collapse:collapse;font-size:14px;line-height:1.7;')}">`;
  markdown.renderer.rules.table_close = () => '</table></div>';
  const image = markdown.renderer.rules.image!;
  markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
    const source = tokens[index].attrGet('src')?.trim() ?? '';
    if (!/^(https?:\/\/|\/[^/])/i.test(source)) return '';
    const resolved = resolveImage(source);
    if (!resolved || !/^https?:\/\//i.test(resolved)) return '';
    tokens[index].attrSet('src', resolved);
    tokens[index].attrSet('style', `${attachmentImages ? 'width:100%;max-width:320px;max-height:240px;object-fit:contain;' : 'max-width:100%;'}height:auto;display:block;margin:${compact ? 6 : 18}px auto;`);
    return image(tokens, index, options, env, renderer);
  };
  if (passive) {
    markdown.renderer.rules.link_open = () => '<span style="text-decoration:underline;">';
    markdown.renderer.rules.link_close = () => '</span>';
  }
  const wrap = (html: string) => `<div style="${textStyle(`font-size:16px;line-height:${compact ? 1.65 : 1.95};color:#d2dce8;word-wrap:break-word;${compact ? 'white-space:normal;' : ''}`)}">${html}</div>`;
  function prepare(content: string, interactive: boolean) {
    const env = {}, tokens = markdown.parse(content, env), entries = taskEntries(content, tokens);
    for (const [index, { inline, task }] of entries) {
      if (passive) tokens[index].attrJoin('style', 'list-style-type:none;');
      const first = inline.children![0];
      first.content = first.content.replace(/^\[[ xX]\](?:[ \t]+|$)/, interactive ? '' : `${task.checked ? '☑' : '☐'} `);
    }
    return { env, tokens, entries };
  }
  function render(content: string) {
    const { env, tokens } = prepare(trimTextEnd(content), false);
    return wrap(markdown.renderer.render(tokens, markdown.options, env));
  }
  function blocks(content: string): MarkdownBlock[] {
    const { env, tokens, entries } = prepare(content, true);
    const html = (part: Token[]) => wrap(markdown.renderer.render(part, markdown.options, env));
    function read(from: number, to: number, list = false): MarkdownBlock[] {
      const result: MarkdownBlock[] = []; let pending: Token[] = [];
      const flush = () => { if (pending.length) { result.push({ kind: 'html', html: html(pending) }); pending = []; } };
      for (let index = from; index < to; index++) {
        const token = tokens[index];
        if (['bullet_list_open', 'ordered_list_open', 'list_item_open', 'blockquote_open'].includes(token.type)) {
          let end = index + 1, depth = 1;
          for (; end < to; end++) { depth += tokens[end].nesting; if (!depth) break; }
          if (list && token.type === 'list_item_open' || [...entries.keys()].some(key => key >= index && key < end)) {
            flush();
            const kind = token.type === 'list_item_open' ? 'item' : token.type === 'blockquote_open' ? 'quote' : 'list';
            result.push({ kind, children: read(index + 1, end, kind === 'list'), task: entries.get(index)?.task, start: token.type === 'ordered_list_open' ? Number(token.attrGet('start') || 1) : undefined });
            index = end; continue;
          }
        }
        pending.push(token);
      }
      flush(); return result;
    }
    return read(0, tokens.length);
  }
  return Object.assign(render, { blocks });
}

// Reads Claude Code's live output (--output-format stream-json: one JSON event per line) and turns it into what the
// Atelier shows: Claude's words, each action in plain French, refusals, the final answer. Unknown events are ignored:
// a newer Claude Code must never break the Atelier.

import { isAbsolute, relative, sep } from 'node:path';
import { z } from 'zod';

export type StreamEvent =
  | { type: 'init'; model: string; sessionId: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; id: string; name: string; input: Record<string, unknown> }
  | { type: 'tool-result'; id: string; isError: boolean; text: string }
  | {
      type: 'result';
      isError: boolean;
      subtype: string;
      text: string;
      sessionId?: string;
      costUsd?: number;
      turns?: number;
    }
  | { type: 'rate-limit'; status: string; resetsAt?: number }
  | { type: 'noise'; text: string };

const Init = z.object({
  type: z.literal('system'),
  subtype: z.literal('init'),
  session_id: z.string(),
  model: z.string(),
});
const Text = z.object({ type: z.literal('text'), text: z.string() });
const ToolUse = z.object({
  type: z.literal('tool_use'),
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()).catch({}),
});
const ToolResult = z.object({
  type: z.literal('tool_result'),
  tool_use_id: z.string(),
  is_error: z.boolean().optional(),
  content: z.unknown(),
});
const Message = z.object({
  type: z.enum(['assistant', 'user']),
  message: z.object({ content: z.union([z.string(), z.array(z.unknown())]) }),
});
const Result = z.object({
  type: z.literal('result'),
  subtype: z.string(),
  is_error: z.boolean().optional(),
  result: z.string().optional(),
  session_id: z.string().optional(),
  total_cost_usd: z.number().optional(),
  num_turns: z.number().optional(),
});
const RateLimit = z.object({
  type: z.literal('rate_limit_event'),
  rate_limit_info: z.object({ status: z.string(), resetsAt: z.number().optional() }),
});

const TEXT_MAX = 2000;

/** The text of a tool result: a string, or text parts (images are skipped). */
function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map((part) => Text.safeParse(part))
    .filter((part) => part.success)
    .map((part) => part.data.text)
    .join('\n');
}

function blockEvents(block: unknown): StreamEvent[] {
  const text = Text.safeParse(block);
  if (text.success) return text.data.text.trim() ? [{ type: 'text', text: text.data.text.slice(0, TEXT_MAX) }] : [];
  const tool = ToolUse.safeParse(block);
  if (tool.success) return [{ type: 'tool', id: tool.data.id, name: tool.data.name, input: tool.data.input }];
  const result = ToolResult.safeParse(block);
  if (result.success) {
    const { tool_use_id: id, is_error: isError = false, content } = result.data;
    return [{ type: 'tool-result', id, isError, text: resultText(content).slice(0, TEXT_MAX) }];
  }
  return [];
}

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

/** The events of one output line. A line that is not JSON is "noise" (kept to explain a failure). */
export function interpretLine(line: string): StreamEvent[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  const data = parse(trimmed);
  if (data === undefined) return [{ type: 'noise', text: trimmed.slice(0, TEXT_MAX) }];
  const init = Init.safeParse(data);
  if (init.success) return [{ type: 'init', model: init.data.model, sessionId: init.data.session_id }];
  const message = Message.safeParse(data);
  if (message.success) {
    const content = message.data.message.content;
    return typeof content === 'string' ? [] : content.flatMap(blockEvents);
  }
  const result = Result.safeParse(data);
  if (result.success) {
    const r = result.data;
    return [
      {
        type: 'result',
        isError: r.is_error ?? r.subtype !== 'success',
        subtype: r.subtype,
        text: r.result ?? '',
        sessionId: r.session_id,
        costUsd: r.total_cost_usd,
        turns: r.num_turns,
      },
    ];
  }
  const limit = RateLimit.safeParse(data);
  if (limit.success) {
    const info = limit.data.rate_limit_info;
    return [{ type: 'rate-limit', status: info.status, resetsAt: info.resetsAt }];
  }
  return [];
}

const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const SHORT = 90;

function short(value: unknown, max = SHORT): string {
  const text = String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** A path as Alexis reads it: relative to the Atelier when inside it. */
export function displayPath(path: unknown, root: string): string {
  const text = String(path ?? '');
  if (!isAbsolute(text)) return text;
  const inside = relative(root, text);
  return inside && !inside.startsWith('..') ? inside.split(sep).join('/') : text;
}

function currentTodo(input: Record<string, unknown>): string {
  const todos = Array.isArray(input.todos) ? input.todos : [];
  const parsed = todos
    .map((todo) => z.object({ content: z.string(), status: z.string() }).safeParse(todo))
    .filter((todo) => todo.success)
    .map((todo) => todo.data);
  return (parsed.find((todo) => todo.status === 'in_progress') ?? parsed[0])?.content ?? '';
}

/** One action of Claude, in plain French. */
export function describeTool(name: string, input: Record<string, unknown>, root: string): string {
  const file = displayPath(input.file_path, root);
  switch (name) {
    case 'Read':
      return IMAGE.test(file) ? `Regarde ${file}` : `Lit ${file}`;
    case 'Write':
      return `Écrit ${file}`;
    case 'Edit':
    case 'MultiEdit':
      return `Modifie ${file}`;
    case 'Bash':
      return `Lance « ${short(input.command)} »`;
    case 'Glob':
      return `Cherche les fichiers « ${short(input.pattern)} »`;
    case 'Grep':
      return `Cherche « ${short(input.pattern)} »`;
    case 'WebSearch':
      return `Cherche sur le web : « ${short(input.query)} »`;
    case 'WebFetch':
      return `Lit la page ${short(input.url)}`;
    case 'TodoWrite':
      return `Planifie : ${short(currentTodo(input)) || 'les étapes'}`;
    default:
      return `Utilise ${name}`;
  }
}

/** A refusal by the permission rules (as opposed to a tool that failed). */
export function isDenial(text: string): boolean {
  return /permission|denied|not allowed|refus/i.test(text);
}

/** Claude stopped on the plan's usage limit (wording varies across versions: match loosely). */
export function isUsageLimit(text: string): boolean {
  return /usage limit|rate limit|limit reached|hit your limit|limite/i.test(text);
}

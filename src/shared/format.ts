// French wording shared by the server, the Pilotage rules and the interface.

/** "1 phrase", "3 phrases" (French: 0 and 1 take the singular). */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count > 1 ? many : one}`;
}

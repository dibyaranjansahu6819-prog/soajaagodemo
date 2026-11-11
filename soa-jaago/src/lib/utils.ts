/**
 * cn — tiny className joiner (shadcn-style helper without the clsx/tailwind-merge deps).
 * Falsy values are dropped: cn('a', cond && 'b', undefined) → 'a b' | 'a'.
 */
export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

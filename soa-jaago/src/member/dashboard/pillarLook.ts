import type { LucideIcon } from 'lucide-react';
import { GraduationCap, Sprout, HeartPulse, Megaphone, PenLine, House, ShieldCheck, Users, Scale, Sparkles, PawPrint, LifeBuoy, Brush, Recycle } from 'lucide-react';

/** One colour + icon per pillar/category — used instead of stock photos on dashboard cards. */
const LOOKS: [RegExp, { color: string; icon: LucideIcon }][] = [
  [/educat/i, { color: '#2563eb', icon: GraduationCap }],
  [/environ/i, { color: '#16a34a', icon: Sprout }],
  [/health/i, { color: '#dc2626', icon: HeartPulse }],
  [/arts/i, { color: '#8b5cf6', icon: PenLine }],
  [/aware/i, { color: '#f59e0b', icon: Megaphone }],
  [/village|rural/i, { color: '#b45309', icon: House }],
  [/addict/i, { color: '#0891b2', icon: ShieldCheck }],
  [/women/i, { color: '#db2777', icon: Users }],
  [/custom/i, { color: '#a16207', icon: Scale }],
  [/self/i, { color: '#ea580c', icon: Sparkles }],
  [/animal/i, { color: '#65a30d', icon: PawPrint }],
  [/relief/i, { color: '#0f766e', icon: LifeBuoy }],
  [/clean/i, { color: '#0d9488', icon: Recycle }],
  [/culture/i, { color: '#9333ea', icon: Brush }],
];

export function pillarLook(name: string): { color: string; icon: LucideIcon } {
  return LOOKS.find(([re]) => re.test(name))?.[1] ?? { color: '#475569', icon: Users };
}

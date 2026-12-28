import { useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import './ExpandingNavBar.css';

/**
 * ExpandingNavBar: a rounded pill of icon links. The current page shows its icon *and* its label (the label slides
 * open with a spring); hovering or focusing any other link previews its label the same way, so the bar stays compact
 * but is never a row of mystery icons.
 *
 * Adapted from the "bottom-nav-bar" (shadcn/Tailwind) component: this project has no Tailwind, so the classes live
 * in ExpandingNavBar.css; the links are real router links instead of buttons with local state.
 */
export type ExpandingNavItem = { label: string; href: string; icon: LucideIcon };

type LinkLike = ComponentType<{ to: string; className?: string; children?: ReactNode; 'aria-current'?: 'page'; 'aria-label'?: string; onMouseEnter?: () => void; onMouseLeave?: () => void; onFocus?: () => void; onBlur?: () => void }>;

type Props = {
  items: ExpandingNavItem[];
  activeHref: string;
  linkComponent: LinkLike;
  /** extra controls after a divider (e.g. search) */
  trailing?: ReactNode;
  className?: string;
  label?: string;
};

const LABEL_WIDTH = 120;
const SPRING = { type: 'spring', stiffness: 350, damping: 32 } as const;

function isActive(href: string, path: string) {
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}

export default function ExpandingNavBar({ items, activeHref, linkComponent: LinkC, trailing, className, label = 'Main' }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);

  return (
    <motion.nav
      initial={{ scale: 0.94, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
      aria-label={label}
      className={cn('xnav', className)}
      onMouseLeave={() => setHovered(null)}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = isActive(item.href, activeHref);
        const open = active || hovered === item.href;
        return (
          <LinkC
            key={item.href}
            to={item.href}
            className={cn('xnav__item', active && 'is-active', !active && open && 'is-peek')}
            aria-current={active ? 'page' : undefined}
            aria-label={item.label}
            onMouseEnter={() => setHovered(item.href)}
            onFocus={() => setHovered(item.href)}
            onBlur={() => setHovered((h) => (h === item.href ? null : h))}
          >
            <Icon size={20} strokeWidth={2} aria-hidden className="xnav__icon" />
            <motion.span
              initial={false}
              animate={{ width: open ? 'auto' : 0, opacity: open ? 1 : 0, marginLeft: open ? 8 : 0 }}
              transition={{ width: SPRING, opacity: { duration: 0.19 }, marginLeft: { duration: 0.19 } }}
              className="xnav__label"
              style={{ maxWidth: LABEL_WIDTH }}
            >
              <span title={item.label}>{item.label}</span>
            </motion.span>
          </LinkC>
        );
      })}
      {trailing && (
        <>
          <span className="xnav__divider" aria-hidden="true" />
          <span className="xnav__trailing">{trailing}</span>
        </>
      )}
    </motion.nav>
  );
}

import {
  Lightbulb,
  MessageSquare,
  CircleHelp,
  BookOpen,
  Sprout,
  GraduationCap,
  HeartPulse,
  House,
  Venus,
  CigaretteOff,
  Flower2,
  Scale,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { DiscussionKind, ThemeKey } from '../../data/communityData';

/** Line icons for post types + themes, matching the Jaago Voices lucide icon set. */
export const KIND_ICONS: Record<DiscussionKind, LucideIcon> = {
  'Idea Pitch': Lightbulb,
  Discussion: MessageSquare,
  Question: CircleHelp,
  Story: BookOpen,
};

export const THEME_ICONS: Record<ThemeKey, LucideIcon> = {
  Environment: Sprout,
  Education: GraduationCap,
  Health: HeartPulse,
  'Village Dev': House,
  'Women Empowerment': Venus,
  'De-Addiction': CigaretteOff,
  'Self-Refinement': Flower2,
  'Evil Customs': Scale,
};

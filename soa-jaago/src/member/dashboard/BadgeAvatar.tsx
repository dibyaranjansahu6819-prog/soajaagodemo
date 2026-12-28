/**
 * BadgeAvatar: the member's profile icon in the dashboard header. A person silhouette in a glossy circle painted
 * in the colour of the member's current semester badge (memberImpact.ts TIERS: Seedling green … JAAGO Legend gold),
 * so the icon itself shows which badge they have earned.
 */
export default function BadgeAvatar({ color, size = 36 }: { color: string; size?: number }) {
  const id = `ba-${color.replace('#', '')}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.55" />
          <stop offset="1" stopColor={color} />
        </linearGradient>
        <radialGradient id={`${id}-gloss`} cx="0.3" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <circle cx="24" cy="24" r="23" />
        </clipPath>
      </defs>
      <circle cx="24" cy="24" r="23" fill={`url(#${id}-bg)`} />
      <g clipPath={`url(#${id}-clip)`} fill="#ffffff">
        <circle cx="24" cy="19" r="7.5" fillOpacity="0.82" />
        <ellipse cx="24" cy="40" rx="14.5" ry="9.5" fillOpacity="0.72" />
      </g>
      <circle cx="24" cy="24" r="23" fill={`url(#${id}-gloss)`} />
      <circle cx="24" cy="24" r="22.5" fill="none" stroke="#ffffff" strokeOpacity="0.55" />
    </svg>
  );
}

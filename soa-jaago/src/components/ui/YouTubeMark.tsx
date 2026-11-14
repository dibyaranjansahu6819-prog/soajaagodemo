/** The YouTube play mark (red rounded rectangle + white triangle). */
export default function YouTubeMark({ size = 68, muted = false }: { size?: number; muted?: boolean }) {
  return (
    <svg viewBox="0 0 68 48" width={size} height={(size * 48) / 68} aria-hidden="true">
      <path
        fill={muted ? '#cbd5e1' : '#ff0033'}
        d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z"
      />
      <path d="M27 34V14l18 10z" fill="#fff" />
    </svg>
  );
}

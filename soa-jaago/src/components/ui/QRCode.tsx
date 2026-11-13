import { useMemo } from 'react';
import { encodeQR } from '../../lib/qrcode';

/** Crisp SVG QR code. `value` ≤ ~200 characters. */
export default function QRCode({
  value,
  size = 168,
  fg = '#0f172a',
  bg = '#ffffff',
  className,
}: {
  value: string;
  size?: number;
  fg?: string;
  bg?: string;
  className?: string;
}) {
  const { path, n } = useMemo(() => {
    const m = encodeQR(value);
    let d = '';
    m.forEach((row, y) =>
      row.forEach((dark, x) => {
        if (dark) d += `M${x + 4} ${y + 4}h1v1h-1z`;
      })
    );
    return { path: d, n: m.length + 8 };
  }, [value]);

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox={`0 0 ${n} ${n}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Attendance QR code"
    >
      <rect width={n} height={n} fill={bg} />
      <path d={path} fill={fg} />
    </svg>
  );
}

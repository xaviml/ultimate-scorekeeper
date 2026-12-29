import { encode } from 'uqr';

/**
 * `text` as a QR code. Black on white whatever the theme, with the white margin around it
 * that cameras need.
 */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, data } = encode(text, { border: 4, ecc: 'M' });
  const dark = data
    .flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="mx-auto block w-[min(100%,55dvh)] rounded-md bg-white"
    >
      <path d={dark} fill="black" />
    </svg>
  );
}

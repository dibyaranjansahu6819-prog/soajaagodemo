import './LazyLoader.css';

/**
 * LazyLoader: the JAAGO loading symbol. A small diya with a breathing flame and a turning ring, centred in whatever
 * box it sits in. It fades in only after 350 ms, so on a fast connection it never flashes; on a slow one it tells the
 * visitor something is on its way. Transform/opacity only.
 */
export default function LazyLoader({ label = 'Loading…', inline = false }: { label?: string; inline?: boolean }) {
  return (
    <span className={`jaago-loader${inline ? ' is-inline' : ''}`} role="status" aria-live="polite">
      <span className="jaago-loader__ring" aria-hidden="true" />
      <img className="jaago-loader__logo" src="/images/jaago-logo.png" alt="" aria-hidden="true" width={26} height={26} />
      <span className="jaago-loader__sr">{label}</span>
    </span>
  );
}

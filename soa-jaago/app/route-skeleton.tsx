// Loading placeholder for client-only routes: a header bar and content blocks shaped like the
// page, so nothing jumps when the real page arrives (CLS). Server Component, no JavaScript.
export default function RouteSkeleton({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="route-skeleton" role="status" aria-live="polite" aria-busy="true">
      <span className="route-skeleton__sr">{label}</span>
      <div className="route-skeleton__bar" />
      <div className="route-skeleton__body">
        <div className="route-skeleton__block is-hero" />
        <div className="route-skeleton__row">
          <div className="route-skeleton__block" />
          <div className="route-skeleton__block" />
        </div>
      </div>
    </div>
  );
}

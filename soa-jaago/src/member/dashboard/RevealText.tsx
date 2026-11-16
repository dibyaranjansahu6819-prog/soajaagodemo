import { Fragment, useEffect, useRef, useState } from 'react';

/**
 * Text that reveals word by word (each word rises out of a mask and un-blurs) the first time
 * it scrolls into view. The full sentence stays in the DOM as plain text for screen readers.
 */
export default function RevealText({ text, className = '', delay = 0 }: { text: string; className?: string; delay?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setInView(true);
        io.disconnect();
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span ref={ref} className={`rt${inView ? ' is-in' : ''}${className ? ` ${className}` : ''}`} style={{ ['--rt-d' as string]: `${delay}ms` }}>
      {words.map((w, i) => (
        <Fragment key={`${w}-${i}`}>
          <span className="rt-w">
            <span className="rt-i" style={{ ['--i' as string]: i }}>
              {w}
            </span>
          </span>
          {i < words.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  );
}

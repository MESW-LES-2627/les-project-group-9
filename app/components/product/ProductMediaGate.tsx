import {useEffect, useRef} from 'react';
import {ProductPageSkeleton} from '~/components/product/ProductPageSkeleton';

const READY_TIMEOUT_MS = 8000;

type Props = {
  ready: boolean;
  /** Reveals the page if the image never settles, so the route cannot hang. */
  onTimeout: () => void;
  className?: string;
  children: React.ReactNode;
};

/**
 * Hides the product page behind a skeleton until its primary image has loaded
 * and decoded. The page remains rendered for SEO; only interaction and paint
 * are held back.
 */
export function ProductMediaGate({
  ready,
  onTimeout,
  className = '',
  children,
}: Props) {
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ready) return;

    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previous;
    };
  }, [ready]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    if (ready) {
      content.removeAttribute('inert');
    } else {
      content.setAttribute('inert', '');
    }
  }, [ready]);

  useEffect(() => {
    if (ready) return;

    const timeout = window.setTimeout(onTimeout, READY_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [onTimeout, ready]);

  return (
    <>
      {ready ? null : <ProductPageSkeleton />}

      <div
        ref={contentRef}
        aria-busy={!ready}
        aria-hidden={ready ? undefined : true}
        className={className}
      >
        {children}
      </div>
    </>
  );
}

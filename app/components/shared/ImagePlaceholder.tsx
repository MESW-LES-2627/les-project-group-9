/**
 * An empty, decorative box that holds an image's place (article image slots,
 * articles without a featured image). Hidden from assistive technology; the
 * size comes from the caller's aspect-ratio class.
 */
export function ImagePlaceholder({className = ''}: {className?: string}) {
  return (
    <div
      aria-hidden="true"
      className={`w-full bg-linear-to-br from-cream to-secondary/70 ${className}`.trim()}
      data-placeholder=""
    />
  );
}

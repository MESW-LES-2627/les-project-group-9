import {
  engravingTextLayout,
  type EngravingArea,
  type PreviewImage,
} from '~/lib/customization-preview';

type PersonalizationPreviewProps = {
  image: PreviewImage;
  /** Alt text used when the Shopify image has none. */
  fallbackAlt: string;
  /** Normalized, valid engraving; empty draws nothing on the plate. */
  engraving: string;
  area?: EngravingArea | null;
  /** Extra classes, e.g. to lift the phone height cap in a wider layout. */
  className?: string;
};

/**
 * Photo of the piece in the Personalize dialog. When the product has an
 * engraving area, the shopper's text is drawn on the blank plate as they
 * type; the SVG shares the image's coordinates and fit, so it scales and
 * crops with the photo.
 */
export function PersonalizationPreview({
  image,
  fallbackAlt,
  engraving,
  area,
  className = '',
}: PersonalizationPreviewProps) {
  const layout = area ? engravingTextLayout(area, image, engraving) : null;

  return (
    // A fixed square, so photos of different sizes (or switching gem or colour)
    // never resize the dialog. The photo covers it, and the SVG uses the matching
    // `slice` fit, so the text is cropped and placed exactly like the photo.
    <div
      className={`relative mx-auto aspect-square w-full max-w-[40vh] overflow-hidden ${className}`}
    >
      <img
        src={image.url}
        alt={image.altText || fallbackAlt}
        width={image.width ?? undefined}
        height={image.height ?? undefined}
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
      />
      {layout ? (
        <svg
          aria-hidden="true"
          data-engraving-overlay
          viewBox={`0 0 ${image.width} ${image.height}`}
          preserveAspectRatio="xMidYMid slice"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <text
            x={layout.x}
            y={layout.y}
            fontSize={layout.fontSize}
            textAnchor="middle"
            dominantBaseline="central"
            transform={`rotate(${layout.rotate} ${layout.x} ${layout.y})`}
            // Multiplied over the metal so it reads as engraved on gold and silver alike.
            className="fill-ink font-display italic opacity-60 mix-blend-multiply"
          >
            {engraving}
          </text>
        </svg>
      ) : null}
    </div>
  );
}

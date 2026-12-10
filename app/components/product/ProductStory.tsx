import {useCallback, useEffect, useRef, useState} from 'react';
import {Image} from '@shopify/hydrogen';
import {useTranslation} from '~/lib/i18n';
import type {StorySection} from '~/lib/product-story/story';

type ProductStoryProps = {
  /** Sections for the selected variant, in the merchant's order. */
  sections: StorySection[];
  /** Adds the "finish may differ" note under generic images (multi-finish products). */
  showFinishNote: boolean;
  className?: string;
};

/**
 * The product page's editorial story (US-079): merchant-written sections of
 * text and imagery. It holds no purchase state and no focusable controls, so
 * keyboard order and purchase behaviour are unchanged. Images fade in with a
 * CSS scroll-driven animation only where supported and when motion is allowed
 * (`.story-reveal` in tailwind.css); nothing waits for it.
 */
export function ProductStory({
  sections,
  showFinishNote,
  className = '',
}: ProductStoryProps) {
  const t = useTranslation();
  if (sections.length === 0) return null;

  let imageTextIndex = 0;
  return (
    <section
      aria-label={t('product.story.label')}
      data-product-story
      className={`grid gap-16 lg:gap-28 ${className}`}
    >
      {sections.map((section) => (
        <StorySectionView
          key={section.id}
          section={section}
          reverse={section.layout === 'image_text' && imageTextIndex++ % 2 === 1}
          finishNote={showFinishNote && section.variantIds.length === 0}
        />
      ))}
    </section>
  );
}

type SectionProps = {
  section: StorySection;
  /** Puts the image after the text (alternate image/text sections on wide screens). */
  reverse: boolean;
  finishNote: boolean;
};

function StorySectionView({section, reverse, finishNote}: SectionProps) {
  const t = useTranslation();
  const [imageFailed, setImageFailed] = useState(false);
  const markFailed = useCallback(() => setImageFailed(true), []);
  const image = imageFailed ? null : section.image;
  const hasText = Boolean(section.heading) || section.paragraphs.length > 0;

  // A section whose only content was its image disappears when the image fails.
  if (!image && !hasText) return null;

  const text = hasText ? <StoryText section={section} /> : null;

  if (!image || section.layout === 'text') {
    return (
      <div data-story-section={section.layout} className="max-w-[34rem]">
        {text}
      </div>
    );
  }

  const note = finishNote ? (
    <p className="mt-2 text-xs italic leading-5 text-primary">
      {t('product.story.finishNote')}
    </p>
  ) : null;

  if (section.layout === 'wide_image') {
    return (
      <div data-story-section={section.layout}>
        <figure className="m-0">
          <StoryImage
            image={image}
            ratio="aspect-[16/9]"
            sizes="(min-width: 1024px) 55vw, 100vw"
            onFail={markFailed}
          />
          {section.caption ? (
            <figcaption className="mt-2 text-xs leading-5 text-primary">
              {section.caption}
            </figcaption>
          ) : null}
          {note}
        </figure>
        {text ? <div className="mt-6 max-w-[34rem]">{text}</div> : null}
      </div>
    );
  }

  return (
    <div
      data-story-section={section.layout}
      className="grid gap-5 sm:grid-cols-2 sm:items-end sm:gap-8"
    >
      <figure className={`m-0 ${reverse ? 'sm:order-2' : ''}`}>
        <StoryImage
          image={image}
          ratio="aspect-[4/5]"
          sizes="(min-width: 1024px) 27vw, (min-width: 640px) 50vw, 100vw"
          onFail={markFailed}
        />
        {section.caption ? (
          <figcaption className="mt-2 text-xs leading-5 text-primary">
            {section.caption}
          </figcaption>
        ) : null}
        {note}
      </figure>
      {text}
    </div>
  );
}

function StoryText({section}: {section: StorySection}) {
  return (
    <div>
      {section.heading ? (
        <h2 className="font-display text-[clamp(1.5rem,2.4vw,2rem)] leading-tight">
          {section.heading}
        </h2>
      ) : null}
      {section.paragraphs.map((paragraph, index) => (
        <p
          // Plain-text paragraphs in a fixed order: the index is a stable key.
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          className={`${index > 0 || section.heading ? 'mt-3' : ''} break-words leading-7 text-bark`}
        >
          {paragraph}
        </p>
      ))}
    </div>
  );
}

type StoryImageProps = {
  image: NonNullable<StorySection['image']>;
  ratio: string;
  sizes: string;
  onFail: () => void;
};

/**
 * A lazy story image in a fixed-ratio frame (no layout shift). Reports a
 * failed load, including one that happened before hydration, when React's
 * `onError` could not see it.
 */
function StoryImage({image, ratio, sizes, onFail}: StoryImageProps) {
  const ref = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (element?.complete && element.naturalWidth === 0) onFail();
  }, [onFail]);

  return (
    <div className={`${ratio} overflow-hidden bg-secondary`}>
      <Image
        ref={ref}
        data={image}
        alt={image.altText}
        loading="lazy"
        sizes={sizes}
        className="story-reveal h-full w-full object-cover"
        onError={onFail}
      />
    </div>
  );
}

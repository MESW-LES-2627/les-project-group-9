/**
 * Blog paths and page metadata for the storefront (US-044).
 */
import type {MetaDescriptor} from 'react-router';

/** In-app path of a blog listing. */
export function blogPath(blogHandle: string): string {
  return `/blogs/${encodeURIComponent(blogHandle)}`;
}

/** In-app path of an article. */
export function articlePath(blogHandle: string, articleHandle: string): string {
  return `${blogPath(blogHandle)}/${encodeURIComponent(articleHandle)}`;
}

const DESCRIPTION_MAX = 160;

/** Shortens text to at most `max` characters, at a word boundary, with an ellipsis. */
export function truncateDescription(text: string, max = DESCRIPTION_MAX): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export type ContentMetaInput = {
  /** Shopify title of the blog or article; used when no SEO title is set. */
  title: string;
  seo?: {title?: string | null; description?: string | null} | null;
  /** Plain-text summary used when no SEO description is set. */
  summary?: string | null;
  image?: {url: string; altText?: string | null} | null;
  publishedAt?: string | null;
  type: 'website' | 'article';
};

/**
 * Title, description and Open Graph tags for a blog or article page. Values come
 * from Shopify (SEO fields first), so they arrive already translated.
 */
export function contentMeta(
  input: ContentMetaInput,
  fallbackDescription: string,
): MetaDescriptor[] {
  const title = input.seo?.title?.trim() || input.title;
  const description = truncateDescription(
    input.seo?.description?.trim() || input.summary?.trim() || fallbackDescription,
  );
  const tags: MetaDescriptor[] = [
    {title: `${title} | Jeweliette`},
    {name: 'description', content: description},
    {property: 'og:type', content: input.type},
    {property: 'og:title', content: title},
    {property: 'og:description', content: description},
  ];
  if (input.image?.url) {
    tags.push({property: 'og:image', content: input.image.url});
    if (input.image.altText) {
      tags.push({property: 'og:image:alt', content: input.image.altText});
    }
  }
  if (input.type === 'article' && input.publishedAt) {
    tags.push({property: 'article:published_time', content: input.publishedAt});
  }
  return tags;
}

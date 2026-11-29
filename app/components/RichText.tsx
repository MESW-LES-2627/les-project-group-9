import type {ReactNode} from 'react';

type Props =
  /** Raw HTML, injected as is (Shopify pages). */
  | {html: string; children?: never}
  /** Already-rendered content, e.g. `<SafeHtml>` for blog articles. */
  | {children: ReactNode; html?: never};

const RICH_TEXT_CLASSES = `
  break-words text-base leading-8 text-primary
  [&_p]:my-5
  [&_h1]:mb-5 [&_h1]:mt-10 [&_h1]:font-display [&_h1]:text-3xl [&_h1]:text-ink
  [&_h2]:mb-4 [&_h2]:mt-10 [&_h2]:clear-both [&_h2]:font-display [&_h2]:text-2xl [&_h2]:text-ink
  [&_h3]:mb-3 [&_h3]:mt-8 [&_h3]:clear-both [&_h3]:font-display [&_h3]:text-xl [&_h3]:text-ink
  [&_ul]:my-5 [&_ul]:list-disc [&_ul]:pl-6
  [&_ol]:my-5 [&_ol]:list-decimal [&_ol]:pl-6
  [&_li]:my-2
  [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4
  [&_strong]:font-semibold [&_strong]:text-ink
  [&_blockquote]:my-6 [&_blockquote]:bg-secondary/30 [&_blockquote]:p-6
  [&_blockquote[data-variant=pull]]:my-10 [&_blockquote[data-variant=pull]]:border-y
  [&_blockquote[data-variant=pull]]:border-line [&_blockquote[data-variant=pull]]:bg-transparent
  [&_blockquote[data-variant=pull]]:px-2 [&_blockquote[data-variant=pull]]:py-8
  [&_blockquote[data-variant=pull]]:text-center [&_blockquote[data-variant=pull]]:font-display
  [&_blockquote[data-variant=pull]]:text-2xl [&_blockquote[data-variant=pull]]:leading-snug
  [&_blockquote[data-variant=pull]]:text-ink [&_blockquote[data-variant=pull]_p]:my-0
  [&_hr]:clear-both [&_hr]:mx-auto [&_hr]:my-12 [&_hr]:w-24 [&_hr]:border-line
  [&_figure]:my-8 [&_figure_figure]:my-0
  [&_figcaption]:mt-3 [&_figcaption]:text-sm [&_figcaption]:leading-6 [&_figcaption]:text-primary
  [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_figure_img]:my-0
  [&_table]:my-6 [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto
  [&_td]:border [&_td]:border-line [&_td]:p-3
  [&_th]:border [&_th]:border-line [&_th]:p-3 [&_th]:text-left
`;

/** Typography for Shopify rich text (pages, blog articles). */
export function RichText(props: Props) {
  if (props.html !== undefined) {
    return (
      <div
        className={RICH_TEXT_CLASSES}
        dangerouslySetInnerHTML={{__html: props.html}}
      />
    );
  }
  return <div className={RICH_TEXT_CLASSES}>{props.children}</div>;
}

import {renderToString} from 'react-dom/server';
import {render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';
import {RichText} from '~/components/RichText';
import {SafeHtml} from '~/components/shared/SafeHtml';

describe('SafeHtml', () => {
  it('renders allowed article markup as real elements', () => {
    render(
      <RichText>
        <SafeHtml html={'<h2>Care</h2><p>Keep it <strong>dry</strong>.</p><ul><li>One</li></ul><a href="/pages/about">About</a>'} />
      </RichText>,
    );

    expect(screen.getByRole('heading', {level: 2, name: 'Care'})).toBeInTheDocument();
    expect(screen.getByText('dry').tagName).toBe('STRONG');
    expect(screen.getByRole('listitem')).toHaveTextContent('One');
    expect(screen.getByRole('link', {name: 'About'})).toHaveAttribute('href', '/pages/about');
  });

  it('never creates scripts, handlers or javascript links', () => {
    const {container} = render(
      <SafeHtml
        html={'<p onclick="window.hacked=1">Text</p><script>window.hacked=1</script><img src="x" onerror="window.hacked=1"><a href="javascript:alert(1)">Bad</a>'}
      />,
    );

    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[onclick]')).toBeNull();
    expect(screen.getByText('Bad')).not.toHaveAttribute('href');
    expect((window as unknown as {hacked?: number}).hacked).toBeUndefined();
  });

  it('shows markup-like text as text', () => {
    render(<SafeHtml html={'<p>&lt;b&gt;not bold&lt;/b&gt;</p>'} />);
    expect(screen.getByText('<b>not bold</b>')).toBeInTheDocument();
  });

  it('renders table cell spans as React props', () => {
    const {container} = render(
      <SafeHtml html={'<table><tbody><tr><td colspan="2">Wide</td></tr></tbody></table>'} />,
    );
    expect(container.querySelector('td')).toHaveAttribute('colspan', '2');
  });

  it('renders an empty slot as a hidden placeholder with the slot ratio', () => {
    const {container} = render(
      <SafeHtml html={'<figure data-image-slot="01" data-layout="inline" data-ratio="4:5"></figure>'} />,
    );
    const figure = container.querySelector('figure');
    expect(figure).toHaveAttribute('aria-hidden', 'true');
    expect(figure?.className).toContain('md:float-right');
    const placeholder = container.querySelector('[data-placeholder]');
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    expect(placeholder?.className).toContain('aspect-[4/5]');
    expect(container).not.toHaveTextContent(/.+/);
  });

  it('keeps the caption of an empty slot readable, and hides only the box', () => {
    render(<SafeHtml html={'<figure data-image-slot="01"><figcaption>A caption</figcaption></figure>'} />);
    const figure = screen.getByText('A caption').closest('figure') as HTMLElement;
    expect(figure).not.toHaveAttribute('aria-hidden');
    expect(figure.querySelector('[data-placeholder]')?.className).toContain('aspect-video');
  });

  it('renders an uploaded slot image lazily, with alt text and the slot ratio', () => {
    render(
      <SafeHtml
        html={'<figure data-image-slot="02" data-layout="wide" data-ratio="21:9"><img src="https://cdn.shopify.com/s/a.jpg" alt="Chains on a table" width="2100" height="900"><figcaption>Cap</figcaption></figure>'}
      />,
    );
    const img = screen.getByRole('img', {name: 'Chains on a table'});
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img.className).toContain('aspect-[21/9]');
    expect(img.closest('figure')?.className).toContain('lg:-mx-24');
    expect(document.querySelector('[data-placeholder]')).toBeNull();
  });

  it('lays out a pair as a grid of two slot figures', () => {
    const {container} = render(
      <SafeHtml html={'<figure data-layout="pair"><figure data-image-slot="02" data-ratio="1:1"></figure><figure data-image-slot="03" data-ratio="1:1"></figure></figure>'} />,
    );
    const outer = container.querySelector('figure[data-layout="pair"]');
    expect(outer?.className).toContain('sm:grid-cols-2');
    expect(container.querySelectorAll('[data-placeholder]')).toHaveLength(2);
  });

  it('never uses classes or styles from the source', () => {
    const {container} = render(
      <SafeHtml html={'<figure class="evil" style="position:fixed" data-layout="wide"><figcaption class="x">C</figcaption></figure><blockquote data-variant="pull" class="y"><p>Q</p></blockquote>'} />,
    );
    expect(container.querySelector('.evil, .x, .y, [style]')).toBeNull();
    expect(container.querySelector('blockquote')).toHaveAttribute('data-variant', 'pull');
  });

  it('hydrates without errors when the source nests blocks inside a paragraph', () => {
    const html = '<p>Intro<figure data-image-slot="01"><figcaption>Caption</figcaption></figure>after<p>Next<ul><li>One<li>Two</ul>';
    const container = document.createElement('div');
    // The browser parses the server markup itself, so invalid nesting would be restructured here.
    container.innerHTML = renderToString(<SafeHtml html={html} />);
    document.body.append(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      render(<SafeHtml html={html} />, {container, hydrate: true});

      expect(errors).not.toHaveBeenCalled();
      expect(container.querySelector('p figure, p p, p ul, li li')).toBeNull();
      expect(container.querySelectorAll('li')).toHaveLength(2);
    } finally {
      errors.mockRestore();
    }
  });
});

import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';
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
});

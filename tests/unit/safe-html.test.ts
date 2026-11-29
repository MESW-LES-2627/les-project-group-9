import {describe, expect, it} from 'vitest';
import {
  decodeEntities,
  isSafeHref,
  isShopifyCdnUrl,
  listHtmlElements,
  parseSafeHtml,
  type SafeNode,
} from '../../app/lib/safe-html';

/** Serialises the parsed tree back to markup so tests can compare strings. */
function serialize(nodes: SafeNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') return node.text;
      const attrs = Object.entries(node.attrs)
        .map(([name, value]) => ` ${name}="${value}"`)
        .join('');
      return `<${node.tag}${attrs}>${serialize(node.children)}</${node.tag}>`;
    })
    .join('');
}

const clean = (html: string) => serialize(parseSafeHtml(html));

describe('parseSafeHtml', () => {
  it('keeps simple semantic markup', () => {
    expect(clean('<h2>Title</h2><p>A <strong>bold</strong> and <em>soft</em> line.</p><ul><li>One</li></ul>')).toBe(
      '<h2>Title</h2><p>A <strong>bold</strong> and <em>soft</em> line.</p><ul><li>One</li></ul>',
    );
  });

  it('removes scripts, styles, frames and forms with their content', () => {
    expect(
      clean('<p>Hi</p><script>alert(1)</script><style>p{}</style><iframe src="x">frame</iframe><form><button>Go</button></form><svg><a href="javascript:1">x</a></svg>'),
    ).toBe('<p>Hi</p>');
  });

  it('removes script content even when the closing tag uses another case', () => {
    expect(clean('<SCRIPT>alert(1)</ScRiPt><p>ok</p>')).toBe('<p>ok</p>');
  });

  it('drops event handlers, styles and classes', () => {
    expect(clean('<p onclick="steal()" style="color:red" class="x">Text</p>')).toBe('<p>Text</p>');
    expect(clean('<figure><img src="https://cdn.shopify.com/a.jpg" onerror="steal()" alt="A"></figure>')).toBe(
      '<figure><img src="https://cdn.shopify.com/a.jpg" alt="A" loading="lazy" decoding="async"></img></figure>',
    );
  });

  it('drops dangerous link schemes, including obfuscated ones', () => {
    for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', ' javascript:alert(1)', 'data:text/html,x', 'vbscript:x', '&#106;avascript:alert(1)']) {
      expect(clean(`<a href="${href}">x</a>`)).toBe('<a>x</a>');
    }
  });

  it('keeps safe links and marks absolute ones noopener', () => {
    expect(clean('<a href="/collections/all">All</a>')).toBe('<a href="/collections/all">All</a>');
    expect(clean('<a href="mailto:hello@example.com">Mail</a>')).toBe('<a href="mailto:hello@example.com">Mail</a>');
    expect(clean('<a href="https://example.com" target="_blank">Out</a>')).toBe(
      '<a href="https://example.com" rel="noopener noreferrer">Out</a>',
    );
  });

  it('keeps images only inside a figure, with a Shopify CDN source and alt text', () => {
    const img = (src: string, extra = ' alt="A"') => clean(`<figure><img src="${src}"${extra}></figure>`);
    expect(img('http://cdn.shopify.com/a.jpg')).toBe('<figure></figure>');
    expect(img('https://example.com/a.jpg')).toBe('<figure></figure>');
    expect(img('https://cdn.shopify.com.evil.example/a.jpg')).toBe('<figure></figure>');
    expect(img('//cdn.shopify.com/a.jpg')).toBe('<figure></figure>');
    expect(img('data:image/png;base64,AAAA')).toBe('<figure></figure>');
    expect(img('https://cdn.shopify.com/a.jpg', '')).toBe('<figure></figure>');
    expect(img('https://cdn.shopify.com/a.jpg', ' alt="A" width="20" height="abc"')).toBe(
      '<figure><img src="https://cdn.shopify.com/a.jpg" alt="A" width="20" loading="lazy" decoding="async"></img></figure>',
    );
    expect(clean('<p><img src="https://cdn.shopify.com/a.jpg" alt="A"></p>')).toBe('<p></p>');
    expect(clean('<img src="https://cdn.shopify.com/a.jpg" alt="A">')).toBe('');
  });

  it('keeps one image per figure', () => {
    expect(clean('<figure><img src="https://cdn.shopify.com/a.jpg" alt="A"><img src="https://cdn.shopify.com/b.jpg" alt="B"></figure>')).toBe(
      '<figure><img src="https://cdn.shopify.com/a.jpg" alt="A" loading="lazy" decoding="async"></img></figure>',
    );
  });

  it('keeps figure layout, slot and ratio attributes only with allowed values', () => {
    expect(clean('<figure data-layout="wide" data-image-slot="01" data-ratio="21:9"><figcaption>Cap</figcaption></figure>')).toBe(
      '<figure data-layout="wide" data-image-slot="01" data-ratio="21:9"><figcaption>Cap</figcaption></figure>',
    );
    expect(clean('<figure data-layout="giant" data-image-slot="Bad Slot!" data-ratio="2:1" class="x" style="a" data-x="y"></figure>')).toBe(
      '<figure></figure>',
    );
    expect(clean('<p data-layout="wide">x</p>')).toBe('<p>x</p>');
  });

  it('nests slot figures only directly inside a pair', () => {
    expect(
      clean('<figure data-layout="pair" data-image-slot="09"><figure data-image-slot="01" data-layout="wide"></figure><figure data-image-slot="02"></figure></figure>'),
    ).toBe('<figure data-layout="pair"><figure data-image-slot="01"></figure><figure data-image-slot="02"></figure></figure>');
    expect(clean('<figure data-layout="wide"><figure data-image-slot="01"><figcaption>a</figcaption></figure><p>after</p></figure>')).toBe(
      '<figure data-layout="wide"><figcaption>a</figcaption><p>after</p></figure>',
    );
    expect(clean('<figure data-layout="pair"><img src="https://cdn.shopify.com/a.jpg" alt="A"></figure>')).toBe(
      '<figure data-layout="pair"></figure>',
    );
  });

  it('keeps the pull-quote variant on blockquotes only', () => {
    expect(clean('<blockquote data-variant="pull"><p>Q</p></blockquote>')).toBe('<blockquote data-variant="pull"><p>Q</p></blockquote>');
    expect(clean('<blockquote data-variant="loud"><p>Q</p></blockquote>')).toBe('<blockquote><p>Q</p></blockquote>');
  });

  it('keeps separators', () => {
    expect(clean('<p>a</p><hr class="x"><p>b</p>')).toBe('<p>a</p><hr></hr><p>b</p>');
  });

  it('unwraps unknown elements and keeps their text', () => {
    expect(clean('<div><section><p>Kept</p></section></div><custom-el>text</custom-el>')).toBe('<p>Kept</p>text');
  });

  it('turns h1 into h2 so the article title stays the only h1', () => {
    expect(clean('<h1>Heading</h1>')).toBe('<h2>Heading</h2>');
  });

  it('decodes entities in text and leaves markup-like text inert', () => {
    const nodes = parseSafeHtml('<p>Fish &amp; chips &lt;script&gt; &#233; &#x263A; &bogus;</p>');
    expect(nodes).toEqual([
      {type: 'element', tag: 'p', attrs: {}, children: [{type: 'text', text: 'Fish & chips <script> é ☺ &bogus;'}]},
    ]);
  });

  it('removes comments and doctype-like declarations', () => {
    expect(clean('<!DOCTYPE html><!-- note --><p>a</p><!-- unterminated')).toBe('<p>a</p>');
  });

  it('treats a stray "<" as text', () => {
    expect(clean('<p>1 < 2</p>')).toBe('<p>1 < 2</p>');
  });

  it('closes unclosed elements and ignores stray closing tags', () => {
    expect(clean('<p>One<strong>two</p></em><p>three')).toBe('<p>One<strong>two</strong></p><p>three</p>');
  });

  it('drops whitespace-only text inside lists and tables', () => {
    expect(clean('<ul>\n  <li>a</li>\n</ul>')).toBe('<ul><li>a</li></ul>');
  });

  it('closes an open paragraph before a block, as the browser does', () => {
    expect(clean('<p>One<p>Two</p>')).toBe('<p>One</p><p>Two</p>');
    expect(clean('<p>Intro<figure data-image-slot="01"></figure>after</p>')).toBe(
      '<p>Intro</p><figure data-image-slot="01"></figure>after',
    );
    expect(clean('<p>A <strong>bold<h2>Heading</h2>')).toBe('<p>A <strong>bold</strong></p><h2>Heading</h2>');
    for (const block of ['ul', 'ol', 'blockquote', 'pre', 'table']) {
      expect(clean(`<p>a<${block}></${block}>`)).toBe(`<p>a</p><${block}></${block}>`);
    }
    expect(clean('<p>a<hr>b')).toBe('<p>a</p><hr></hr>b');
  });

  it('keeps inline elements inside a paragraph and does not close one outside a table cell', () => {
    expect(clean('<p>a <em>b</em> <a href="/x">c</a><br>d</p>')).toBe('<p>a <em>b</em> <a href="/x">c</a><br></br>d</p>');
    expect(clean('<p>a<table><tr><td><p>b</p></td></tr></table>')).toBe(
      '<p>a</p><table><tr><td><p>b</p></td></tr></table>',
    );
  });

  it('closes an open list item at the next one, but not across nested lists', () => {
    expect(clean('<ul><li>One<li>Two</ul>')).toBe('<ul><li>One</li><li>Two</li></ul>');
    expect(clean('<ul><li>One<ul><li>Inner</li></ul></li><li>Two</li></ul>')).toBe(
      '<ul><li>One<ul><li>Inner</li></ul></li><li>Two</li></ul>',
    );
  });

  it('removes everything after a script, style or textarea that is never closed', () => {
    expect(clean('<p>ok</p><script>alert(1)<p>hidden</p>')).toBe('<p>ok</p>');
    expect(clean('<p>ok</p><style>p{}</style><textarea><p>hidden</p>')).toBe('<p>ok</p>');
  });

  it('survives a tag cut off at the end of the input', () => {
    expect(clean('<p>ok</p><p')).toBe('<p>ok</p><p></p>');
    expect(clean('<p>ok</p><a href="javascript:alert(1)"')).toBe('<p>ok</p><a></a>');
    expect(clean('<p>ok</p><script')).toBe('<p>ok</p>');
  });

  it('skips stray characters inside a tag and still sanitises its attributes', () => {
    expect(clean('<p / onclick="x()">a</p>')).toBe('<p>a</p>');
    expect(clean('<a / href="/collections/all" =x>b</a>')).toBe('<a href="/collections/all">b</a>');
  });

  it('accepts empty input', () => {
    expect(parseSafeHtml('')).toEqual([]);
    expect(parseSafeHtml(null)).toEqual([]);
    expect(parseSafeHtml(undefined)).toEqual([]);
  });
});

describe('isSafeHref', () => {
  it('accepts relative and allowed absolute targets', () => {
    expect(isSafeHref('/pages/about')).toBe(true);
    expect(isSafeHref('#section')).toBe(true);
    expect(isSafeHref('https://example.com')).toBe(true);
    expect(isSafeHref('tel:+351000000000')).toBe(true);
  });

  it('rejects other schemes and empty values', () => {
    expect(isSafeHref('javascript:void(0)')).toBe(false);
    expect(isSafeHref('\u0000javascript:x')).toBe(false);
    expect(isSafeHref('   ')).toBe(false);
  });
});

describe('decodeEntities', () => {
  it('replaces invalid code points with U+FFFD', () => {
    expect(decodeEntities('&#0;&#xD800;&#1114112;')).toBe('���');
  });
});

describe('isShopifyCdnUrl', () => {
  it('accepts only https URLs on cdn.shopify.com', () => {
    expect(isShopifyCdnUrl('https://cdn.shopify.com/s/files/1/a.jpg?v=1')).toBe(true);
    expect(isShopifyCdnUrl('https://user:pw@cdn.shopify.com/a.jpg')).toBe(false);
    expect(isShopifyCdnUrl('https://cdn.shopify.com')).toBe(false);
    expect(isShopifyCdnUrl('javascript:alert(1)')).toBe(false);
  });
});

describe('listHtmlElements', () => {
  it('reports the raw start tags and attributes of a fragment, in order', () => {
    expect(listHtmlElements('<p>a</p><H2 class="x">b</H2><script>x</script>')).toEqual([
      {tag: 'p', attrs: {}},
      {tag: 'h2', attrs: {class: 'x'}},
      {tag: 'script', attrs: {}},
    ]);
  });
});

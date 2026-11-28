import {describe, expect, it} from 'vitest';
import {
  decodeEntities,
  hasHtmlAttributes,
  isSafeHref,
  listHtmlTags,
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
    expect(clean('<img src="https://cdn.shopify.com/a.jpg" onerror="steal()" alt="A">')).toBe(
      '<img src="https://cdn.shopify.com/a.jpg" alt="A"></img>',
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

  it('keeps images only with an https or protocol-relative source', () => {
    expect(clean('<img src="http://example.com/a.jpg" alt="A">')).toBe('');
    expect(clean('<img src="data:image/png;base64,AAAA">')).toBe('');
    expect(clean('<img src="//cdn.shopify.com/a.jpg" width="20" height="abc">')).toBe(
      '<img src="//cdn.shopify.com/a.jpg" width="20"></img>',
    );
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

describe('listHtmlTags and hasHtmlAttributes', () => {
  it('report the raw elements and attributes of a fragment', () => {
    expect(listHtmlTags('<p>a</p><H2>b</H2><script>x</script>').sort()).toEqual(['h2', 'p', 'script']);
    expect(hasHtmlAttributes('<p>a</p>')).toBe(false);
    expect(hasHtmlAttributes('<p class="x">a</p>')).toBe(true);
  });
});

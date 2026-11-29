/**
 * Allow-list HTML parsing for Shopify rich text (US-044 blog articles).
 *
 * The HTML is never injected as markup. It is parsed into a tree that holds only
 * allowed elements and attributes, and React renders that tree, escaping all
 * text. Anything else is removed: scripts, styles, frames, forms, event
 * handlers, inline styles, classes and links with schemes other than
 * http(s)/mailto/tel. Unknown elements are unwrapped (their text is kept).
 *
 * Article layout blocks use a few restricted data attributes, each limited to a
 * fixed list of values (`FIGURE_LAYOUTS`, `FIGURE_RATIOS`, `QUOTE_VARIANTS`);
 * the renderer maps them to its own classes. Images are kept only as the single
 * image of a `figure`, with an `https://cdn.shopify.com/` source and an `alt`.
 *
 * The module has no imports so that the blog scripts in `scripts/` can load it
 * with Node's type stripping.
 */

/** `figure[data-layout]` values. A `pair` holds two slot figures side by side. */
export const FIGURE_LAYOUTS = ['wide', 'inline', 'half', 'pair'] as const;
export type FigureLayout = (typeof FIGURE_LAYOUTS)[number];

/** `figure[data-ratio]` values (width:height). */
export const FIGURE_RATIOS = ['16:9', '21:9', '3:2', '4:3', '1:1', '4:5', '3:4'] as const;
export type FigureRatio = (typeof FIGURE_RATIOS)[number];

/** `blockquote[data-variant]` values. */
export const QUOTE_VARIANTS = ['pull'] as const;

/** `figure[data-image-slot]`: a short lower-case id such as `01`. */
export const SLOT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

export type SafeElement = {
  type: 'element';
  tag: string;
  attrs: Record<string, string>;
  children: SafeNode[];
};
export type SafeNode = {type: 'text'; text: string} | SafeElement;

/** Allowed elements and the attributes kept on each. */
const ALLOWED: Record<string, readonly string[]> = {
  p: [],
  br: [],
  hr: [],
  h2: [],
  h3: [],
  h4: [],
  h5: [],
  h6: [],
  ul: [],
  ol: [],
  li: [],
  strong: [],
  b: [],
  em: [],
  i: [],
  u: [],
  s: [],
  small: [],
  sub: [],
  sup: [],
  span: [],
  blockquote: ['data-variant'],
  cite: [],
  q: [],
  code: [],
  pre: [],
  figure: ['data-layout', 'data-image-slot', 'data-ratio'],
  figcaption: [],
  a: ['href', 'title'],
  img: ['src', 'alt', 'width', 'height'],
  table: [],
  thead: [],
  tbody: [],
  tr: [],
  th: ['colspan', 'rowspan'],
  td: ['colspan', 'rowspan'],
};

/** The page already has the article title as its only `h1`. */
const RENAMED: Record<string, string> = {h1: 'h2'};

const VOID = new Set(['br', 'hr', 'img', 'wbr', 'input', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track']);

/** Elements removed together with everything inside them. */
const DROPPED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'frame', 'frameset', 'template', 'noscript', 'svg', 'math', 'textarea', 'select', 'option', 'button', 'form', 'title', 'head', 'video', 'audio', 'canvas', 'dialog']);

/** Elements whose content the tokenizer must skip as raw text. */
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'noscript', 'iframe', 'noembed', 'noframes']);

/** Containers where whitespace-only text is invalid in the DOM (hydration warnings). */
const NO_TEXT = new Set(['table', 'thead', 'tbody', 'tr', 'ul', 'ol', 'figure']);

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  laquo: '«', raquo: '»', hellip: '…', mdash: '—',
  ndash: '–', middot: '·', bull: '•', copy: '©',
  reg: '®', trade: '™', deg: '°', times: '×',
  euro: '€', aacute: 'á', agrave: 'à', acirc: 'â',
  atilde: 'ã', ccedil: 'ç', eacute: 'é', egrave: 'è',
  ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô',
  otilde: 'õ', uacute: 'ú', ugrave: 'ù', Aacute: 'Á',
  Eacute: 'É', Ccedil: 'Ç', Oacute: 'Ó', Uacute: 'Ú',
};

/** Decodes character references; unknown named references are kept as written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, ref: string) => {
    if (ref.startsWith('#')) {
      const hex = ref[1] === 'x' || ref[1] === 'X';
      const code = Number.parseInt(ref.slice(hex ? 2 : 1), hex ? 16 : 10);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : '�';
    }
    return NAMED_ENTITIES[ref] ?? match;
  });
}

type Token =
  | {kind: 'text'; text: string}
  | {kind: 'start'; tag: string; attrs: Record<string, string>; selfClosing: boolean}
  | {kind: 'end'; tag: string};

const TAG_NAME = /^[a-zA-Z][a-zA-Z0-9-]*/;
const ATTRIBUTE = /^\s*([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/;

function tokenize(html: string): Token[] {
  const tokens: Token[] = [];
  let text = '';
  let i = 0;
  const flushText = () => {
    if (text) tokens.push({kind: 'text', text: decodeEntities(text)});
    text = '';
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      text += html.slice(i);
      break;
    }
    text += html.slice(i, lt);
    i = lt;
    const rest = html.slice(i + 1);

    if (rest.startsWith('!--')) {
      const close = html.indexOf('-->', i + 4);
      i = close === -1 ? html.length : close + 3;
      continue;
    }
    if (rest.startsWith('!') || rest.startsWith('?')) {
      const close = html.indexOf('>', i);
      i = close === -1 ? html.length : close + 1;
      continue;
    }
    if (rest.startsWith('/')) {
      const name = TAG_NAME.exec(rest.slice(1));
      if (!name) {
        text += '<';
        i += 1;
        continue;
      }
      const close = html.indexOf('>', i);
      flushText();
      tokens.push({kind: 'end', tag: name[0].toLowerCase()});
      i = close === -1 ? html.length : close + 1;
      continue;
    }

    const name = TAG_NAME.exec(rest);
    if (!name) {
      text += '<';
      i += 1;
      continue;
    }
    const tag = name[0].toLowerCase();
    let cursor = i + 1 + name[0].length;
    const attrs: Record<string, string> = {};
    for (;;) {
      const tail = html.slice(cursor);
      const end = /^\s*(\/?)>/.exec(tail);
      if (end) {
        cursor += end[0].length;
        flushText();
        tokens.push({kind: 'start', tag, attrs, selfClosing: end[1] === '/'});
        break;
      }
      const attribute = ATTRIBUTE.exec(tail);
      if (!attribute || attribute[0].length === 0) {
        // Stray "/" or an unterminated tag: skip one character, or stop at the end.
        if (cursor >= html.length) {
          flushText();
          tokens.push({kind: 'start', tag, attrs, selfClosing: false});
          break;
        }
        cursor += 1;
        continue;
      }
      const key = attribute[1].toLowerCase();
      if (!(key in attrs)) {
        attrs[key] = decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? '');
      }
      cursor += attribute[0].length;
    }
    i = cursor;

    if (RAW_TEXT.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, i);
      if (close === -1) {
        i = html.length;
      } else {
        const closeEnd = html.indexOf('>', close);
        i = closeEnd === -1 ? html.length : closeEnd + 1;
      }
      tokens.push({kind: 'end', tag});
    }
  }
  flushText();
  return tokens;
}

const ALLOWED_SCHEMES = /^(https?|mailto|tel):/i;
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Link targets: relative paths, fragments, and http(s)/mailto/tel URLs. */
export function isSafeHref(value: string): boolean {
  // Browsers ignore control characters and whitespace inside a scheme ("java\tscript:").
  const compact = Array.from(value)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code > 0x20 && !(code >= 0x7f && code <= 0x9f);
    })
    .join('');
  if (!compact) return false;
  return !HAS_SCHEME.test(compact) || ALLOWED_SCHEMES.test(compact);
}

/** Image sources: absolute `https://cdn.shopify.com/` URLs only (Shopify Files). */
export function isShopifyCdnUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!/^https:\/\/cdn\.shopify\.com\/\S+$/i.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' && url.hostname === 'cdn.shopify.com' && !url.username && !url.password;
  } catch {
    return false;
  }
}

const ENUM_ATTRIBUTES: Record<string, readonly string[]> = {
  'data-layout': FIGURE_LAYOUTS,
  'data-ratio': FIGURE_RATIOS,
  'data-variant': QUOTE_VARIANTS,
};

function sanitizeAttributes(tag: string, attrs: Record<string, string>): Record<string, string> | null {
  const kept: Record<string, string> = {};
  for (const name of ALLOWED[tag] ?? []) {
    const value = attrs[name];
    if (value === undefined) continue;
    if (name === 'href') {
      if (isSafeHref(value)) kept.href = value.trim();
    } else if (name === 'src') {
      if (isShopifyCdnUrl(value)) kept.src = value.trim();
    } else if (name in ENUM_ATTRIBUTES) {
      if (ENUM_ATTRIBUTES[name].includes(value.trim())) kept[name] = value.trim();
    } else if (name === 'data-image-slot') {
      if (SLOT_ID_PATTERN.test(value.trim())) kept[name] = value.trim();
    } else if (['width', 'height', 'colspan', 'rowspan'].includes(name)) {
      if (/^\d{1,4}$/.test(value.trim())) kept[name] = value.trim();
    } else {
      kept[name] = value;
    }
  }
  if (tag === 'img') {
    if (!kept.src || kept.alt === undefined) return null;
    kept.loading = 'lazy';
    kept.decoding = 'async';
  }
  if (tag === 'figure' && kept['data-layout'] === 'pair') {
    // A pair is only a frame for two slot figures.
    delete kept['data-image-slot'];
    delete kept['data-ratio'];
  }
  if (tag === 'a' && kept.href && /^(https?:)?\/\//i.test(kept.href)) {
    kept.rel = 'noopener noreferrer';
  }
  return kept;
}

/** An open element. `children` is null inside removed content. */
type Frame = {tag: string; children: SafeNode[] | null; attrs?: Record<string, string>};

const isElement = (node: SafeNode, tag: string) => node.type === 'element' && node.tag === tag;

/** Allowed elements whose start tag closes an open `p`, as the HTML parser does. */
const CLOSES_P = new Set(['p', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'figure', 'figcaption', 'hr', 'table']);

/**
 * Closes the open element that a start tag ends implicitly, so the tree never
 * nests a block inside a `p` or an `li` inside an `li`: the browser would
 * restructure that markup and React would fail to hydrate it. The search stops
 * at the boundaries the HTML parser uses (table cells for `p`, lists for `li`).
 */
function closeImplied(stack: Frame[], tag: string): void {
  const target = tag === 'li' ? 'li' : CLOSES_P.has(tag) ? 'p' : null;
  if (!target) return;
  const boundaries = target === 'li' ? ['ul', 'ol'] : ['table', 'td', 'th'];
  for (let index = stack.length - 1; index > 0; index--) {
    if (boundaries.includes(stack[index].tag)) return;
    if (stack[index].tag === target) {
      stack.length = index;
      return;
    }
  }
}

/**
 * Where an allowed element may appear. Images only as the one image of a
 * non-pair figure; figures nest only directly inside a pair (and then lose
 * their own layout). Returns false to unwrap the element.
 */
function fitsContext(tag: string, attrs: Record<string, string>, parent: Frame): boolean {
  const parentIsFigure = parent.tag === 'figure' && parent.attrs !== undefined;
  const parentIsPair = parentIsFigure && parent.attrs?.['data-layout'] === 'pair';
  if (tag === 'img') {
    return parentIsFigure && !parentIsPair && !(parent.children ?? []).some((node) => isElement(node, 'img'));
  }
  if (tag === 'figure' && parent.tag === 'figure') {
    if (!parentIsPair) return false;
    delete attrs['data-layout'];
  }
  return true;
}

/** Parses HTML into a tree of allowed elements. Never throws. */
export function parseSafeHtml(html: string | null | undefined): SafeNode[] {
  const root: SafeNode[] = [];
  const stack: Frame[] = [{tag: '#root', children: root}];

  for (const token of tokenize(html ?? '')) {
    const top = stack[stack.length - 1];
    if (token.kind === 'text') {
      if (!top.children) continue;
      if (NO_TEXT.has(top.tag) && !token.text.trim()) continue;
      const last = top.children[top.children.length - 1];
      if (last?.type === 'text') last.text += token.text;
      else top.children.push({type: 'text', text: token.text});
      continue;
    }

    if (token.kind === 'end') {
      const tag = RENAMED[token.tag] ?? token.tag;
      for (let index = stack.length - 1; index > 0; index--) {
        if (stack[index].tag === tag) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    const tag = RENAMED[token.tag] ?? token.tag;
    const isVoid = VOID.has(tag) || token.selfClosing;
    if (DROPPED.has(tag)) {
      if (!isVoid && !RAW_TEXT.has(tag)) stack.push({tag, children: null});
      continue;
    }
    if (!(tag in ALLOWED)) continue;

    if (top.children) closeImplied(stack, tag);
    const parent = stack[stack.length - 1];
    const attrs = parent.children ? sanitizeAttributes(tag, token.attrs) : null;
    if (parent.children && attrs && !fitsContext(tag, attrs, parent)) {
      // Unwrapped: a transparent frame keeps the children in the parent and
      // absorbs this element's closing tag.
      if (!isVoid) stack.push({tag, children: parent.children});
    } else if (parent.children && attrs) {
      const element: SafeElement = {type: 'element', tag, attrs, children: []};
      parent.children.push(element);
      if (!VOID.has(tag) && !token.selfClosing) {
        stack.push({tag, children: element.children, attrs});
      }
    } else if (!isVoid) {
      stack.push({tag, children: null});
    }
  }
  return root;
}

/** Every start tag of a fragment as written (lower-cased names, raw attributes), in order. */
export function listHtmlElements(html: string): Array<{tag: string; attrs: Record<string, string>}> {
  return tokenize(html).flatMap((token) =>
    token.kind === 'start' ? [{tag: token.tag, attrs: token.attrs}] : [],
  );
}

// src/utils/markdownExtras.ts — the two things the articles write that markdown does not know: TeX and heading ids.
//
// TeX. Markdown read the formulas as text, so `\{` lost its backslash, `_` and `*` opened emphasis inside a formula,
// and MathJax then met a different formula from the one written. A formula is now lifted out before markdown sees the
// text (one private-use character pair around its number) and put back, exactly as written, in a span MathJax reads.
// Everything else stands in a container MathJax ignores, so a price is a price: "$1.3 billion … $500 billion" is no
// formula, because a formula's first `$` touches its first character and its last `$` touches its last.
//
// Heading ids. `## Title {#title}` names the heading for the article's own contents list.

const OPEN = '\uE000';
const CLOSE = '\uE001';

const TOKENS = new RegExp(
  [
    '^ {0,3}(?<fence>`{3,}|~{3,})[^\\n]*\\n[\\s\\S]*?^ {0,3}\\k<fence>[`~]*[ \\t]*$', // a fenced block of code
    '(?<!`)(?<tick>`+)(?!`)[\\s\\S]*?[^`]\\k<tick>(?!`)', // code in a line
    '\\\\\\$', // \$, a dollar sign
    '(?<display>\\$\\$[\\s\\S]+?\\$\\$)',
    '(?<inline>\\$(?![\\s$])(?:\\\\[\\s\\S]|[^$\\\\\\n]|\\n(?!\\s*\\n))*?(?<!\\s)\\$(?!\\d))',
  ].join('|'),
  'gm',
);

export interface LiftedMath {
  /** the markdown, each formula replaced by its numbered mark */
  text: string;
  /** the formulas, delimiters included, as written */
  formulas: string[];
}

export function liftMath(markdown: string): LiftedMath {
  const formulas: string[] = [];
  const text = markdown.replace(TOKENS, (whole, ...rest) => {
    const groups = rest[rest.length - 1] as { display?: string; inline?: string };
    if (!groups.display && !groups.inline) return whole;
    formulas.push(whole);
    return `${OPEN}${formulas.length - 1}${CLOSE}`;
  });
  return { text, formulas };
}

interface Node {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

const HEADING = /^h[1-6]$/;
const HEADING_ID = /\s*\{#([A-Za-z][\w:.-]*)\}\s*$/;
const MARK = new RegExp(`${OPEN}(\\d+)${CLOSE}`);

/** rehype plugin: put the formulas back, and give each heading the id it names. */
export function rehypeArticle(formulas: string[]) {
  const formula = (n: string): Node => ({
    type: 'element',
    tagName: 'span',
    properties: { className: ['tex2jax_process'] },
    children: [{ type: 'text', value: formulas[Number(n)] ?? '' }],
  });
  const visit = (node: Node) => {
    if (!node.children) return;
    if (node.tagName && HEADING.test(node.tagName)) {
      const last = node.children[node.children.length - 1];
      const named = last?.type === 'text' ? HEADING_ID.exec(last.value ?? '') : null;
      if (named && last) {
        last.value = (last.value ?? '').slice(0, named.index);
        node.properties = { ...node.properties, id: named[1] };
      }
    }
    node.children = node.children.flatMap((child) => {
      if (child.type !== 'text') { visit(child); return [child]; }
      const parts = (child.value ?? '').split(MARK); // text, number, text, number, text
      return parts.length === 1 ? [child] : parts.map((part, i) => (i % 2 ? formula(part) : { type: 'text', value: part })).filter((n) => n.type !== 'text' || n.value);
    });
  };
  return () => (tree: Node) => visit(tree);
}

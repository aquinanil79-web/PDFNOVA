import React from 'react';
import { marked, Token, Tokens } from 'marked';

function renderInline(tokens: Token[] | undefined): React.ReactNode {
  if (!tokens || tokens.length === 0) return null;
  return tokens.map((tok, i) => {
    switch (tok.type) {
      case 'text': {
        const t = tok as Tokens.Text;
        return t.tokens ? <React.Fragment key={i}>{renderInline(t.tokens)}</React.Fragment> : t.text;
      }
      case 'strong':
        return (
          <strong key={i} className="font-semibold text-slate-900 dark:text-white">
            {renderInline((tok as Tokens.Strong).tokens)}
          </strong>
        );
      case 'em':
        return (
          <em key={i} className="italic">
            {renderInline((tok as Tokens.Em).tokens)}
          </em>
        );
      case 'codespan':
        return (
          <code
            key={i}
            className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[0.85em] text-violet-700 dark:text-violet-300"
          >
            {(tok as Tokens.Codespan).text}
          </code>
        );
      case 'link': {
        const link = tok as Tokens.Link;
        const safeHref = /^https?:\/\//i.test(link.href || '') ? link.href : '#';
        return (
          <a
            key={i}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-violet-600 dark:text-violet-400 underline hover:text-violet-700"
          >
            {renderInline(link.tokens)}
          </a>
        );
      }
      case 'br':
        return <br key={i} />;
      default:
        return <React.Fragment key={i}>{'raw' in tok ? tok.raw : ''}</React.Fragment>;
    }
  });
}

function renderBlock(tok: Token, key: number): React.ReactNode {
  switch (tok.type) {
    case 'space':
      return null;
    case 'heading': {
      const h = tok as Tokens.Heading;
      if (h.depth === 1) {
        return (
          <h2 key={key} className="font-display text-xl font-bold text-slate-900 dark:text-white mt-2 mb-3">
            {renderInline(h.tokens)}
          </h2>
        );
      }
      if (h.depth === 2) {
        return (
          <h3 key={key} className="font-display text-base font-bold text-slate-900 dark:text-white mt-5 mb-2">
            {renderInline(h.tokens)}
          </h3>
        );
      }
      return (
        <h4 key={key} className="font-display text-sm font-bold text-slate-900 dark:text-white mt-4 mb-1.5">
          {renderInline(h.tokens)}
        </h4>
      );
    }
    case 'paragraph': {
      const p = tok as Tokens.Paragraph;
      return (
        <p key={key} className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mb-3 last:mb-0">
          {renderInline(p.tokens)}
        </p>
      );
    }
    case 'list': {
      const list = tok as Tokens.List;
      const Tag = list.ordered ? 'ol' : 'ul';
      return (
        <Tag
          key={key}
          className={`${list.ordered ? 'list-decimal' : 'list-disc'} pl-5 space-y-1.5 mb-3 text-sm text-slate-700 dark:text-slate-200`}
        >
          {list.items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {item.tokens.map((child, cIdx) =>
                child.type === 'text' ? (
                  <React.Fragment key={cIdx}>
                    {'tokens' in child && child.tokens ? renderInline(child.tokens) : child.text}
                  </React.Fragment>
                ) : (
                  renderBlock(child, cIdx)
                )
              )}
            </li>
          ))}
        </Tag>
      );
    }
    case 'blockquote': {
      const bq = tok as Tokens.Blockquote;
      return (
        <blockquote
          key={key}
          className="border-l-2 border-violet-500 pl-4 py-1 my-3 text-sm italic text-slate-600 dark:text-slate-300"
        >
          {bq.tokens.map((child, cIdx) => renderBlock(child, cIdx))}
        </blockquote>
      );
    }
    case 'code': {
      const c = tok as Tokens.Code;
      return (
        <pre
          key={key}
          className="rounded-xl bg-slate-900 text-slate-100 p-3.5 text-xs font-mono overflow-x-auto my-3"
        >
          <code>{c.text}</code>
        </pre>
      );
    }
    case 'hr':
      return <hr key={key} className="border-slate-200 dark:border-slate-800 my-4" />;
    case 'table': {
      const tbl = tok as Tokens.Table;
      return (
        <div key={key} className="overflow-x-auto my-3">
          <table className="w-full text-xs border-collapse border border-slate-200 dark:border-slate-800">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70">
                {tbl.header.map((cell, idx) => (
                  <th
                    key={idx}
                    className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-left font-semibold text-slate-900 dark:text-white"
                  >
                    {renderInline(cell.tokens)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tbl.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className="border border-slate-200 dark:border-slate-800 px-3 py-2 text-slate-700 dark:text-slate-200"
                    >
                      {renderInline(cell.tokens)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    default:
      return (
        <p key={key} className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed mb-2">
          {'raw' in tok ? tok.raw : ''}
        </p>
      );
  }
}

export function SafeMarkdown({ content }: { content: string }) {
  const tokens = marked.lexer(content || '');
  return <div className="space-y-1">{tokens.map((tok, idx) => renderBlock(tok, idx))}</div>;
}

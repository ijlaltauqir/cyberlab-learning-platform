import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

/** Raw HTML in the source is not rendered, and link protocols are limited by react-markdown. */
const components: Components = {
  a: ({ href = "", children }) => (/^https?:/.test(href) ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <a href={href}>{children}</a>),
  table: ({ children }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
  pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
  h1: ({ children }) => <h2>{children}</h2>,
  // Lessons are text. Remote images would leak visits to other sites.
  img: ({ alt }) => <em>{alt}</em>,
};

export function Markdown({ children, tight }: { children: string; tight?: boolean }) {
  return <div className={tight ? "prose prose-tight" : "prose"}><ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{children}</ReactMarkdown></div>;
}

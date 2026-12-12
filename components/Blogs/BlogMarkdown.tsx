import type { ReactNode } from "react";
import { titleFont, textFont } from "@/lib/fonts";

function isSafeLinkHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (!part) return null;

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-gray-100 text-[#c25b5e] text-[0.9em] font-mono break-all"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("[")) {
      const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
      if (match) {
        const [, label, rawHref] = match;
        if (isSafeLinkHref(rawHref)) {
          const isExternal = rawHref.startsWith("http");
          return (
            <a
              key={idx}
              href={rawHref}
              target={isExternal ? "_blank" : undefined}
              rel={isExternal ? "noopener noreferrer" : undefined}
              className="text-[#de3e4f] underline underline-offset-4 hover:text-[#15161b] transition-colors font-semibold break-words"
            >
              {label}
            </a>
          );
        }
        return label;
      }
    }

    return part;
  });
}

type Block =
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "h4"; text: string }
  | { type: "hr" }
  | { type: "image"; alt: string; url: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "p"; text: string };

function parseBlocks(markdown: string): Block[] {
  const normalized = markdown.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const lines = normalized.split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    if (line.startsWith("#### ")) {
      blocks.push({ type: "h4", text: line.slice(5).trim() });
      i++;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push({ type: "h3", text: line.slice(4).trim() });
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    const imgMatch = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(line);
    if (imgMatch) {
      const [, alt, url] = imgMatch;
      if (isSafeLinkHref(url)) {
        blocks.push({ type: "image", alt: alt.trim(), url: url.trim() });
      }
      i++;
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push({ type: "h2", text: line.slice(3).trim() });
      i++;
      continue;
    }

    if (line.startsWith("# ")) {
      blocks.push({ type: "h2", text: line.slice(2).trim() });
      i++;
      continue;
    }

    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: quoteLines.filter(Boolean) });
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith(">") &&
      !/^(-{3,}|\*{3,})$/.test(lines[i].trim()) &&
      !/^!\[[^\]]*\]\([^)]+\)$/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paragraphLines.push(lines[i].trim());
      i++;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: "p", text: paragraphLines.join(" ") });
    }
  }

  return blocks;
}

export default function BlogMarkdown({
  content,
  leadFirstParagraph = true,
}: {
  content: string;
  leadFirstParagraph?: boolean;
}) {
  const blocks = parseBlocks(content);
  const firstParagraphIdx = blocks.findIndex((b) => b.type === "p");

  return (
    <article className={`blog-content ${textFont.className}`}>
      {blocks.map((block, idx) => {
        if (block.type === "h2") {
          return (
            <h2 key={idx} className={titleFont.className}>
              {renderInlineMarkdown(block.text)}
            </h2>
          );
        }

        if (block.type === "h3") {
          return (
            <h3
              key={idx}
              className={`${titleFont.className} text-2xl text-[#15161b] uppercase tracking-wide mt-8 mb-3`}
            >
              {renderInlineMarkdown(block.text)}
            </h3>
          );
        }

        if (block.type === "h4") {
          return (
            <h4
              key={idx}
              className={`${titleFont.className} text-lg text-[#15161b] uppercase tracking-wider mt-6 mb-2`}
            >
              {renderInlineMarkdown(block.text)}
            </h4>
          );
        }

        if (block.type === "hr") {
          return <hr key={idx} className="my-10 border-t border-black/10" />;
        }

        if (block.type === "image") {
          return (
            <figure key={idx} className="my-8 overflow-hidden rounded-2xl bg-[#f5f3ef]">
              <img
                src={block.url}
                alt={block.alt || "Article illustration"}
                className="block w-full max-h-[540px] object-cover"
              />
              {block.alt && (
                <figcaption className="px-4 py-2.5 text-xs text-gray-500">
                  {block.alt}
                </figcaption>
              )}
            </figure>
          );
        }

        if (block.type === "blockquote") {
          return (
            <blockquote key={idx}>
              {block.lines.map((qLine, qIdx) => {
                const isAttribution = /^[-—]\s+/.test(qLine);
                if (isAttribution) {
                  return <strong key={qIdx}>{qLine}</strong>;
                }
                return (
                  <span key={qIdx} className="block">
                    {renderInlineMarkdown(qLine)}
                  </span>
                );
              })}
            </blockquote>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={idx}>
              {block.items.map((item, liIdx) => (
                <li key={liIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={idx} className="list-decimal pl-6 my-8 space-y-3">
              {block.items.map((item, liIdx) => (
                <li key={liIdx}>{renderInlineMarkdown(item)}</li>
              ))}
            </ol>
          );
        }

        const isLead = leadFirstParagraph && idx === firstParagraphIdx;
        return (
          <p key={idx} className={isLead ? "lead" : undefined}>
            {renderInlineMarkdown(block.text)}
          </p>
        );
      })}
    </article>
  );
}

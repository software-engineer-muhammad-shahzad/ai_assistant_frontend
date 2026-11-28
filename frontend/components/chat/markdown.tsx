"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders assistant answers. Raw HTML is not allowed (react-markdown default). */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Open links in a new tab safely; wrap tables so they scroll on small screens.
          a: (props) => (
            <a {...props} target="_blank" rel="noopener noreferrer" />
          ),
          // Urdu (right-to-left) and English (left-to-right) each follow their own text direction.
          p: ({ node, ...props }) => (void node, <p dir="auto" {...props} />),
          li: ({ node, ...props }) => (void node, <li dir="auto" {...props} />),
          ul: ({ node, ...props }) => (void node, <ul dir="auto" {...props} />),
          ol: ({ node, ...props }) => (void node, <ol dir="auto" {...props} />),
          h1: ({ node, ...props }) => (void node, <h1 dir="auto" {...props} />),
          h2: ({ node, ...props }) => (void node, <h2 dir="auto" {...props} />),
          h3: ({ node, ...props }) => (void node, <h3 dir="auto" {...props} />),
          h4: ({ node, ...props }) => (void node, <h4 dir="auto" {...props} />),
          blockquote: ({ node, ...props }) => (void node, <blockquote dir="auto" {...props} />),
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

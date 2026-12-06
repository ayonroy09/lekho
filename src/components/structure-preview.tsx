import type { PreviewBlock } from "@/lib/types";

/**
 * Renders the same block structure that was written into the .docx, so the right-hand pane
 * shows the Word layout (headings, paragraphs, tables) rather than a plain text dump.
 */
export function StructurePreview({
  blocks,
  pageNumber,
  lines,
  fallback,
  fontFamily,
}: {
  blocks?: PreviewBlock[];
  pageNumber: number;
  lines: number;
  fallback: string;
  fontFamily?: string;
}) {
  const body = blocks && blocks.length > 0 ? blocks : [{ kind: "paragraph", text: fallback, align: "left", size: 11, indent: 0 } as PreviewBlock];

  return (
    <article
      className="preview-page"
      lang="bn"
      aria-label={`রূপান্তরিত লেখা, পৃষ্ঠা ${pageNumber}`}
      style={fontFamily ? { fontFamily } : undefined}
    >
      <div className="preview-page__head">
        <span>পৃষ্ঠা {pageNumber}</span>
        <span>{lines} লাইন</span>
      </div>
      <div className="docx-body">
        {body.map((block, index) => {
          if (block.kind === "heading") {
            const scale = block.level === 1 ? 1.45 : 1.2;
            return (
              <p
                key={index}
                className={`docx-h docx-h${block.level}`}
                style={{ textAlign: block.align as "left", fontSize: `${Math.min(21, Math.max(15, block.size * scale * 0.92))}px` }}
              >
                {block.text}
              </p>
            );
          }
          if (block.kind === "table") {
            const spanAt = new Map<string, { rowSpan: number; colSpan: number; covered: boolean }>();
            for (const cell of block.spans ?? []) {
              spanAt.set(`${cell.row}:${cell.col}`, { rowSpan: cell.rowSpan, colSpan: cell.colSpan, covered: false });
              for (let dr = 0; dr < cell.rowSpan; dr += 1) {
                for (let dc = 0; dc < cell.colSpan; dc += 1) {
                  if (dr === 0 && dc === 0) continue;
                  spanAt.set(`${cell.row + dr}:${cell.col + dc}`, { rowSpan: 1, colSpan: 1, covered: true });
                }
              }
            }
            return (
              <div key={index} className="docx-table-wrap">
                <table className="docx-table">
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => {
                          const span = spanAt.get(`${rowIndex}:${cellIndex}`);
                          if (span?.covered) return null;
                          const lines = cell.split("\n");
                          const content = lines.map((line, i) => (
                            <span key={i}>
                              {line}
                              {i < lines.length - 1 ? <br /> : null}
                            </span>
                          ));
                          const props = {
                            ...(span && span.rowSpan > 1 ? { rowSpan: span.rowSpan } : {}),
                            ...(span && span.colSpan > 1 ? { colSpan: span.colSpan } : {}),
                          };
                          return block.header && rowIndex === 0 ? (
                            <th key={cellIndex} {...props}>
                              {content}
                            </th>
                          ) : (
                            <td key={cellIndex} {...props}>
                              {content}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return (
            <p
              key={index}
              style={{
                textAlign: block.align as "left",
                marginLeft: block.indent > 6 ? Math.min(28, block.indent * 0.6) : undefined,
                fontSize: `${Math.min(15, Math.max(11, block.size * 0.95))}px`,
              }}
            >
              {block.text}
            </p>
          );
        })}
      </div>
    </article>
  );
}

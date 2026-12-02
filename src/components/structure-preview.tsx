import type { PreviewBlock } from "@/lib/types";

/**
 * Renders the same block structure that was written into the .docx, so the right-hand pane
 * shows the Word layout (headings, paragraphs, tables) rather than a plain text dump.
 */
export function StructurePreview({ blocks, pageNumber, lines, fallback }: { blocks?: PreviewBlock[]; pageNumber: number; lines: number; fallback: string }) {
  const body = blocks && blocks.length > 0 ? blocks : [{ kind: "paragraph", text: fallback, align: "left", size: 11, indent: 0 } as PreviewBlock];

  return (
    <article className="preview-page" lang="bn" aria-label={`রূপান্তরিত লেখা, পৃষ্ঠা ${pageNumber}`}>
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
            return (
              <div key={index} className="docx-table-wrap">
                <table className="docx-table">
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) =>
                          block.header && rowIndex === 0 ? (
                            <th key={cellIndex}>{cell}</th>
                          ) : (
                            <td key={cellIndex}>{cell}</td>
                          ),
                        )}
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

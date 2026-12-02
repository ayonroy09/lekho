"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { FileWarning, RotateCcw } from "lucide-react";
import { BASE_PATH } from "@/lib/conversion/pdfjs";

const cache = new Map<string, Promise<PDFDocumentProxy>>();

async function loadDocument(id: string, url: string): Promise<PDFDocumentProxy> {
  const cached = cache.get(id);
  if (cached) return cached;
  const loading = (async () => {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = `${BASE_PATH}/pdf.worker.min.mjs`;
    return pdfjs.getDocument({ url, withCredentials: false }).promise;
  })();
  cache.set(id, loading);
  loading.catch(() => cache.delete(id));
  return loading;
}

function withTimeout<T>(value: Promise<T>, milliseconds: number): Promise<T> {
  return Promise.race([
    value,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error("timeout")), milliseconds);
    }),
  ]);
}

/** The PDF never leaves the browser, so the preview reads a blob URL the studio created. */
export function PdfPageCanvas({ documentId, fileUrl, pageNumber }: { documentId: string; fileUrl: string; pageNumber: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [result, setResult] = useState<{ key: string; state: "ready" | "error" } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${documentId}:${pageNumber}:${attempt}`;
  const state: "loading" | "ready" | "error" = result?.key === key ? result.state : "loading";

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void } | null = null;

    (async () => {
      try {
        const pdf = await withTimeout(loadDocument(documentId, fileUrl), 20_000);
        if (cancelled) return;
        const page = await withTimeout(pdf.getPage(pageNumber), 10_000);
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const base = page.getViewport({ scale: 1 });
        const cssWidth = Math.max(280, Math.min(620, canvas.parentElement?.clientWidth || 420));
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: (cssWidth / base.width) * ratio });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = "100%";
        canvas.style.height = "auto";

        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas unavailable");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        const task = page.render({ canvas, canvasContext: context, viewport });
        renderTask = task;
        await task.promise;
        if (!cancelled) setResult({ key, state: "ready" });
      } catch (error) {
        if (!cancelled && (error as { name?: string })?.name !== "RenderingCancelledException") {
          console.warn("PDF preview failed", error);
          setResult({ key, state: "error" });
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [documentId, fileUrl, pageNumber, key]);

  return (
    <div className="canvas-frame">
      <canvas
        ref={canvasRef}
        aria-label={`মূল PDF-এর ${pageNumber} নম্বর পৃষ্ঠা`}
        role="img"
        style={{ display: state === "ready" ? "block" : "none" }}
      />
      {state === "loading" && <div className="canvas-skeleton" aria-label="মূল পাতা আঁকা হচ্ছে" role="status" />}
      {state === "error" && (
        <div className="empty-state" role="alert">
          <FileWarning size={24} style={{ color: "var(--accent)" }} />
          <p style={{ marginTop: 8 }}>মূল PDF-এর পাতা আঁকা যায়নি।</p>
          <button type="button" className="btn btn--quiet btn--small" style={{ marginTop: 12 }} onClick={() => setAttempt((n) => n + 1)}>
            <RotateCcw size={15} /> আবার চেষ্টা
          </button>
        </div>
      )}
    </div>
  );
}

import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { documentExists } from "@/lib/documents";

export default async function DocumentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!documentExists(id)) notFound();
  return children;
}

import fs from "node:fs";
import { getResumeFile } from "@/lib/profile";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

/** Downloads the master resume you uploaded, exactly as you uploaded it. */
export function GET() {
  const file = getResumeFile();
  if (!file) return new Response("No resume uploaded yet.", { status: 404 });
  const ext = file.path.slice(file.path.lastIndexOf("."));
  return new Response(fs.readFileSync(file.path), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.name)}"`,
    },
  });
}

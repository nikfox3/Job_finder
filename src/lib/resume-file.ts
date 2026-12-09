/**
 * Reads the text out of an uploaded resume (PDF, Word or plain text) and tidies it
 * into the plain format the rest of the app uses: section headings in capitals on
 * their own line and bullets starting with "- ".
 */

export const RESUME_TYPES = [".pdf", ".docx", ".txt", ".md"] as const;
export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

export function resumeExtension(name: string) {
  const ext = name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  return (RESUME_TYPES as readonly string[]).includes(ext) ? (ext as (typeof RESUME_TYPES)[number]) : null;
}

export async function extractResumeText(data: Uint8Array, name: string): Promise<string> {
  const ext = resumeExtension(name);
  if (ext === ".pdf") {
    const { extractText } = await import("unpdf");
    const { text } = await extractText(new Uint8Array(data), { mergePages: true });
    return tidyResume(text);
  }
  if (ext === ".docx") {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(data) });
    return tidyResume(value);
  }
  if (ext === ".txt" || ext === ".md") return tidyResume(new TextDecoder().decode(data));
  throw new Error("Upload a PDF, Word (.docx) or text file.");
}

const HEADINGS = [
  "summary",
  "professional summary",
  "profile",
  "about",
  "about me",
  "experience",
  "work experience",
  "professional experience",
  "employment",
  "employment history",
  "relevant experience",
  "additional experience",
  "skills",
  "core skills",
  "technical skills",
  "skills & tools",
  "skills and tools",
  "tools",
  "education",
  "education & certifications",
  "education and certifications",
  "certifications",
  "certificates",
  "licenses & certifications",
  "licenses and certifications",
  "projects",
  "selected projects",
  "portfolio",
  "awards",
  "volunteer",
  "volunteer experience",
  "languages",
  "publications",
];

export function tidyResume(raw: string) {
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .split("\n")
    .map((line) => {
      const trimmed = line.replace(/[ \t]+/g, " ").trim();
      // Markdown headings and "Skills:" both become SKILLS.
      const bare = trimmed.replace(/^#+\s*/, "").replace(/:$/, "").trim();
      if (HEADINGS.includes(bare.toLowerCase())) return bare.toUpperCase();
      // Letter-spaced headings come out of PDFs as "S U M M ARY".
      if (/^[A-Za-z&](\s+[A-Za-z&]+){2,}$/.test(bare) && /(^|\s)[A-Za-z](\s|$)/.test(bare)) {
        const squashed = bare.replace(/\s+/g, "").toLowerCase();
        const heading = HEADINGS.find((h) => h.replace(/\s+/g, "") === squashed);
        if (heading) return heading.toUpperCase();
      }
      // Word and PDF bullets come through as •, ●, ▪, ◦, –, * and so on.
      return trimmed.replace(/^[•●▪◦‣∙·■□➢➤►\-–—*]\s*/, "- ");
    });
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

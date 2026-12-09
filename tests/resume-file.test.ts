import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { extractResumeText, resumeExtension, tidyResume } from "@/lib/resume-file";

const fixture = (name: string) => new Uint8Array(fs.readFileSync(path.join(__dirname, "fixtures", name)));

describe("resume upload", () => {
  it("accepts PDF, Word and text files only", () => {
    expect(resumeExtension("Nik Fox Resume.PDF")).toBe(".pdf");
    expect(resumeExtension("resume.docx")).toBe(".docx");
    expect(resumeExtension("resume.doc")).toBeNull();
    expect(resumeExtension("resume.pages")).toBeNull();
  });

  it("reads a PDF and repairs letter-spaced headings", async () => {
    const text = await extractResumeText(fixture("sample-resume.pdf"), "resume.pdf");
    expect(text).toContain("SUMMARY");
    expect(text).toContain("EXPERIENCE");
    expect(text).toContain("Senior Product Designer, Brightline");
    expect(text).not.toMatch(/S U M M/);
  });

  it("reads a Word file with headings and bullets", async () => {
    const text = await extractResumeText(fixture("sample-resume.docx"), "resume.docx");
    expect(text).toContain("EXPERIENCE");
    expect(text).toContain("SKILLS");
    expect(text).toContain("Built a component library used by four teams");
  });

  it("tidies bullets, headings and blank lines", () => {
    const raw = "## Experience\r\n\r\n\r\n• Led research\n  ● Shipped a design system  \nSkills:\nFigma";
    expect(tidyResume(raw)).toBe("EXPERIENCE\n\n- Led research\n- Shipped a design system\nSKILLS\nFigma");
  });
});

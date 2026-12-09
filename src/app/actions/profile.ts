"use server";

import { revalidatePath } from "next/cache";
import { PROFILE_FIELDS, saveProfile, saveResumeFile, type Profile } from "@/lib/profile";
import { extractResumeText, MAX_RESUME_BYTES, resumeExtension } from "@/lib/resume-file";

export async function updateProfile(formData: FormData) {
  const profile: Partial<Profile> = {};
  for (const key of PROFILE_FIELDS) {
    const value = formData.get(key);
    if (typeof value === "string") profile[key] = value.trim() || null;
  }
  for (const key of ["portfolio_url", "linkedin_url"] as const) {
    const url = profile[key];
    if (url && !/^https?:\/\//i.test(url)) profile[key] = `https://${url}`;
  }
  saveProfile(profile);
  revalidatePath("/profile");
  revalidatePath("/");
}

export type ResumeUploadState = { error: string | null; message: string | null };

export async function uploadResume(form: FormData): Promise<ResumeUploadState> {
  const file = form.get("resume");
  if (!(file instanceof File) || !file.size) return { error: "Choose a resume file first.", message: null };
  if (!resumeExtension(file.name)) return { error: "Upload a PDF, Word (.docx) or text file.", message: null };
  if (file.size > MAX_RESUME_BYTES) return { error: "That file is over 5 MB. Try exporting a smaller PDF.", message: null };
  const data = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = await extractResumeText(data, file.name);
  } catch {
    return { error: "Couldn't read that file. Try saving it again as a PDF or Word file.", message: null };
  }
  // Scanned or image-only PDFs have no text, and ATS software can't read them either.
  if (text.length < 200) {
    return {
      error: "Almost no text came out of that file. It may be an image or scan, which applicant tracking systems can't read either. Upload a text-based PDF or Word file.",
      message: null,
    };
  }
  saveResumeFile(file.name, data, text);
  revalidatePath("/profile");
  revalidatePath("/");
  return { error: null, message: `Read ${text.split(/\s+/).length} words from ${file.name}. Check the text below and fix anything that came through oddly.` };
}

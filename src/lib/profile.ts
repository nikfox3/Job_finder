import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR, db } from "./db";

export const PROFILE_FIELDS = [
  "full_name",
  "email",
  "phone",
  "location",
  "headline",
  "portfolio_url",
  "linkedin_url",
  "resume_text",
] as const;

export type Profile = Record<(typeof PROFILE_FIELDS)[number], string | null>;

export function getProfile(): Profile {
  return db.prepare(`SELECT ${PROFILE_FIELDS.join(", ")} FROM profile WHERE id = 1`).get() as Profile;
}

export function saveProfile(profile: Partial<Profile>) {
  const keys = PROFILE_FIELDS.filter((k) => k in profile);
  if (!keys.length) return;
  const set = keys.map((k) => `${k} = @${k}`).join(", ");
  db.prepare(`UPDATE profile SET ${set}, updated_at = datetime('now') WHERE id = 1`).run(profile);
}

export type ResumeFile = { name: string; uploaded_at: string; path: string };

const RESUME_DIR = path.join(DATA_DIR, "resume");

/** The master resume file you uploaded, kept as-is next to the database. */
export function getResumeFile(): ResumeFile | null {
  const row = db.prepare("SELECT resume_file_name AS name, resume_uploaded_at AS uploaded_at FROM profile WHERE id = 1").get() as {
    name: string | null;
    uploaded_at: string | null;
  };
  if (!row.name || !row.uploaded_at) return null;
  const file = path.join(RESUME_DIR, `master${path.extname(row.name).toLowerCase()}`);
  return fs.existsSync(file) ? { name: row.name, uploaded_at: row.uploaded_at, path: file } : null;
}

/** Keeps the uploaded file, replaces the old one, and makes its text your resume. */
export function saveResumeFile(name: string, data: Uint8Array, text: string) {
  fs.mkdirSync(RESUME_DIR, { recursive: true });
  for (const old of fs.readdirSync(RESUME_DIR)) {
    if (old.startsWith("master.")) fs.unlinkSync(path.join(RESUME_DIR, old));
  }
  fs.writeFileSync(path.join(RESUME_DIR, `master${path.extname(name).toLowerCase()}`), data);
  db.prepare(
    "UPDATE profile SET resume_text = ?, resume_file_name = ?, resume_uploaded_at = datetime('now'), updated_at = datetime('now') WHERE id = 1",
  ).run(text, name);
}

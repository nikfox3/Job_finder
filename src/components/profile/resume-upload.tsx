"use client";

import { useRef, useState, useTransition } from "react";
import { FileText, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadResume, type ResumeUploadState } from "@/app/actions/profile";

/**
 * Uploads your master resume. It sits inside the profile form, so it sends the
 * file itself instead of using a nested form.
 */
export function ResumeUpload({ file }: { file: { name: string; uploaded: string } | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ResumeUploadState>({ error: null, message: null });
  const [pending, start] = useTransition();

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    const data = new FormData();
    data.set("resume", picked);
    start(async () => setState(await uploadResume(data)));
    e.target.value = "";
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed p-3">
        <FileText className="size-5 text-muted-foreground" />
        <div className="mr-auto min-w-0 text-sm">
          {file ? (
            <>
              <a href="/profile/resume-file" target="_blank" rel="noreferrer" className="font-medium hover:underline">
                {file.name}
              </a>
              <p className="text-xs text-muted-foreground">Master resume · uploaded {file.uploaded}</p>
            </>
          ) : (
            <>
              <p className="font-medium">Upload your master resume</p>
              <p className="text-xs text-muted-foreground">PDF, Word (.docx) or text. Its text fills the box below.</p>
            </>
          )}
        </div>
        <input ref={input} type="file" accept=".pdf,.docx,.txt,.md" className="hidden" onChange={onPick} />
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => input.current?.click()}>
          <Upload />
          {pending ? "Reading…" : file ? "Replace" : "Upload"}
        </Button>
      </div>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
      {state.message && <p className="text-sm text-muted-foreground">{state.message}</p>}
    </div>
  );
}

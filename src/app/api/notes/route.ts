import { NextResponse } from "next/server";
import { createNote, getAllNotes } from "@/lib/storage";
import { getSessionUser } from "@/lib/auth";
import { StudyNote } from "@/lib/types";
import { cleanNoteFields, safeIsoDate, safeNoteId } from "@/lib/note-validation";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.toLowerCase().trim() || "";
    const type = searchParams.get("type")?.toLowerCase().trim() || "all";

    let notes = await getAllNotes(user.id);

    if (type && type !== "all") {
      notes = notes.filter((n) => n.sourceType === type);
    }

    if (q) {
      notes = notes.filter((n) => {
        const haystack = [
          n.title,
          n.speaker,
          n.churchOrChannel,
          n.summary,
          n.personalNotes,
          ...n.tags,
          ...n.keyThemes,
          ...n.scriptureReferences.map((r) => `${r.reference} ${r.context || ""}`),
          ...n.actionableTakeaways.map((t) => t.text),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      });
    }

    return NextResponse.json({ notes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load notes";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser(request);
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ error: "Invalid note." }, { status: 400 });
    }
    const now = new Date().toISOString();
    const fields = cleanNoteFields(body);

    const newNote: StudyNote = {
      title: "Untitled Study Note",
      sourceType: "manual",
      tags: [],
      summary: "",
      keyThemes: [],
      outline: [],
      scriptureReferences: [],
      actionableTakeaways: [],
      reflectionQuestions: [],
      personalNotes: "",
      ...fields,
      id: safeNoteId(body.id),
      createdAt: safeIsoDate(body.createdAt, now),
      updatedAt: now,
      pinned: Boolean(fields.pinned),
    };

    const created = await createNote(newNote, user.id);
    return NextResponse.json({ note: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create note";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

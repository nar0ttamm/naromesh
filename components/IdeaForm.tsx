"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import type { VideoIdea, SceneItem } from "@/types/db";
import { localDateTimeValue, parseReelBrief, type ReelBrief } from "@/lib/reelBrief";

const DEFAULT_SCENE: Omit<SceneItem, "scene_number"> = {
  visual_prompt: "",
  motion_prompt: "",
  duration_seconds: 3
};

interface Props {
  initialData?: VideoIdea;
}

function scenesFromBrief(brief: ReelBrief): Omit<SceneItem, "scene_number">[] {
  return brief.scenes.map(({ visual_prompt, motion_prompt, duration_seconds }) => ({
    visual_prompt,
    motion_prompt,
    duration_seconds
  }));
}

export default function IdeaForm({ initialData }: Props) {
  const isEditing = !!initialData;
  const router = useRouter();

  const [paste, setPaste] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [caption, setCaption] = useState(initialData?.caption ?? "");
  const [hashtags, setHashtags] = useState(initialData?.hashtags?.join(" ") ?? "");
  const [fullScript, setFullScript] = useState(initialData?.full_script ?? "");
  const [scenes, setScenes] = useState<Omit<SceneItem, "scene_number">[]>(() => {
    if (initialData?.scene_breakdown?.length) {
      return initialData.scene_breakdown.map(({ visual_prompt, motion_prompt, duration_seconds }) => ({
        visual_prompt,
        motion_prompt,
        duration_seconds
      }));
    }
    return Array.from({ length: 5 }, () => ({ ...DEFAULT_SCENE }));
  });
  const [scheduledAt, setScheduledAt] = useState(
    initialData?.scheduled_at
      ? initialData.scheduled_at.slice(0, 16)
      : localDateTimeValue()
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function applyBrief(brief: ReelBrief, briefNotes: string[]) {
    setTitle(brief.title);
    setCaption(brief.caption);
    setHashtags(brief.hashtags.join(" "));
    setFullScript(brief.full_script);
    setScenes(scenesFromBrief(brief));
    setNotes(briefNotes);
    setError("");
  }

  function readPaste(): ReelBrief | null {
    const parsed = parseReelBrief(paste);
    if (!parsed.ok) {
      setNotes([]);
      setError(parsed.error);
      return null;
    }
    applyBrief(parsed.brief, parsed.notes);
    return parsed.brief;
  }

  function updateScene(
    index: number,
    field: keyof Omit<SceneItem, "scene_number">,
    value: string | number
  ) {
    setScenes((prev) =>
      prev.map((s, i) => (i === index ? { ...s, [field]: value } : s))
    );
  }

  function addScene() {
    if (scenes.length < 8) {
      setScenes((prev) => [...prev, { ...DEFAULT_SCENE }]);
    }
  }

  function removeScene(index: number) {
    if (scenes.length > 5) {
      setScenes((prev) => prev.filter((_, i) => i !== index));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    let nextTitle = title;
    let nextCaption = caption;
    let nextHashtags = hashtags;
    let nextScript = fullScript;
    let nextScenes = scenes;

    if (paste.trim() && !title.trim()) {
      const parsed = parseReelBrief(paste);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      nextTitle = parsed.brief.title;
      nextCaption = parsed.brief.caption;
      nextHashtags = parsed.brief.hashtags.join(" ");
      nextScript = parsed.brief.full_script;
      nextScenes = scenesFromBrief(parsed.brief);
      applyBrief(parsed.brief, parsed.notes);
    }

    if (!nextCaption.trim()) {
      setError("Add the caption from the ChatGPT brief.");
      return;
    }

    setLoading(true);

    const sceneBreakdown: SceneItem[] = nextScenes.map((s, i) => ({
      scene_number: i + 1,
      ...s
    }));
    const hashtagList = nextHashtags
      .split(/[\s,]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`));

    const payload = {
      title: nextTitle,
      caption: nextCaption.trim(),
      hashtags: hashtagList,
      full_script: nextScript,
      scene_breakdown: sceneBreakdown,
      scheduled_at: new Date(scheduledAt).toISOString()
    };

    try {
      const url = isEditing ? `/api/ideas/${initialData!.id}` : "/api/ideas";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) {
        const detail = data.details?.fieldErrors
          ? Object.entries(data.details.fieldErrors)
              .map(([k, v]) => `${k}: ${(v as string[]).join(", ")}`)
              .join("; ")
          : data.error;
        setError(detail ?? "Something went wrong.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8 max-w-3xl">
      <div className="card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Paste the brief</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Paste the whole ChatGPT message, then fill the form. Save stores it as a pending reel.
          </p>
        </div>
        <textarea
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          rows={8}
          className="input resize-y font-mono text-xs"
          aria-label="ChatGPT brief"
        />
        <button type="button" onClick={readPaste} className="btn-secondary text-xs">
          Fill the form
        </button>
        {notes.length > 0 && (
          <ul className="text-xs text-amber-700 space-y-1">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="card p-6 space-y-5">
        <h2 className="text-base font-semibold text-gray-900">Reel</h2>

        <div>
          <label className="label">Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="input"
            required
          />
        </div>

        <div>
          <label className="label">Caption *</label>
          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={3}
            className="input resize-y"
            required
          />
          <p className="text-xs text-gray-400 mt-1">This is the Instagram caption. It is not rewritten later.</p>
        </div>

        <div>
          <label className="label">Hashtags</label>
          <input
            type="text"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            className="input"
          />
        </div>

        <div>
          <label className="label">Full script *</label>
          <textarea
            value={fullScript}
            onChange={(e) => setFullScript(e.target.value)}
            rows={5}
            className="input resize-y"
            required
          />
        </div>

        <div>
          <label className="label">Eligible from *</label>
          <input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
            className="input"
            required
          />
          <p className="text-xs text-gray-400 mt-1">
            The Monday and Thursday run picks the earliest pending reel whose time has arrived.
          </p>
        </div>
      </div>

      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Scenes</h2>
            <p className="text-xs text-gray-400 mt-0.5">5–8 scenes, each 2–4 seconds</p>
          </div>
          {scenes.length < 8 && (
            <button type="button" onClick={addScene} className="btn-secondary text-xs">
              <Plus className="w-3.5 h-3.5" />
              Add Scene
            </button>
          )}
        </div>

        <div className="space-y-4">
          {scenes.map((scene, index) => (
            <div
              key={index}
              className="border border-gray-200 rounded-xl p-4 space-y-3 bg-gray-50/50"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  Scene {index + 1}
                </span>
                {scenes.length > 5 && (
                  <button
                    type="button"
                    onClick={() => removeScene(index)}
                    className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div>
                <label className="label text-xs">Visual *</label>
                <textarea
                  value={scene.visual_prompt}
                  onChange={(e) => updateScene(index, "visual_prompt", e.target.value)}
                  rows={2}
                  className="input text-xs resize-none"
                  required
                />
              </div>

              <div>
                <label className="label text-xs">Motion *</label>
                <input
                  type="text"
                  value={scene.motion_prompt}
                  onChange={(e) => updateScene(index, "motion_prompt", e.target.value)}
                  className="input text-xs"
                  required
                />
              </div>

              <div>
                <label className="label text-xs">Duration</label>
                <select
                  value={scene.duration_seconds}
                  onChange={(e) => updateScene(index, "duration_seconds", Number(e.target.value))}
                  className="input text-xs"
                >
                  <option value={2}>2s</option>
                  <option value={3}>3s</option>
                  <option value={4}>4s</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row gap-3">
        <button type="submit" disabled={loading} className="btn-primary">
          {loading ? "Saving…" : isEditing ? "Save changes" : "Save reel"}
        </button>
        <button type="button" onClick={() => router.back()} className="btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}

import type { SceneItem } from "@/types/db";

export interface ReelBrief {
  title: string;
  caption: string;
  hashtags: string[];
  full_script: string;
  scenes: SceneItem[];
}

export interface ReelBriefResult {
  ok: true;
  brief: ReelBrief;
  notes: string[];
}

export interface ReelBriefError {
  ok: false;
  error: string;
}

const HEADER =
  /^(TITLE|CAPTION|HASHTAGS|SCRIPT|SCENE|DURATION|VISUAL|MOTION)\b[:\s]*(.*)$/i;

function clampDuration(raw: string, notes: string[], sceneNumber: number): number {
  const match = raw.match(/(\d+)/);
  const value = match ? Number(match[1]) : 3;
  if (value >= 2 && value <= 4) return value;
  const clamped = value < 2 ? 2 : 4;
  notes.push(`Scene ${sceneNumber} duration ${value}s was set to ${clamped}s.`);
  return clamped;
}

/**
 * Parse the single message ChatGPT gives the team.
 *
 * TITLE: ...
 * CAPTION: ...
 * HASHTAGS: #one #two
 * SCRIPT:
 * ...
 * SCENE 1
 * DURATION: 3
 * VISUAL: ...
 * MOTION: ...
 */
export function parseReelBrief(raw: string): ReelBriefResult | ReelBriefError {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return { ok: false, error: "Paste the ChatGPT brief first." };

  let title = "";
  let caption = "";
  let hashtagLine = "";
  const scriptLines: string[] = [];
  const scenes: Array<{
    duration: string;
    visual: string[];
    motion: string[];
  }> = [];

  type Bucket = "none" | "title" | "caption" | "hashtags" | "script" | "duration" | "visual" | "motion";
  let bucket: Bucket = "none";

  function currentScene() {
    return scenes[scenes.length - 1];
  }

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    const header = trimmed.match(HEADER);
    const sceneMatch = trimmed.match(/^SCENE\s+(\d+)\b[:\s-]*(.*)$/i);

    if (sceneMatch) {
      scenes.push({ duration: sceneMatch[2] ?? "", visual: [], motion: [] });
      bucket = "none";
      continue;
    }

    if (header && !/^SCENE$/i.test(header[1])) {
      const key = header[1].toUpperCase();
      const rest = header[2]?.trim() ?? "";
      if (key === "TITLE") {
        bucket = "title";
        title = rest;
      } else if (key === "CAPTION") {
        bucket = "caption";
        caption = rest;
      } else if (key === "HASHTAGS") {
        bucket = "hashtags";
        hashtagLine = rest;
      } else if (key === "SCRIPT") {
        bucket = "script";
        if (rest) scriptLines.push(rest);
      } else if (key === "DURATION") {
        bucket = "duration";
        const scene = currentScene();
        if (!scene) return { ok: false, error: "DURATION appeared before the first SCENE." };
        scene.duration = rest;
      } else if (key === "VISUAL") {
        bucket = "visual";
        const scene = currentScene();
        if (!scene) return { ok: false, error: "VISUAL appeared before the first SCENE." };
        if (rest) scene.visual.push(rest);
      } else if (key === "MOTION") {
        bucket = "motion";
        const scene = currentScene();
        if (!scene) return { ok: false, error: "MOTION appeared before the first SCENE." };
        if (rest) scene.motion.push(rest);
      }
      continue;
    }

    if (!trimmed && bucket !== "script" && bucket !== "visual" && bucket !== "caption") continue;

    if (bucket === "title") title = `${title} ${trimmed}`.trim();
    else if (bucket === "caption") caption = caption ? `${caption}\n${line.trimEnd()}` : trimmed;
    else if (bucket === "hashtags") hashtagLine = `${hashtagLine} ${trimmed}`.trim();
    else if (bucket === "script") scriptLines.push(line.trimEnd());
    else if (bucket === "duration" && currentScene()) currentScene().duration = `${currentScene().duration} ${trimmed}`.trim();
    else if (bucket === "visual" && currentScene() && trimmed) currentScene().visual.push(trimmed);
    else if (bucket === "motion" && currentScene() && trimmed) currentScene().motion.push(trimmed);
  }

  const notes: string[] = [];
  if (!title) return { ok: false, error: "The brief needs a TITLE line." };
  if (!caption.trim()) return { ok: false, error: "The brief needs a CAPTION line." };
  const fullScript = scriptLines.join("\n").trim();
  if (!fullScript) return { ok: false, error: "The brief needs a SCRIPT section." };
  if (scenes.length < 5 || scenes.length > 8) {
    return {
      ok: false,
      error: `The brief has ${scenes.length} scene${scenes.length === 1 ? "" : "s"}. It needs 5 to 8.`
    };
  }

  const parsedScenes: SceneItem[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const visual = scene.visual.join(" ").trim();
    const motion = scene.motion.join(" ").trim();
    if (!visual || !motion) {
      return {
        ok: false,
        error: `Scene ${i + 1} needs both a VISUAL line and a MOTION line.`
      };
    }
    parsedScenes.push({
      scene_number: i + 1,
      visual_prompt: visual,
      motion_prompt: motion,
      duration_seconds: clampDuration(scene.duration, notes, i + 1)
    });
  }

  const tagged = hashtagLine.match(/#[a-z0-9_]+/gi) ?? [];
  const loose =
    tagged.length > 0
      ? tagged
      : hashtagLine
          .split(/[\s,]+/)
          .map((tag) => tag.replace(/^#/, ""))
          .filter((tag) => tag.length > 1)
          .map((tag) => `#${tag}`);
  const hashtags = [...new Set(loose.map((tag) => tag.toLowerCase()))];

  return {
    ok: true,
    notes,
    brief: {
      title: title.slice(0, 200),
      caption: caption.trim(),
      hashtags,
      full_script: fullScript,
      scenes: parsedScenes
    }
  };
}

export function localDateTimeValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

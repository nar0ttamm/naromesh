import type { ModelProfile, SceneItem } from "@/types/db";

// Build the final prompt sent to fal/Pika for a single scene.
// Structure: base_prompt + visual_prompt + style_notes
export function buildScenePrompt(
  model: ModelProfile,
  scene: SceneItem
): string {
  const parts: string[] = [];

  if (model.base_prompt?.trim()) {
    parts.push(model.base_prompt.trim());
  }

  if (scene.visual_prompt?.trim()) {
    parts.push(scene.visual_prompt.trim());
  }

  if (model.style_notes?.trim()) {
    parts.push(model.style_notes.trim());
  }

  return parts.join(", ");
}

// Negative prompt — fall back to empty string if not set
export function buildNegativePrompt(model: ModelProfile): string {
  return model.negative_prompt?.trim() ?? "";
}

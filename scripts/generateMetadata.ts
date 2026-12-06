import "dotenv/config";
import { writeLog } from "./updateIdeaStatus";
import type { VideoIdea } from "../types/db";

export interface GeneratedMetadata {
  caption: string;
  hashtags: string[];
}

/**
 * Use the caption and hashtags saved with the reel.
 * The team writes those in ChatGPT and pastes them into the dashboard.
 */
export async function generateMetadata(idea: VideoIdea): Promise<GeneratedMetadata> {
  const caption = idea.caption?.trim();
  const hashtags = (idea.hashtags ?? []).map((tag) => tag.trim()).filter(Boolean);

  if (!caption) {
    await writeLog(
      idea.id,
      "generate_metadata",
      "This reel has no caption. Add one on the reel page before the next run.",
      "warn"
    );
    return { caption: idea.title, hashtags };
  }

  await writeLog(
    idea.id,
    "generate_metadata",
    "Using the caption saved with the reel.",
    "success"
  );

  return { caption, hashtags };
}

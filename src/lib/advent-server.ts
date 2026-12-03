import { promises as fs } from "node:fs";
import path from "node:path";
import type { AdventQuizData } from "./advent";

export async function loadAdventData(): Promise<AdventQuizData> {
  const filePath = path.join(process.cwd(), "data", "advent.json");
  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw) as AdventQuizData;
}

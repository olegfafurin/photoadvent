import { promises as fs } from "node:fs";
import path from "node:path";
import { get } from "@vercel/blob";
import type { AdventQuizData } from "./advent";

export async function loadAdventData(): Promise<AdventQuizData> {
  // Local development can continue using the repository JSON.
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    const filePath = path.join(
      process.cwd(),
      "data",
      "advent.json"
    );

    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as AdventQuizData;
  }

  try {
    const blob = await get("advent.json", {
      access: "private",
    });

    if (blob?.statusCode === 200) {
      const raw = await new Response(blob.stream).text();
      return JSON.parse(raw) as AdventQuizData;
    }
  } catch (error) {
    console.error("Blob read failed:", error);
  }

  // Fallback to repository data.
  const filePath = path.join(
    process.cwd(),
    "data",
    "advent.json"
  );

  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw) as AdventQuizData;
}

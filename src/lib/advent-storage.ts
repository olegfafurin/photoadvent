import { get, put, head } from "@vercel/blob";
import {
  AdventQuizSchema,
  type ValidatedAdventData,
} from "./advent-validation";

const BLOB_PATH = "advent.json";

export class MutationError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
  }
}

function validateData(data: unknown): ValidatedAdventData {
  const result = AdventQuizSchema.safeParse(data);

  if (!result.success) {
    throw new MutationError(
      "Invalid Advent data: " +
      result.error.issues.map(i => i.message).join("; "),
      422
    );
  }

  return result.data;
}

export async function readAdvent(): Promise<{
  data: ValidatedAdventData;
  etag: string;
}> {
  const result = await get(BLOB_PATH, {
    access: "private",
    useCache: false,
  });

  if (!result || result.statusCode !== 200) {
    throw new MutationError("Advent data not found", 404);
  }

  const metadata = await head(BLOB_PATH);

  console.info("[Advent read]", {
    pathname: result.blob.pathname,
    etag: result.blob.etag,
    headEtag: metadata.etag,
    storeId: process.env.BLOB_STORE_ID,
    environment: process.env.VERCEL_ENV,
  });

  const raw = await new Response(result.stream).text();

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new MutationError("Stored JSON is malformed", 500);
  }

  return {
    data: validateData(parsed),
    etag: metadata.etag,
  };
}

export async function writeAdvent(
  data: unknown,
  etag: string
): Promise<void> {
  const validated = validateData(data);

    console.info("[Advent write]", {
      pathname: "advent.json",
      etag,
      storeId: process.env.BLOB_STORE_ID,
      environment: process.env.VERCEL_ENV,
    });

  try {
    await put(
      BLOB_PATH,
      JSON.stringify(validated, null, 2),
      {
        access: "private",
        contentType: "application/json",
        allowOverwrite: true,
        ifMatch: etag,
      }
    );
  } catch (error) {
    // Another request updated the Blob after we read it.
    if (
      error instanceof Error &&
      error.name === "BlobPreconditionFailedError"
    ) {
      throw new MutationError(
        "Concurrent update detected. Retry the request.",
        409
      );
    }

    throw error;
  }
}

export async function mutateAdvent(
  mutation: (
    data: ValidatedAdventData
  ) => void
): Promise<ValidatedAdventData> {
  const { data, etag } = await readAdvent();

  // Work on a copy so a failed mutation doesn't affect
  // the original in-memory document.
  const updated = structuredClone(data);

  mutation(updated);

  // Validate the complete result before writing.
  const validated = validateData(updated);

  await writeAdvent(validated, etag);

  return validated;
}

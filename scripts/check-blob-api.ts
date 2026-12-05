import { get, put } from "@vercel/blob";

process.loadEnvFile(".env.local");

async function main() {
  const pathname = 'articles/blob.txt';
  const token = process.env.ADVENT_DATA_BLOB_READ_WRITE_TOKEN;

  const blob = await put(pathname, 'Hello World!', {
    access: 'private',
    storeId: process.env.ADVENT_DATA_BLOB_STORE_ID,
    token,
  });

  // Read by private pathname.
  const current = await get(pathname, {
    access: "private",
    storeId: process.env.ADVENT_DATA_BLOB_STORE_ID,
    token,
  });

  console.log("GET result:", current ? {
    statusCode: current.statusCode,
    pathname: current.blob.pathname,
    etag: current.blob.etag,
  } : null);

  if (!current || current.statusCode !== 200) {
    throw new Error("Could not read the private Advent blob");
  }

  const text = await new Response(current.stream).text();
  console.log("Document starts with:", text.slice(0, 100));

}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

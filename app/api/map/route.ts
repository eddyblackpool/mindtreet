import { readFile, writeFile, rename, mkdir } from "node:fs/promises";
import path from "node:path";
import { validMap } from "@/lib/model";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const directory = path.join(process.cwd(), "data");
const file = path.join(directory, "mind-tree.json");
let queue: Promise<void> = Promise.resolve();
export async function GET() {
  try {
    return Response.json(JSON.parse(await readFile(file, "utf8")), {
      headers: {
        "Cache-Control": "no-store",
        "X-Mind-Tree-Storage": process.env.VERCEL ? "browser" : "file",
      },
    });
  } catch {
    return Response.json(
      { error: "Could not read the local map file." },
      { status: 500 },
    );
  }
}
export async function PUT(request: Request) {
  if (process.env.VERCEL)
    return Response.json(
      {
        error:
          "Hosted maps are saved in your browser. Export JSON to transfer your edits.",
      },
      { status: 405, headers: { Allow: "GET" } },
    );
  try {
    const raw = await request.text();
    if (raw.length > 1_000_000)
      return Response.json({ error: "Map is too large." }, { status: 413 });
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return Response.json({ error: "Invalid JSON." }, { status: 400 });
    }
    if (!validMap(data))
      return Response.json({ error: "Invalid map format." }, { status: 400 });
    const operation = queue
      .catch(() => {})
      .then(async () => {
        await mkdir(directory, { recursive: true });
        const temp = `${file}.${crypto.randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify(data, null, 2) + "\n");
        await rename(temp, file);
      });
    queue = operation;
    await operation;
    return Response.json({ saved: true });
  } catch {
    return Response.json(
      { error: "Could not save the local map file." },
      { status: 500 },
    );
  }
}

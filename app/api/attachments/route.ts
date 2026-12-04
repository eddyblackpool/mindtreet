import { readMapStorage } from "@/lib/map-storage";
import { sharedMapHasAttachment } from "@/lib/shared-map";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { get, put, BlobNotFoundError } from "@vercel/blob";
import { requestRole, requestSharedProject, sameOrigin } from "@/lib/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const maxSize = 3_000_000;
const directory = path.join(process.cwd(), "data", "attachments");
const blobPath = (id: string) => `mind-tree/attachments/${id}`;
const imageTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

export async function POST(request: Request) {
  if ((await requestRole(request)) !== "editor")
    return Response.json({ error: "Editor access required." }, { status: 403 });
  if (!sameOrigin(request))
    return Response.json({ error: "Invalid request origin." }, { status: 403 });
  if (Number(request.headers.get("content-length")) > maxSize + 20_000)
    return Response.json(
      { error: "Choose files under 3 MB." },
      { status: 413 },
    );
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (file instanceof File && file.size > maxSize)
      return Response.json(
        { error: "Choose files under 3 MB." },
        { status: 413 },
      );
    if (!(file instanceof File) || !file.size)
      return Response.json(
        { error: "Choose a file under 3 MB." },
        { status: 400 },
      );
    const id = crypto.randomUUID();
    const attachment = {
      id,
      name: file.name.slice(0, 2000),
      type: file.type.slice(0, 200),
      size: file.size,
    };
    // Store metadata and bytes together so private storage needs one atomic write.
    const raw = JSON.stringify({
      ...attachment,
      data: Buffer.from(await file.arrayBuffer()).toString("base64"),
    });
    if (process.env.VERCEL) {
      if (!process.env.BLOB_READ_WRITE_TOKEN)
        throw Error("Storage unavailable");
      await put(blobPath(id), raw, {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
      });
    } else {
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, id), raw, { flag: "wx" });
    }
    return Response.json(attachment);
  } catch {
    return Response.json(
      { error: "Could not upload this file. Try again." },
      { status: 503 },
    );
  }
}

export async function GET(request: Request) {
  const editor = (await requestRole(request)) === "editor";
  const project = requestSharedProject(request);
  if (!editor && !project)
    return Response.json(
      { error: "Project access required." },
      { status: 403 },
    );
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id))
    return new Response("Not found", { status: 404 });
  if (!editor) {
    try {
      if (!sharedMapHasAttachment((await readMapStorage(project!)).map, id))
        return new Response("Project access required", { status: 403 });
    } catch {
      return new Response("Project unavailable", { status: 503 });
    }
  }
  try {
    let raw: string;
    if (process.env.VERCEL) {
      const result = await get(blobPath(id), {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200)
        return new Response("Not found", { status: 404 });
      raw = await new Response(result.stream).text();
    } else {
      raw = await readFile(path.join(directory, id), "utf8");
    }
    const file = JSON.parse(raw);
    const inline =
      imageTypes.has(file.type) &&
      !new URL(request.url).searchParams.has("download");
    return new Response(Buffer.from(file.data, "base64"), {
      headers: {
        "Content-Type": inline ? file.type : "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/'/g, "%27")}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    const missing =
      error instanceof BlobNotFoundError ||
      (error as NodeJS.ErrnoException).code === "ENOENT";
    return new Response(missing ? "Not found" : "Could not load file", {
      status: missing ? 404 : 503,
    });
  }
}

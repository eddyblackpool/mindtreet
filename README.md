# Mind Tree

A local mind map for goals, tasks, and the smaller steps along the way. Built with Next.js, TypeScript, Tailwind CSS, React Flow, Zustand, and Lucide icons.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000.

Sign in with username **`admin`** and password **`1234`**. Login is required locally and when deployed, including for map API access. Sessions last seven days.

Optional server environment variables `ADMIN_USERNAME` and `ADMIN_PASSWORD` override these credentials. `SESSION_SECRET` sets a separate signing secret when `EDITOR_ACCESS_KEY` is absent; otherwise sessions are signed using the admin password. Existing editor and viewer access links continue to work.

```sh
npm test
npm run typecheck
npm run build
npm start
```

## Your data

The database is **`data/mind-tree.json`**. The Next.js API reads and writes this file on your computer. Changes save automatically, with serialized, atomic writes. The server requires a writable local filesystem. No cloud database, account, or API keys are needed.

The bundled map contains the Avora 8 roadmap; the original six demo branches are retained in Archive. Progress is calculated from the actual tasks; projects with smaller steps count those steps toward the total.

Export and import JSON backups using the bottom toolbar’s **More** menu. Import replaces the current map; undo can restore it during the current session. Keep a backup before replacing the map file manually. This is a single-user local app; simultaneous browser tabs use the last saved map.

## Using the map

- Check tasks to update branch and overall progress.
- Click a task name to edit, delete, or add smaller steps.
- Use a branch’s **+** button or the toolbar’s **+** button to add a task.
- Use the toolbar’s branch icon to add a branch; double-click a category to rename, recolor, change its icon, or archive it.
- Drag individual task cards to arrange them independently. Drag a category to move it together with its children, or drag the center node to move the attached tree. Gaps between cards pan the canvas. Collapse branches with the chevron. Task positions save to JSON and support undo/redo.
- Click and drag empty canvas to pan. Hold Space and drag to pan over nodes, or select the hand tool. Hold Shift and drag for box selection. Two-finger trackpad scroll pans in any direction; pinch to zoom, or fit the map with the upper-right control.
- Add editable sticky notes with the note tool.
- Explore incomplete tasks in Inbox; restore archived branches in Archive.
- Change the map title in Settings.
- Use Command/Ctrl K to search, Command/Ctrl Z to undo, and Command/Ctrl Shift Z to redo. V selects, H pans, and ? opens help.

Undo history lasts for the current session; the map itself is saved on disk. The Spaces screen opens the current map. Multiple independent maps and account sync are not implemented.

## Detach and restore branches

The right-side Sections panel is currently removed so the map uses the full workspace. Double-click a branch and choose **Detach branch and its tasks** to park it; use Undo to restore a newly detached branch.

Detached branches retain their tasks, smaller steps, completion state, color, and saved positions in the JSON file and exports. They are excluded from active map progress and Inbox while parked.

## Shared Vercel deployment

The deployed app stores one shared JSON document in a **private Vercel Blob store**. It is still JSON storage, without a SQL database. Local development continues using `data/mind-tree.json`.

Configure these server-only environment variables before deployment:

- `BLOB_READ_WRITE_TOKEN`: a private Blob store connected to the Vercel project.
- `EDITOR_ACCESS_KEY`: a random access key of at least 32 characters.
- `VIEWER_ACCESS_KEY`: a different random access key of at least 32 characters.

Deploy with `npx vercel --prod` under the chosen team. The bundled map provides the initial plan until the first shared save. Private Blob reads bypass cached copies so saved changes appear in the progress view. Conditional writes reject stale revisions rather than overwriting newer work.

Open `/edit?key=<EDITOR_ACCESS_KEY>` for your editor session. The header’s **Share progress** button copies `/share?key=<VIEWER_ACCESS_KEY>` for the CEO. Share the viewer link only. Signed, HttpOnly sessions expire after seven days; opening the appropriate link creates another session. Rotating an access key revokes links and sessions for that role.

The CEO’s `/progress` view refreshes every 30 seconds and on focus. It shows completed/remaining active tasks, section progress, parked/future scope and the last saved update. It does not expose internal notes, canvas positions or archived demo data, and cannot edit the project. Updates reflect the checklist you save; they do not automatically infer completion from source code.

Hosted APIs fail closed when access or shared storage is missing. No cloud database, account system, production migration or provider AI keys are needed. Blob hosting/storage usage is managed by the selected Vercel team.

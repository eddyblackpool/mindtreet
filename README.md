# Mind Tree

A local mind map for goals, tasks, and the smaller steps along the way. Built with Next.js, TypeScript, Tailwind CSS, React Flow, Zustand, and Lucide icons.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000.

```sh
npm test
npm run typecheck
npm run build
npm start
```

## Your data

The database is **`data/mind-tree.json`**. The Next.js API reads and writes this file on your computer. Changes save automatically, with serialized, atomic writes. The server requires a writable local filesystem. No cloud database, account, or API keys are needed.

The file starts with the six branches from the reference: Work, Learning, Health, Personal, Finance, and Projects. Progress is calculated from the actual tasks; projects with smaller steps count those steps toward the total.

Export and import JSON backups using the bottom toolbar’s **More** menu. Import replaces the current map; undo can restore it during the current session. Keep a backup before replacing the map file manually. This is a single-user local app; simultaneous browser tabs use the last saved map.

## Using the map

- Check tasks to update branch and overall progress.
- Click a task name to edit, delete, or add smaller steps.
- Use **Add task** on a branch or the toolbar’s **+** button.
- Use the toolbar’s branch icon to add a branch; double-click a category to rename, recolor, change its icon, or archive it.
- Drag individual task cards to arrange them independently. Drag a category to move it together with its children, or drag the center node to move the attached tree. Gaps between cards pan the canvas. Collapse branches with the chevron. Task positions save to JSON and support undo/redo.
- Click and drag empty canvas to pan. Hold Space and drag to pan over nodes, or select the hand tool. Hold Shift and drag for box selection. Scroll to zoom, or fit the map with the upper-right control.
- Add editable sticky notes with the note tool.
- Explore incomplete tasks in Inbox; restore archived branches in Archive.
- Change the map title in Settings.
- Use Command/Ctrl K to search, Command/Ctrl Z to undo, and Command/Ctrl Shift Z to redo. V selects, H pans, and ? opens help.

Undo history lasts for the current session; the map itself is saved on disk. The Spaces screen opens the current map. Multiple independent maps and account sync are not implemented.

## Detach and restore branches

The **Sections** panel lists active branches and a separate **Detached** shelf. Drag an entire branch into the panel or click its unplug button to detach it. You can also double-click a branch and choose **Detach branch and its tasks**.

Use **Restore to map**, or drag a detached card onto the canvas, to return the whole branch to its saved position. Its tasks, smaller steps, completion state, color, and collapsed state stay intact. Undo/redo covers both operations.

Detached branches are saved with `detached: true` in the same JSON file and included in exports. They are excluded from active map progress and Inbox while parked. Archiving remains a separate action. Older map files without a `detached` property work as before. Toggle the panel with the upper-right panel button; it starts closed on small screens.

## Vercel deployment

Deploy with `npx vercel --prod`. No database, API keys or other environment setup are required.

Vercel serves the bundled map as a starting point. The hosted app saves edits as JSON in **the current browser’s localStorage**. These edits survive refreshes and deployments on the same domain, but do not sync across browsers/devices; clearing site storage deletes that browser’s copy. Use JSON export/import for backups and transfers. The production API rejects filesystem writes rather than attempting to save into Vercel’s read-only runtime.

Local development continues reading and writing `data/mind-tree.json`. The live and local copies are independent. New visitors start with the map bundled at deployment; existing visitors keep their saved browser copy.

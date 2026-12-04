# Mind Tree

A local mind map for goals, tasks, and the smaller steps along the way. Built with Next.js, TypeScript, Tailwind CSS, React Flow, Zustand, and Lucide icons.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000.

Sign in with your **Neon Auth email and password**. Public account registration is disabled in both the app and Neon Auth. **Forgot password?** requests an email code for resetting your password. Sign out is available in the header’s More options menu and shared views.

User accounts, password hashes, and sessions live in Neon’s managed `neon_auth` schema. Environment variables no longer contain application login usernames or passwords. The server still needs `DATABASE_URL`, `NEON_AUTH_BASE_URL`, and `NEON_AUTH_COOKIE_SECRET` (a random secret of at least 32 characters used by the SDK). `SESSION_SECRET` signs project share links; it is not a user password.

Only verified accounts listed in `mind_tree_members` can access the workspace. New users must be provisioned by the workspace owner. Set up an owner membership after enabling Auth on the same Neon branch as the project database:

```sh
npm run auth:setup -- owner@example.com
```

Configure Neon Auth email/password with **email verification required**, **OTP verification**, verification email on sign-up/sign-in, **new sign-ups disabled**, and session revocation on password reset. Allow localhost for development and add the production origin to trusted domains. Account creation and password reset require the account owner to receive their email code.

```sh
npm test
npm run typecheck
npm run build
npm start
```

## Your data

When `DATABASE_URL` is configured, projects save automatically to **Neon PostgreSQL** in the `mind_tree_projects` table. Each project stores its full map as JSONB, including tasks, notes, positions, archive state, and collapse choices. Revision checks reject stale saves across browser tabs. Database failures are reported rather than falling back to a different copy. Without `DATABASE_URL`, local development uses `data/mind-tree.json` and `data/projects/<id>.json`.

The bundled map contains the Avora 8 roadmap; the original six demo branches are retained in Archive. Progress is calculated from the actual tasks; projects with smaller steps count those steps toward the total.

Export and import JSON backups using the bottom toolbar’s **More** menu. Import replaces the current map; undo can restore it during the current session. Keep a backup before replacing the map file manually. Stale browser tabs must reload before saving over a newer version.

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

Undo history lasts for the current session. Projects save independently. Configuring the same database for local and deployed environments shares their saved projects.

## Detach and restore branches

The right-side Sections panel is currently removed so the map uses the full workspace. Double-click a branch and choose **Detach branch and its tasks** to park it; use Undo to restore a newly detached branch.

Detached branches retain their tasks, smaller steps, completion state, color, and saved positions in the JSON file and exports. They are excluded from active map progress and Inbox while parked.

## Shared Vercel deployment

The deployed app uses **Neon PostgreSQL** when `DATABASE_URL` is set. Existing deployments without it keep using private Vercel Blob storage. File attachments continue using Blob on Vercel and local disk during development.

Configure these server-only environment variables before deployment:

- `DATABASE_URL`: the Neon Postgres connection string (server only; never prefix with `NEXT_PUBLIC_`).
- `BLOB_READ_WRITE_TOKEN`: a private Blob store for file attachments and legacy map migration.
- `NEON_AUTH_BASE_URL`: the managed Auth URL for the database branch.
- `NEON_AUTH_COOKIE_SECRET`: a random secret of at least 32 characters for SDK cookies.
- `SESSION_SECRET`: a random secret of at least 32 characters for project share links.

Deploy with `npx vercel --prod` under the chosen team. The bundled map provides the initial plan until the first shared save. Private Blob reads bypass cached copies so saved changes appear in the progress view. Conditional writes reject stale revisions rather than overwriting newer work.

Open `/` to sign in through Neon Auth. Legacy `/edit?key=...` links now lead to sign-in, and the old username/password session API no longer grants access. The header’s **Share** button creates a project-specific read-only link. Shared viewers cannot edit or browse other projects. These links remain separate from owner login and are cleared when signing out.

The CEO’s `/progress` view refreshes every 30 seconds and on focus. It shows completed/remaining active tasks, section progress, parked/future scope and the last saved update. It does not expose internal notes, canvas positions or archived demo data, and cannot edit the project. Updates reflect the checklist you save; they do not automatically infer completion from source code.

Hosted APIs fail closed when access or configured storage is unavailable. Database and Blob usage are managed by their respective providers.

## Neon setup and migration

Neon project: https://console.neon.tech/app/projects/plain-rain-97244882/

The Neon CLI writes `DATABASE_URL` into ignored `.env.local`. Keep credentials out of source control. Set the same variable in the Vercel deployment environment and redeploy to activate Postgres there. Restart local development after changing environment variables.

```sh
npm run db:migrate
# Optional: also import the previous deployed Blob data
npm run db:migrate -- --source=blob --preserve-conflicts
```

Migration creates the table, backs up each source project under ignored `data/backups/`, imports its full JSON, and reads it back to verify it. It never deletes or overwrites source data. Identical projects are skipped on rerun. Different projects with the same ID cause an error unless `--preserve-conflicts` is supplied; that option imports a separate copy with a stable ID. Blob migration reads `BLOB_READ_WRITE_TOKEN` from the environment or `.vercel/production.env`. The default migration source is local files. Run migration before starting the app against an empty database.

Binary attachment files are retained in their existing storage and are not copied into PostgreSQL.

# Daymark — Notes & Calendar

A calm, responsive personal notes-and-calendar app. Made with React, TypeScript, Vite, Markdown, and optional Supabase cloud sync.

## Features

- 📒 Create, edit, search, pin, delete, and preview Markdown notes; autosave while typing
- 📅 Monthly calendar with create/edit/delete events, priorities, all-day events, and start times and durations in calendar cells
- Clone events 1–10 weeks ahead as independent events, preserving times, colors, descriptions and linked notes
- 🔗 Link notes to events and jump between them
- Calendar opens by default, with direct navigation to notes, to-do list, weather, food, links, watchlist, videos and settings
- Optional seven-day agenda and event search across months
- Add, edit, complete, reopen and delete private tasks with optional descriptions and due dates; filter Open, All or Done
- Optional weekly task refresh at a chosen weekday and time, including while the app is closed
- Track movies and TV shows with Queue, Currently watching, In progress, and Finished filters and finish dates
- Record the last watched season and episode for TV shows
- Helsinki, Otaniemi, and Inkoo weather with a compact 12-hour forecast and a Finnish Meteorological Institute rain radar link
- Today's Finnish lunch menus for Täffä, A Bloc, UniCafe Meilahti and UniCafe Kaivopiha
- 🌓 Light and dark themes; mobile navigation and responsive layouts
- ☁️ Optional email/password accounts, Supabase-backed storage and cross-device sync
- 💾 Download a JSON backup of notes, events, tasks, links and both watchlists
- 🚀 GitHub Pages deployment workflow included

**Not yet included:** push notifications, single-occurrence exceptions, multi-day events, simultaneous editing conflict resolution, server-side account recovery UI, importing JSON backups, full offline cloud editing, or PWA installation. Events represent a single date and wall-clock time; no timezone conversion is performed.

## Quick start — demo mode

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
```

Open the URL Vite displays. Without Supabase environment variables, Daymark starts in **local demo mode** and includes sample notes and events. Data persists in this browser's `localStorage`, but is *not private account storage* and **does not sync to other devices**. Don't use demo mode for sensitive personal information, especially on a shared computer.

## Enable private cloud sync

1. Create a project at [supabase.com](https://supabase.com/).
2. Open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it (once per fresh project). This creates the notes/events tables, ownership policies and Realtime publication.
3. In **Authentication → Providers**, enable Email. Choose whether users must confirm their email.
4. In **Project Settings / Connect**, copy the **Project URL** and **publishable key** (or legacy anon key). Never use a secret or service-role key in frontend code.
5. Copy `.env.example` to `.env.local`, then set:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

6. Run `npm run dev`. Your app now shows a sign-in/sign-up screen. Create an account and sign in.
7. In Supabase **Authentication → URL Configuration**, add your deployed GitHub Pages URL to allowed redirect URLs; set the Site URL to the same production URL if this is the main environment. Keep your local URL in the redirect allowlist if you use email confirmation locally. E.g. `https://USERNAME.github.io/REPO/`.

**Important:** the demo's browser-local notes are **not automatically imported** when enabling Supabase. The downloaded JSON backup is for safekeeping, not in-app import. Do not mistake the demo for cloud sync.

**Security:** SQL row-level security restricts note and calendar records to the authenticated user. GitHub Pages itself is a public static website; it contains only the frontend and public Supabase publishable key, never your notes.

## Deploy to GitHub Pages

1. Create a GitHub repository and push these files to the `main` branch.
2. In GitHub **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**.
3. To enable cloud login in production, add **Actions variables** in **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   These are *public browser credentials*, not confidential secrets. Keep service-role/secret keys out of the app and repository.
4. Push to `main`, or run the **Deploy Daymark to GitHub Pages** action manually.
5. Visit `https://YOUR_USERNAME.github.io/YOUR_REPO/` on any device and sign in to your account.

The workflow sets Vite's `VITE_BASE_PATH` to `/<repo-name>/` automatically for standard project-site URLs. For a username root site (`USERNAME.github.io`) or custom-domain root, change it to `/` in the workflow.

**Notes:** GitHub Pages handles static builds only; Supabase provides authentication, storage and sync. Open `design-preview.html` for a non-interactive, static visual mockup (the real app is the React project).

The app uses no client-side routes, so it works without server redirects. Supabase Realtime updates other open sessions; devices that reconnect fetch current records on page reload. For two devices editing the *same* note simultaneously, the last saved text wins. Add conflict resolution before relying on collaborative editing.

## To-do list

Open **To-do**, type a task and tap **+** (or press Enter). Use the checkbox to complete or reopen a task, the pencil to edit it, or the bin to delete it. **All** is the default view: completed tasks stay below open tasks with muted, crossed-out text. Deletions show **Undo** for 10 seconds; it restores the original task and completion status. When deleting several tasks, Undo restores the most recent deletion first. Undo remains available when switching tabs, but ends on reload or sign-out. Tasks sync to your account through Supabase, and each user can access only their own tasks. Drafts remain when switching tabs; save or cancel a draft before updating or signing out. Tasks are included in JSON backups.

**Description** and **Due date** are optional when adding or editing a task. They appear below its title and survive completion, reloads, and deletion Undo. Open tasks with a past due date are marked overdue. Due dates are calendar dates and do not shift between timezones. Use the small **×** beside Due date to remove it, or clear the description and save.

Overdue tasks, tasks due in less than 48 hours, and open daily tasks appear first, with the earliest deadlines or daily refresh times on top. Due dates end at local midnight. Other open tasks are listed newest first. Completed tasks are listed by most recent completion. For tasks completed before this feature, Daymark uses their last saved update as an estimate of completion.

Existing projects with the tasks table can run `supabase/migrations/20261118010802_add_task_details.sql` once to add these fields. The connected production project is already upgraded; fresh installations use the updated `supabase/schema.sql` or `supabase/tasks.sql`. This migration keeps existing tasks and ownership policies intact.

### Repeating task refresh

Turn on **Refresh** and enter a whole number in **Every (days)**, then choose **Time (Helsinki)**. For example, a task set to refresh every **3 days** at **17:45** first reopens three calendar days after saving and repeats on that schedule. It keeps its ID, description and due date. Uncheck **Refresh** and save to stop the schedule.

Existing weekday schedules show **Every 7 days** and keep their original weekday and time. Editing the refresh settings starts a new interval. Schedules use **Europe/Helsinki** even when travelling. A time skipped by the spring clock change runs one hour later that day. An ambiguous autumn time runs once, at the later occurrence. If several refreshes were missed, the task reopens once and keeps its original cadence.

Cloud refreshes run every minute in the private Supabase Cron worker. An owner-scoped function also catches up when you open the app. Demo mode catches up while open or on the next load.

Fresh installations use `supabase/schema.sql` or `supabase/tasks.sql`. Apply the task migrations in order through `task_refresh_interval` to upgrade an existing installation.

## Watchlist

Open **Watchlist**, enter a title, choose **Movie** or **TV show**, and select **+** to add it to **Queue**. Use the status menu beside a title to choose **Watching**, **In progress**, or **Finished**. Choosing **Finished** records today's date. Use the pencil to edit a title or its type, or the bin to remove it.

Titles marked **Watching** get a **Watching** tag and appear in **Currently watching** at the top of **All**. Use **Currently watching** or **In progress** to filter by either status. Search matches titles and descriptions within the selected filter.

Open **Description** while adding or editing a title to save notes or links. Each entry also has an **IMDb** link that searches IMDb for the current title. The description stays in Daymark when following the IMDb link.

For a TV show, enter the last watched season and episode when adding or editing it. **+1 episode** advances the episode within that season. Edit the entry when starting a new season, or clear both fields to remove progress. Status and progress can be updated independently.

The watchlist syncs through your private account and refreshes when you open the tab, return to the app, or reconnect. Demo mode saves entries in this browser. Watchlist entries are included in JSON backups. Fresh Supabase installations use `supabase/schema.sql`. Existing projects can apply the watchlist migrations in order, through `watchlist_episode_tracking`.

## Video watchlist

Open **Videos** to save a title and an HTTP or HTTPS link from YouTube or another site. Add a description if you want one. Use **New category** to make your own categories, then assign them while adding or editing videos. New videos start in **Queue**. Change a video's status to **Watch again** or **Watched** from its row.

Filter by status or category. The up and down arrows move a video past its nearest visible neighbor and save that order. Selecting a video title opens its link in a new tab.

The video watchlist and categories are private to your account and included in JSON backups. Demo mode saves them in this browser. Apply the `video_watchlist` migration to an existing project or use `supabase/schema.sql` for a fresh installation.

## Saved links

Open **Links**, enter a name and an HTTP or HTTPS address, and tap **+**. Select the name to open the link in a new tab. Use the up and down arrows to change the order. Tap the trash icon to remove a link, or choose **Undo** within 10 seconds to restore it.

Links are private to your account and included in JSON backups. Demo mode saves the list in this browser. Apply the `saved_links` and `saved_link_undo` migrations in order to an existing Supabase project or use `supabase/schema.sql` for a fresh installation.

## Links in text

Saved notes open in **Preview**, including notes opened from the calendar. Select **Edit** to change the content. New notes open in **Edit**.

Paste an `https://`, `http://`, or `www.` address in a note, event description, or task description. Follow the link from the note preview, the calendar's **Schedule**, or the saved task in **To-do**. Web links open separately so you can keep your place in Daymark.

For a named link in a note, select some text, choose **Insert link**, and replace the selected address placeholder. You can also type Markdown such as `[Project page](https://example.com)`.

## Weather

Open **Weather** and choose **Helsinki**, **Otaniemi**, or **Inkoo** for forecast conditions, temperature in °C, wind in m/s, humidity, and rain/snow amounts in mm. Daymark remembers the selected location in this browser and starts with Helsinki on a fresh visit. The next 12 hours appear at two-hour intervals, with all dates and times shown in **Europe/Helsinki**, independent of the device's timezone. Rain/snow labels state the forecast interval. Open **Sadetutka** for the Finnish Meteorological Institute's rain radar.

Forecast data comes from [MET Norway](https://www.met.no/en) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The public API needs no key. Requests use fixed coordinates for the selected location and omit account credentials and personal app content. The browser identifies the public site via its Origin header. No location permission is requested. Browser HTTP caching respects the provider's cache headers. The view checks for updates every 15 minutes while visible and when returning to it, and has a manual Refresh button.

If a refresh fails, the last loaded forecast and its issue time stay visible with a warning. Initial failures have a retry action. Requests time out after 10 seconds, so weather cannot block navigation. Weather is kept in memory rather than stored in Supabase or included in personal-data backups.

## Food

Open **Food** to see lunch menus in Finnish. Use the buttons at the top to choose a day from today through Sunday in **Europe/Helsinki**. The restaurant headings link to the official menus, where you can check opening hours, prices and ingredients. The refresh button reloads the selected day's menus.

The `lunch-menus` Supabase Edge Function uses the project's browser key and reads fixed public feeds without accessing the database or receiving the signed-in user's token. Each restaurant shows a separate status if its menu is missing or its feed is unavailable. [Täffä](https://lunch.tf.fi/) · [Compass Group](https://www.compass-group.fi/abloc) · [UniCafe](https://menu.unicafe.fi/)

The connected production project has the function deployed. For another deployment, deploy `supabase/functions/lunch-menus` with `--no-verify-jwt` so the function can validate the browser key itself. Adjust its allowed origin for your site. The tab shows official menu links in demo mode without Supabase configuration.

Run the provider-adapter checks with Node.js 22.18 or later using `node --test tests/food-sources.mjs`.

## Saving and sync safeguards

Notes show **Saving…**, **Autosaved**, or **Not saved** with a **Retry** button. Failed saves keep the latest draft in memory. Retry, sign-out, and app updates use the same save queue; sign-out and updates stop if any draft cannot be saved. A note deleted on another device keeps its unsaved local draft, which can be copied to a new note or included in an export. Drafts are not a durable offline backup: do not close or reload the page while a save is failing.

Refreshes started before local changes, or superseded by a newer refresh, cannot overwrite those changes. Note and event updates verify that a database row was actually saved. Cross-device simultaneous editing still uses last-save-wins behavior; this does not provide collaborative merge conflict resolution.

## Dependency security

`picomatch` 4.0.7 has an upstream ReDoS advisory, [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf), with no patched npm release currently available. A temporary, checksum-guarded patch runs at install and before dev/build. It treats single-branch repeated extglobs containing wildcards (such as `+(*a)`) as literals using picomatch's existing risky-pattern fallback. Normal build globs are unchanged. Do not use those repeated-wildcard patterns in custom build configuration.

`npm run test:security` checks the reported attack patterns in subprocesses with strict timeouts and verifies normal build globs. CI runs this check, the browser suite, and the mocked cloud regressions before deployment. npm audit still reports the upstream dependency advisory because it does not inspect locally patched files. Replace the temporary patch and version override when a verified fixed release is available; the checksum guard stops installation/build if the upstream parser changes unexpectedly.

Supabase's leaked-password protection requires its Pro plan or above. The connected project uses the Free plan, so that advisory remains until the plan is upgraded and the setting is enabled. Row-level ownership policies and anonymous-access restrictions remain enabled.

## Calendar views and search

Calendar opens in month view. Select the list icon for **Next 7 days**, which shows events from today through the following six days. Tap a date heading to open that day's Schedule in the month view. Turn off **Next 7 days agenda** in **Settings** to hide the list icon. The setting is saved in this browser.

Select the search icon to find events by title or description across all months. Choose a result to jump to its date and Schedule.

## Compact event editor

The event form uses equal-width Start time and Duration fields with compact spacing for iPhone SE-sized screens. Optional description and linked note are under **More details**; saved values are kept even when that section is closed. Additional options can scroll inside the dialog while the action buttons remain available.

**Event priority** is ordered left to right: **High** (red), **Medium** (purple), **Low** (blue), **None** (mint). Existing event selections are preserved.

## Event duration

Timed events use **Start time + Duration**, with **1h** selected for new events. Choose a preset, enter a custom duration in minutes, or select **? Unknown**. The calendar shows the start and duration, for example `18:00 · 1h` or `18:00 · ?`. Existing events retain their duration, calculated from their stored start/end times. All-day events remain unchanged.

Durations end on the event's date (or exactly at midnight). For longer spans past midnight, split the event or use unknown duration. Existing installations must run `supabase/unknown-event-duration.sql` once before deploying this version; the connected production project is already upgraded. Unknown durations use a null end time and are preserved when cloning.

## Weekly copies

Create or edit an event and turn on **Clone to future weeks**. Choose **1–10 future copies** and select **Save & clone**. This saves the original event plus that many copies: copy 1 is seven days later, copy 2 is fourteen days later, and so on. Each has its own ID, preserves the event details, local start time and duration, and can be edited or deleted without changing any other event. Cloning is off by default whenever an event is opened, so editing a copy does not create more copies accidentally.

Source saving and copying happen in one database transaction (or one browser storage write in demo mode). Cloud saves use the authenticated `save_event_with_copies` function, which runs with the caller's permissions and existing RLS.

Fresh Supabase installations use `supabase/schema.sql`. Existing installations with the recurrence columns can run `supabase/event-copies.sql` once. Older installations must first add those columns using `supabase/weekly-events.sql`. The connected production project is already upgraded.

The owner's previous open-ended weekly series was explicitly converted to the original plus 10 copies. `supabase/convert-existing-weekly.sql` records that one-time conversion; it is not required for new installations. Legacy series from an older client remain readable and can be converted explicitly in the form. New events do not create recurring series.

## Home Screen updates

The browser and iPhone Home Screen use a calendar icon. iOS receives an opaque 180×180 PNG through `apple-touch-icon`. Existing Home Screen shortcuts may retain their old icon; remove the old shortcut and add the freshly loaded site again from Safari using **Share → Add to Home Screen**.

Production builds publish a `version.json` release marker. Daymark checks it with a unique URL and `no-store` on startup, focus, return from the background, restored pages, and while open. An idle calendar loads a newly published release using a fresh URL. The URL includes a release marker to prevent refresh loops during CDN propagation.

If a note or event is being edited, the app waits. **Update now** saves pending/failed note edits before refreshing; a failed save keeps the draft and pauses the update. Finish or cancel an event form first. Refreshing does not clear website data or the Supabase sign-in session. Offline or invalid version checks leave the current app usable.

A Home Screen app already running a version from before this updater was added needs one fresh load to receive it. Fully close and reopen it, or open a fresh link to the deployed site. If an old shortcut still restores the old page, replace the shortcut with one made from the freshly loaded page. Do not clear Safari website data as an update step.

## Check the build

```bash
npm run typecheck
npm run build
npm run preview
```

## Project layout

```text
src/
  App.tsx                 # Application state, autosave, authentication
  components/             # Notes editor, calendar, forms
  data/repository.ts      # Browser demo or Supabase storage adapter
  lib/supabase.ts         # Supabase client configuration
  types.ts                # Shared models
  styles.css              # Design system + responsive styles
supabase/schema.sql       # Private cloud database and RLS
.github/workflows/deploy.yml
```

## Private-use checklist

- Keep the GitHub repository public or private as you prefer; remember that Pages itself is public.
- Use a strong password and enable email confirmation if desired.
- Protect account ownership in Supabase with row-level security (included in `schema.sql`).
- Export data occasionally; also configure Supabase backups appropriate to your plan.
- A single-user app doesn't need a custom server. If your project's signups must be restricted, disable public registration in Supabase after making your own account.

## Manual smoke-test checklist

1. Run `npm run dev` without an `.env.local` and confirm the calendar loads demo content.
2. Create a note, write some Markdown, pin it, refresh the page, and confirm it persists.
3. Create an event, choose a priority, link a note under More details, then edit and delete the event.
4. Check layout and calendar navigation on a narrow phone-sized browser window.
5. After setting up Supabase, sign in to the same account on two devices. Create a note on one and confirm it appears on the other; reload to verify persistence.
6. Confirm that a different Supabase account cannot read your notes or events.

Development verification now includes dependency installation, TypeScript checks, and a production build with `VITE_BASE_PATH=/Calender/`. Browser smoke tests cover note creation, autosave persistence, Markdown preview, month navigation, event editing, and linked notes at 320, 390, 768, and 1440 pixels. Live Supabase authentication and cross-account RLS still require a configured Supabase project.

Run the browser checks against the production output:

```bash
VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= VITE_SUPABASE_ANON_KEY= VITE_BASE_PATH=/Calender/ npm run build
npx playwright install chromium
npm run test:e2e
```

To use an installed Chromium instead, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable path.

### Pages configuration verification (2026-11-17)

The workflow uses Node 22, `npm ci` with the committed lockfile, TypeScript checks, the `dist` artifact, and the required Pages/OIDC permissions. Its generated base path is `/Calender/` for this repository.

Pages is configured to use GitHub Actions. The deployment workflow was rerun successfully after switching away from the legacy source. Keep **Settings → Pages → Build and deployment → Source** set to **GitHub Actions**.

The previous workflow also had empty Supabase URL and publishable-key variables. Set the two public Actions variables described above to enable production cloud login; otherwise the build runs in demo mode. Never supply a service-role key.

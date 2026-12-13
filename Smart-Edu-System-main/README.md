# SmartPath AI

A student workspace with a study planner, a career recommender, marksheet diagnostics, a dashboard for saved results, local accounts, and an Gemini-powered Chat Advisor.

## Run locally

Install Node.js 22.13 or newer, and start **MySQL** in XAMPP. SmartPath uses XAMPP's MariaDB on `127.0.0.1:3306`. From the project directory, run:

```powershell
npm ci
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). To pick another app port in PowerShell, set `$env:PORT = "3001"` before starting it.

The `smartpath_ai` database stores local accounts, sessions, and dashboard results. SmartPath reads its connection settings from the ignored `data/mariadb.json` file. Results are saved when you select **Save to dashboard**. Signed-in accounts have separate saved results. Google and Microsoft sign-in and email password reset require services that are not configured.

### Set up the database on another computer

1. Import `schema.sql` as a MariaDB administrator using the XAMPP database client or phpMyAdmin.
2. Create a dedicated MariaDB user named `smartpath_app` for host `127.0.0.1` with a strong password. Grant it `SELECT`, `INSERT`, and `DELETE` on `smartpath_ai.*`.
3. Set `DB_PASSWORD` in the app's environment or create `data/mariadb.json` with the keys `host`, `port`, `database`, `user`, and `password`. Environment variables `DB_HOST`, `DB_PORT`, `DB_NAME`, and `DB_USER` can override the local settings.
4. If you are moving from an older SmartPath installation, stop that app and run `npm run db:migrate` to import the legacy SQLite file at `data/smartpath.sqlite`. Identical entries are skipped on repeat runs, and conflicting entries abort the transaction.

## Deploy to Railway

1. Create a Railway project and connect this GitHub repository as the app service.
2. Add a MySQL service named `MySQL` to the same project. Use the database private hostname for the app connection.
3. Add these variables to the **app service**.

   | Variable | Value |
   | --- | --- |
   | `PUBLIC_HOSTING` | `true` |
   | `DB_HOST` | `${{MySQL.MYSQLHOST}}` |
   | `DB_PORT` | `${{MySQL.MYSQLPORT}}` |
   | `DB_NAME` | `${{MySQL.MYSQLDATABASE}}` |
   | `DB_USER` | `${{MySQL.MYSQLUSER}}` |
   | `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |
   | `GEMINI_API_KEY` | Your Gemini key, stored in Railway Variables |

4. Deploy the app. The start command creates the tables in the hosted database. In the app service's **Networking** settings, generate a domain after the health check passes.

The hosted app uses a fresh database. Sign in to save or access results, use the Chat Advisor, or extract marks from an image.

## Deploy to Render

1. Create a Render **Web Service** from this GitHub repository on branch `main`. Use `npm ci` as the build command and `node init-database.js && npm start` as the start command. Set the health check path to `/api/health`.
2. Create a hosted MySQL-compatible database, such as TiDB Cloud Starter. In Render's Environment settings, enter its connection details as `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`. Set `DB_SSL=true` for TiDB Cloud Starter and `PUBLIC_HOSTING=true`.
3. Add `GEMINI_API_KEY` in Render's Environment settings if you want AI chat and image marksheet import. Deploy and open the service's `onrender.com` link after the health check passes.

The start command creates tables in the configured database. Existing accounts and saved results require a separate data migration.

## Find the code for a page

Each HTML file defines the page layout. Its behavior lives in `assets/pages/`. Start with `login.js` for sign-in, `marksheet.js` for imports and score analysis, or `planner.js` for the study timetable.

`assets/figma-app.js` starts the page. `assets/app-layout.js` handles navigation and logout, and `assets/app-shared.js` contains the shared API and form helpers. Backend routes start in `server.js`.

## Workflows

- **Marksheet Analysis.** Enter whole-number marks from 0 to 100. CSV supports two columns, `Subject,Marks`, with an optional header and optional quoted subject names. JSON accepts an array of `{"subject":"Mathematics","marks":72}` objects or an object with a `subjects` array. JPG, JPEG, and PNG imports send the image to Gemini after confirmation, then fill in editable scores for review. Imports accept up to 5 MB and 100 distinct subjects.
- **Study Planner.** Save a marksheet, generate a revision timetable, then print it or export an ICS calendar file.
- **Career Guidance.** Enter interests, a strongest subject and comma-separated skills. The tool returns up to three supported matches from its six-path catalogue.
- **Chat Advisor.** Ask about revision, a subject, or career options. The current message and up to three completed turns are sent to Gemini. Your saved subject marks and career match names are sent only if you select **Include my latest saved marks and career matches**. Chat messages are not saved to MariaDB.

### Enable Gemini chat

1. Copy `.env.example` to `.env` in the project folder.
2. Create a project API key in the [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY` in `.env`. The key stays on the backend.
3. Start or restart SmartPath. The default model is `gemini-3.1-flash-lite`. Set `GEMINI_MODEL` to override it. The Google project needs access to the selected model and available quota.

## Local HTTP API

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | Check that the server is running. |
| GET | `/api/records` | List up to 100 saved results, newest first. |
| POST | `/api/career` | Calculate matches from an interest, strongest subject and skills. |
| POST | `/api/records` | Save a validated study or career record. |
| DELETE | `/api/records/:id` | Delete one saved result. |
| POST | `/api/chat` | Request an Gemini reply. |
| POST | `/api/marksheet/image` | Extract subject marks from an image request body with content type `image/jpeg` or `image/png`. |

POST requests use `Content-Type: application/json`. Example study body:

```json
{"kind":"study","subjects":[{"subject":"Mathematics","marks":72}]}
```

Example career and assistant bodies:

```json
{"kind":"career","interest":"Technology","strength":"Mathematics","skills":"JavaScript, Git"}
```

```json
{"message":"What should I revise first?"}
```

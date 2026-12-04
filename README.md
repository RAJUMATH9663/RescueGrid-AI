# RescueGrid AI

RescueGrid AI is a local tabletop exercise dashboard. It turns fictional reports into draft plans, shows nearby simulated resources around Mumbai, and keeps a history of human review decisions. Approval records a decision in SQLite. There is no dispatch integration.

## Start on Windows in Antigravity

1. Extract the ZIP and open the extracted **RescueGrid-AI** folder in Antigravity IDE. The folder contains this README and the root package.json.
2. Install [Node.js 24 LTS](https://nodejs.org/en/download) if needed, then reopen the IDE terminal. Docker and a database server are unnecessary.
3. Run these commands in the IDE's PowerShell terminal.

```powershell
npm.cmd ci
npm.cmd run dev
```

4. When both servers are ready, open [the simulation desk](http://127.0.0.1:3000). The API runs on port 4000 behind the frontend proxy. Press Ctrl+C in the IDE terminal to stop both servers.

The first install needs internet access. If port 3000 or 4000 is busy, close the other application before running the demo. If the dashboard opens before the API is ready, use **Refresh data**.

## Enable Gemini

The dashboard works immediately in **Demo rules mode**. To use Gemini, copy the example configuration from the project root.

```powershell
Copy-Item .env.example .env
```

Get a key from [Google AI Studio](https://aistudio.google.com/apikey), set `GEMINI_API_KEY` in the root `.env` file, then restart the two servers. `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite` and can be changed to an available multimodal Gemini model. The key stays on the NestJS server. The report title and description, plus any explicitly permitted sample image, are sent to Google. Only use fictional data. The app stores the text report and plan in SQLite and discards the submitted image after planning.

A new incident displays **Gemini**, **Demo rules**, or **Demo fallback** in the review panel. If you see **Demo fallback**, check the key, internet access, API quota and model availability. The starter incident always uses the demo rules.

## A two-minute demo

1. Open the seeded flood exercise and inspect the suggested review steps and nearby fictional shelters and rescue teams.
2. Select a point on the Mumbai map, then create a report titled **Bicycle collision exercise** with the description **One fictional rider reports an injury near the crossing.** In Gemini mode you can optionally attach a sample image.
3. Read the draft and shortlist. In **Response review**, enter a reviewer name and decision note, then approve or reject the plan.
4. Filter **Incident history** by the decision. Reload the page to show the review was saved.

Resource availability is preseeded. Matching uses resource type, availability and straight-line distance within 50 km of the incident. The shortlist is a snapshot saved with each report. Map markers still render without a basemap when OpenStreetMap tiles are unavailable. Tiles are loaded live with attribution and are subject to the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

## Test and run a production build locally

```powershell
npm.cmd test
npm.cmd run build
npm.cmd start
```

The tests use isolated SQLite storage and a simulated Gemini response. They cover the REST workflow, validation, simultaneous decisions, persistence, resource matching, the Gemini request shape and provider fallback. These commands are intended for a single-user localhost demo. Shared hosting would require authentication, reviewer authorization, HTTPS and durable storage before exposure. No hosting account is necessary for the local demo.

## Project structure

- `frontend/` contains the Next.js dashboard, CSS and Leaflet map.
- `backend/` contains the NestJS API, SQLite store, sample data, Gemini planner and tests.
- `shared/` contains the TypeScript types used across both apps.

SQLite is built into Node.js. The database is created and seeded automatically at `backend/data/rescuegrid.sqlite`. Back up that file with both servers stopped if you want to keep a copy of your demo history. Browser history shows up to 100 recent reports.

The API exposes `GET /api/health`, `GET /api/resources`, `GET /api/incidents`, `POST /api/incidents` and `PATCH /api/incidents/:id/decision`.


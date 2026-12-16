# Heating Atlas — 1.0 preview

Local-first engineering simulator for hydronic floor heating. Russian/English. Runs without account or network after files are served. Not a certified engineering calculation or control system.

## Start / Запуск

Python 3: `python -m http.server 8080` from this directory; visit http://localhost:8080. Or `npm start` (uses python3). Do not open index.html directly via file:// (ES modules and IndexedDB require a consistent browser origin).

Tests: `npm test` (Node 22, no dependencies). GitHub Pages: create an empty `heating-atlas` repository, upload all files (including .github), enable Settings → Pages → Source: GitHub Actions. Workflow tests and deploys static files. No build dependencies; the preview uses native JavaScript modules and SVG instead of the planned TypeScript/Vite/ECharts stack. Model and UI separated; can migrate without altering physics.

## Model

Three lumped thermal capacitances: boiler water, slab, effective building mass. Heat balance in kWh, powers in kW. Floor transfer uses flow and ε-NTU effectiveness; ground loss and outside loss separate. Explicit Euler step up to 10 seconds, reduced for small primary volume. Burner modulation and hysteresis/restart delay are approximate. Start loss is added to fuel, not useful heat. Pump modes: thermostat, constant with modeled protective cutoff, outdoor reset (mix setting used as maximum). Separate boiler demand model (independent/linked), not instructions for wiring. Output includes gas, electricity, burner starts, time within target, and energy residual. All setpoints, including 30°C and 35°C, can be simulated; any unverified manual limits or equipment assumptions make the forecast conditional. Constant mode retains simulated protective cutoff, not actual safety control. The default 5.5 kW minimum, 8 loops, thermal coefficients and boiler control parameters are assumptions, not HOME 24 FF specifications. No surface-temperature calculation, detailed condensation/freeze checks, pump head curve, zone-by-zone hydraulics or automatic weather download. Pump speed is a label, edit flow and watts independently. Initial slab/water temperatures and daily weather amplitude are assumptions. Personal reading supplied separately as JSON, not embedded in public application source.

Optimization (Heating → Economical house heating): boiler setpoints 30–60°C step 5, mixer setpoints 30–50°C step 5, thermostat bands 12–14, 14–16, 16–18, 18–20, 20–22, 22–24°C or always-on pump. All 490 combinations are simulated per selected minimum room temperature (12–24°C, step 2), with both independent and pump-demand linked boiler control. Allowed room-temperature excursion is 2, 4, 6, 8°C (default 4) or unlimited. The actual supply cap remains in the thermal model; higher mixer settings are included and flagged. 10 days warm-up, 14 days comparison, identical outdoor conditions. A candidate is feasible only if the simulated minimum room temperature never falls below the selected target, the maximum does not exceed the target plus the chosen excursion (unless unlimited), and modeled slab/supply limits are satisfied. Sort by combined gas and electricity cost with both tariffs, gas use, electricity use, or best temperature maintenance without cost optimization (lowest mean absolute deviation from target, then smallest temperature range). The best candidate for each boiler control, the best candidate at each boiler setpoint and all calculated combinations are shown, even if not feasible; failing candidates are marked and ranked by target/limit deficit. The manual minimum (0 = unknown) only flags unverified modes, never excludes them from theoretical analysis. Ranks include daily burner/pump run hours and gas used when the pump is off. Alternative boiler demand control is hypothetical (not a power cut or wiring instruction); the detailed calculation preview never changes the active profile. Only candidates matching the configured control may be copied to the selected draft through an explicit action. Rankings remain conditional; unverified equipment cannot generate a validated recommendation. A 30-day extrapolation is not an actual monthly forecast. Mean burner duration excludes some boundary-spanning cycles; plotted binary state is sampled every 10 minutes, so short cycles may be invisible. Counts use simulation steps.

Sources: [VALTEC](https://valtec.ru/document/calculate/), [weather compensation](https://valtec.ru/document/article/pogodozavisimoe_upravlenie_teplym_polom.html), [EnergyPlus radiant system engineering reference](https://energyplus.readthedocs.io/en/stable/guides/engineering-reference/18.1-radiant-system-models.html). Original simplified model; not a port or validation against these programs.

## Cloud (configured; login testing pending)

1. The existing project `lurxzgcecrcscmyrhkud` has migration `20261215105405_heating_atlas_initial` applied. Do not rerun it there. For a fresh project only, run `supabase/schema.sql` once in SQL editor. It creates one owner-scoped record table and merge RPC, with RLS and no anonymous access. Record types: profile, measurement, scenario, calibration. This preview uses a JSON payload schema instead of separate relational tables.
2. In Authentication, disable public signups; create a test user in Users (confirm manually). Use a strong password (12+ characters). No mail/SMTP needed for administrator-created confirmed accounts. Recovery and account deletion via administrator only; do not enable public registration before recovery, email verification, and security testing are configured.
3. For GitHub Pages, set repository Actions variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (Settings → Secrets and variables → Actions → Variables). Use only an `sb_publishable_` key. The build inserts them into the deployed copy of `src/config.js`. For local use, edit `src/config.js` directly with the same public values. Never put service_role/secret keys in frontend. SDK loaded from pinned CDN only when configured.
4. Open application, sign in, optionally copy guest data. Local IndexedDB profile per account. Sync on save, reconnect and once per minute, with last-write-wins record-level merge and deletion tombstones. Settings sync as one profile record. Local account separation is a UI boundary, not encryption against people with access to the browser. Shared/public computer: avoid storing private readings. Back up via JSON export. Database RLS, ownership policies, anonymous role privileges and the Supabase security check were verified on the live project. Login and cross-account synchronization have not been tested. Simultaneous profile edits resolve last-write-wins; device clocks must be accurate. No automatic account deletion UI yet.

## Architecture

- `src/model.js` — physics, presets, validation, optimizer; no UI or persistence dependencies.
- `src/worker.js` — optimizer worker.
- `src/app.js` — presentation and use-case orchestration.
- `src/storage.js` — IndexedDB adapter and deterministic merge.
- `src/cloud.js` — Supabase authentication and cloud adapter.
- `supabase/schema.sql` — access control and cloud persistence.
- `tests/model.test.js` — energy conservation and numerical checks.

## Deployment checks

`npm run build` produces `public/` with static files only. When both Actions variables are absent, the build uses the public configuration in `src/config.js`; one override absent or a non-publishable key fails the build. Blank local configuration allows guest-only deployment. After configuring the project, run the Pages workflow again and verify guest mode, two test accounts, cross-account RLS, and synchronization across two browsers before adding private readings.

## 1.1 preview
Unified heating screen, explicit actual-mode recording and calculation draft, period-based reading details and editing, three feasible optimizer choices, event-based burner/pump timeline with power and heat-balance inspection. Setting-change events use existing scenario records (eventType=settings); no database migration. Historical missing values remain unknown; replay uses current assumptions only after confirmation. The model's modulation is still hypothetical, not a verified boiler controller. Pump speed is still a label; flow and watts must be set independently. Actual settings are manual records, not device commands.

## 1.2 preview
Responsive full-width workspace: readings and entry at top, scenario controls, forecast, history on the right. Versioned scenario snapshots and applied-mode events are persisted as existing scenario records; the experiment summary counts only meter intervals entirely inside each mode. Unknown historical mode is not inferred. Current tariffs are editable, and unknown pump speed ratings block forecasts until entered. Continuous circulation ignores room thermostat thresholds while retaining a model slab limit. Weather automation is planned for 1.3, engineering verification for 1.4.

### 1.2.1
Three aligned columns: scenarios, actual/forecast analytics, readings/history. Each reading can store before/after scenario snapshots; after creates a derived mode event at the reading timestamp. Comparison is a separate four-column workspace with shared initial conditions and independent draft settings. Advanced model inputs are in Settings.

### 1.2.2
Workspace grouped by rows (current state, scenario forecasts, history), matching fields green, changed fields yellow. Cyclic circulation uses independent on/off times starting on at simulation start, subject to modeled protection. Tariffs are separate dated profile records (same private RLS-scoped storage); across tariff boundaries charges are time-prorated estimates. Templates and saved scenarios share an immediately visible selector. Historical meter totals remain distinct from simulated heating-only loads.

### 1.2.3
Transposed workspace: scenario, analytics and reading matrices share four equal value tracks (the middle two tracks merge for scenario and reading entry). Compact paired values, single table row per metric, permanent two forecast columns, neutral archive values and field-level differences. The existing model, storage, tariffs and historical records remain unchanged. Automatic search is removed from the workspace; the model implementation remains available in source.

### 1.2.3 state-oriented layout
Three permanent state groups: selected, active, history. Scenario and reading tables sit side by side in each group; forecasts sit below their matching scenarios. Shared CSS subgrid tracks keep row boundaries equal. Active-period consumption remains in the journal and history instead of a separate top-level fact column. Latest saved readings update the starting air/outdoor temperatures for both forecasts without changing the model coefficients.

### Compact state workspace
Temperature pairs and pump/flow share rows, daily and extrapolated 30-day costs share a row. Dense desktop layout retains all reading fields, shared row tracks and both forecasts. Browser CI checks analytics bottom at desktop resolutions; narrower screens retain horizontally scrollable shared geometry.

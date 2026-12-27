# TraceLeaf · 循页

[Interactive replay](https://bokboksing.github.io/traceleaf-demo/) · [Watch the demo](https://bokboksing.github.io/traceleaf-demo/watch/explore/) · [Architecture](docs/architecture.png) · [Both design figures](docs/TraceLeaf-Design-Test.pdf) · [Run locally](#run-locally)

A local research workbench where a natural-language question becomes an executable analysis and an interactive chart. Follow-ups branch from the selected chart. Inspect the proposed method, code, numerical checks, visualization source and repair history without leaving the canvas.

![Two views of the same 60 works](evaluation/compare.png)

### A short tour

The public site lets you interact with eight recorded analyses without an account or an API key. Open a chart, choose **Inspect** and hover over a mark. **Show execution** reveals how the result was produced. To ask a new question or request a revision, run the local app with a model key.

| Question | Evidence |
|---|---|
| What changes when the user requests another layout? | Compare the [force layout](examples/42f5db75cfcc/view.js) and [bundled paths](examples/74da761a4571/view.js). Both use the same 60 papers and 418 directed citations. A [pointer interaction failure](evaluation/repair/events.jsonl) prompted a [repair](examples/74da761a4571/events.jsonl). |
| What if the user changes the population? | A [follow-up](examples/9f26e664f8be/request.json) restricts both groups to 2020–2023. The [new computation](examples/9f26e664f8be/analysis.py) gives medians of 130 citations for 7 reviews and 41 for 173 articles. |
| How does the system handle a new problem? | Follow an [open question](evaluation/3c50a843543d/request.json) through [API lookup](evaluation/3c50a843543d/lookup.json) and a [revised view](evaluation/a4692ae9dfbf/preview.png). The planner can choose an algorithm and the visualizer writes JavaScript. The examples live outside the generation path. |

[Inspect a recorded run](evaluation/history-steps.png) · [Issue preview](evaluation/issue.png) · [Selecting records from a visualization](evaluation/selection.png)

## Run locally

For an interactive archive on GitHub Pages or an invitation-only WSL session, see [Sharing TraceLeaf](SHARING.md). The archive shows recorded runs, including the original model and generated code. New analyses need the Python service.

Tested on Ubuntu under WSL 2, Python 3.12 and Node 24. Linux user namespaces, bubblewrap, prlimit (util-linux) and a Chromium installation with sandbox support are needed to generate new results. Check that these work on your machine. Execution stops if isolation is unavailable. Use a trusted local machine.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m playwright install chromium
cd web
npm ci
npm run build
cd ..
python replay.py
# Optional reading copies, around 74 MiB. Skip for the analysis demo.
# python prepare_readings.py
python -m uvicorn app:app --host 127.0.0.1 --port 4178
```

Open [the local workspace](http://127.0.0.1:4178). On Ubuntu, install the Python venv package, bubblewrap, util-linux and Chromium system dependencies as needed. If ensurepip is unavailable but pip is installed for the host interpreter, use `python3 -m venv --without-pip .venv` and `python3 -m pip --python .venv install pip -r requirements.txt` before activating.

- **Recorded sessions** — The optional replay command copies eight measured runs into local history. Opening these interactive results consumes no tokens. Remove a card from the canvas to hide it. Saved runs remain in the library. Open **Analyses** and search by title or the first six characters of a run ID. For the network demonstration use `42f5db` and `74da76`. The earlier `18cd37` is retained for provenance and has a pointer reachability defect.
- **Live questions** — Set `OPENAI_API_KEY` privately in the launching environment. Restart the server after changing it. New web analyses start in Research Pro (`gpt-6.3-astra`). Economy uses `gpt-5.4-mini`. Adaptive uses prompt bytes, visual input and retries to select Mini, Terra or Astra. The reading assistant and the topic guide use Astra. CLI runs without a profile read `OPENAI_MODEL` and default to Mini. The original replay files retain the model that produced them. New questions are billed and may produce different programs, runtimes and visual quality. The server never needs a ChatGPT session cookie. On WSL there is an optional same-user, memory-backed credential hand-off in `engine/session_key.py`.
- **Budget** — Each request reserves a conservative cost estimate in a SQLite transaction. Usage replaces the reservation after success. An uncertain call retains its reservation. `RUN_BUDGET_USD` can lower the 15 USD cumulative ceiling. The two projects share the default ledger at `~/.local/state/whales-runs/budget.sqlite`. Estimates use the rates in `engine/harness.py` without cache discounts. Provider billing is authoritative.
- **Data** — To use other public CSVs, point `CANVAS_DATA` at a directory of CSVs and `CANVAS_RUNS` at a fresh directory. Start the server and use a fresh browser profile for the new canvas. The alternate input in `evaluation/sensitivity.csv` is a measured example. Work with data you have permission to send for model processing.

### Five-minute review

Open **Home → Explore recorded analyses** and select a saved chart. **Inspect** activates hover and drag inside the chart. **Show execution** opens the plan and execution history. Use **Code** for the actual programs, intermediate data and browser diagnostics. Recorded examples use no model credit. A model selection in the toolbar applies to future questions.

With a dedicated key on a private trial, enter a question on Home. Check the dataset, selected evidence and estimated limit before **Run once**. Select a completed chart to ask a follow-up. The original remains on the desk. A network interruption while reading progress retries the same run ID. **Reconnect to task** resumes status reads without submitting the question again. If the initial submission itself lost its response, check **Analyses** before submitting again.

The trial estimate includes unresolved reservations. The allowance is shared by chart generation, reading questions and the research guide. It is separate from hosting charges. Trial sessions retain uploaded tables and analysis records on the host. Use only public or approved data. Drawing, replays and figure exports do not send questions to the model.

### Check a private installation

Run the checks below as an unprivileged Linux user after building the frontend. The HTTPS test requires Node, OpenSSL and Chromium. It uses temporary credentials, a local certificate and loopback sockets. No API key or public DNS entry is needed.

```bash
python deploy/preflight.py
python tests/visitor_smoke.py
python tests/visitor_browser.py
```

Use `python deploy/preflight.py --require-pdfs` to verify all optional reading copies. The [host setup](PRIVATE_TRIAL.md) describes a single invited reviewer. The service template starts in replay mode. Public DNS, trusted HTTPS, real provider access and host-specific sandbox support require separate checks on the selected machine.

## Studio workspace

Open `/?home` to change canvases, organize them into projects or enter Research Atlas. Open `/?desk` for the current desk. Layouts are browser-local. The optional Atlas stores short activity records and derives terms by tokenization. Its links show co-occurrence or explicit guide suggestions. The layout does not estimate expertise. Private canvases are excluded from the history view. Manually pinned topics are browser-wide.

**Data sources → Import** and the attachment button on Home preview CSV, TSV, flat JSON or JSONL in the browser. Confirming the import stores normalized CSV copies on the server. Limit each import to eight tables and 5 MB combined. The server checks the project and the file digests again. New questions about imported tables go through a scope review. A follow-up inherits its parent dataset. Start a separate question to switch inputs.

**Figure Studio** can adjust the palette, typeface and label size of supported SVG marks. It can download an SVG or copy its source as text. The static export drops active code, external links and HTML controls. Check legends and labels. Canvas graphics remain raster. The original PNG and generated program are preserved. Click the pen or highlighter to access a movable palette. Annotations, stamps and topic links are user workspace objects.

**Pen tool** places a corner on click and creates Bézier handles on drag. Click the starting point to close a shape or press Enter for an open path. Double-click a path to edit anchors. Click a segment to insert one, select an anchor and press Delete to remove it, or hold Alt to adjust a handle independently. The pen supports snapping, fill, stroke and SVG download. Pencil and Fineliner remain freehand tools.

**Research snapshots** start when you draw on a chart or click its camera. Draw in place, then save to create a linked observation. The original stays interactive. The current SVG and Canvas marks are read through a message channel from the sandbox. Native HTML controls and transient tooltips are omitted. Raster layers stay embedded as pixels. Select the saved observation to download SVG or PNG, or return to its original run. The frozen image lives in the browser’s IndexedDB. Keep exports before clearing site data.

**Connections** show a visual toolbar on selection. Double-click a connection for a custom label. The tag menu assigns a user-defined research relation. Automatic curves can detour around intervening cards. Dragging a midpoint overrides the automatic route. **Analysis details** shows progress in Overview, expandable event groups in Steps and full evidence in Code. Saved provenance is under Run details.

For a local UI regression use `python tests/studio_release.py /tmp/studio-check` with `CANVAS_URL` pointing to a separate local server preloaded by replay.py. The test writes one public CSV import. The optional paid study in `tests/profile_study.py` runs only on explicit invocation and uses its own inputs. It does not supply prompts to the web application.

## Reading and analysis

1. Click the logo for projects and interests. The desk, area membership, reading position and personal issues persist per project. The shelf and imported files are shared within this browser. Recorded examples are available in every project. A fresh default desk opens the first issue.
2. Both issues are editorial selections made in advance. Open an issue, choose a paper in Contents and open its reading copy. Click the yellow **Focus** button or double-click a paper card or reader title bar to pin the reader beside your canvas. Drag the divider to resize it. Press Esc or click **Exit focus** to return. Double-clicking PDF text keeps the current mode for text selection. Select text, choose **Mark** to annotate only the page, or **Extract** to place a linked quote on the canvas. The rectangle tools also capture images and whole text runs. Click the source beneath an excerpt to jump back. The annotation records the work, reading version, page, normalized rectangle and file identifier. Scans without text support image clips only. A highlight can include a whole PDF text run. Check quotations against the page.
3. Paste a DOI, paper URL, text, image or PDF on the canvas. A recognized link resolves against local records. Other links remain unverified. Use **Papers** to find a record. Drag cards and stacks to the shelf or use their bookmark. Under **Saved**, create a named collection. Use the plus button above the shelf to create a local issue. The slider varies how many selections favor different fields. Ranking uses shared terms and fields, with no claim about scholarly quality. There is no background feed.
4. Choose a collection in the header. Filter and sort the records, check the descriptive summary and extract one or more rows. Counts exclude unknown team sizes. The summary is computed locally. Ask a natural-language question in the lower bar to start the model workflow. Select an analysis for a follow-up. Use **Steps** to inspect calls and corrections. **Code** opens the plan, source, computed values, browser checks and other files recorded for that run. **Analyses → Stopped attempts** reopens recent failures in the current project.
5. Double-click a chart for direct manipulation. **Done** or **Esc** returns to the desk. Click an identifiable mark or a stroke connecting two records. Shift-click adds papers. **Extract** creates a paper or stack with a reference to the chart, its question and its data digest. The generic host reads record identifiers on DOM marks and D3-bound data in a sandboxed frame. The parent accepts selection messages only from the active frame and checks IDs against the public catalog. Marks without usable IDs cannot be extracted. Pulling out a paper keeps the original stack intact. Only **Remove from Stack** changes membership.
6. Type **T** for text or **N** for sticky notes. Use **R** to enclose a research area. Membership uses the center of each object. Observe reports local content changes. Ask takes your question. **Invite Agent** offers one exploration and sends its output to Materials. The plan shows shared notes, results, selected papers and the per-task estimate limit. Choose one collection for mixed selections. Duplicate works count once. An explicit subset limits the input tables and retains links only if both endpoints remain. A follow-up inherits its parent’s dataset and subset.
7. **F** fits the workspace. **B** toggles the shelf. **P**, **M**, **S** and **L** select pencil, highlighter, rectangle and connector. Undo and redo use Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z. Download a selected object, a research area or the whole canvas as PNG. Charts export their validated static preview. Hover states and manual changes inside a frame are transient.

**Reading PDFs.** Choose **Open PDF** on Home or drop one PDF onto the desk. The reader opens immediately. Files up to 80 MB are stored in this browser’s IndexedDB on the current site. The replay accepts local PDFs for reading and has no model access. In a private live trial, using **Ask this page** requires confirmation before sharing page text. Use only documents you are allowed to share.

Both issues preview page one of the actual manuscript. **Open paper** opens the full PDF. Without a local cache the browser requests the selected preprint directly from arXiv. Pasted arXiv links also work for modern numeric IDs. [Science of science](https://doi.org/10.1126/science.aao0185) uses the browser PDF viewer for the [author-hosted copy](https://carlbergstrom.com/publications/pdfs/2018Science.pdf), with a direct link as a fallback. The native viewer has its own controls. Online copies require access to the source site. A DOI alone does not guarantee full-text access. For catalog records without an available PDF, use **Open local PDF** to open your own copy as a separate document.

The reading copies are optional. Run `python prepare_readings.py` for the nine public arXiv manuscripts before testing the reader. These PDFs stay under ignored local storage. [Snapshot checksums](reading_copies.json) identify the copies used in the tests. Wu, Wang and Evans's 2019 journal article is a separate catalog entry from the 300 citing works. Its [reading copy](https://arxiv.org/abs/1709.02445) is an earlier manuscript. Publication and reading links remain separate.

**Design fixation** uses [18 arXiv search results](collections/hci/source.json). The second issue features five of them, including [the experiment on design fixation and divergent thinking](https://arxiv.org/abs/2403.11164). The search includes adjacent topics. First submission year and authors on the retrieved version can refer to different revisions. Run `python fixation.py` to refresh the public query, which can change the sample. The fixed snapshot has 78 authorships across 18 records, with a median of four authors and a range of one to seven. An independent, handwritten check in `tests/test_library.py` executes inside the analysis sandbox. A [live run](evaluation/hci/85390b73ba2a/events.jsonl) answered an open question and a [follow-up](evaluation/hci/6bb9849c78f9/events.jsonl) added title search. Use the [repaired view](examples/f262416f6712/preview.png) to inspect points. A separate live reading request returned a page-one reference for a page-one excerpt. This single check does not establish factual reliability.

**Cost and privacy.** Search, drawing, clipping, selecting and replay consume no API tokens. A short, standalone question can run immediately. Page questions and requests about excerpts send the question, title and the displayed text scope to OpenAI. Figure crops are kept in the browser. Table uploads require explicit confirmation. A model request can include table samples. The reading assistant filters page references to the excerpts provided. Check its answer against the source. Canvas analysis defaults to a USD 0.50 task ceiling, adjustable in the plan. Stop prevents the next model step. A call in progress may finish. The cumulative ledger applies across both projects. Reading requests also use the cumulative ledger.

## How the agents collaborate

![The planner can reuse verified parent data or request a new analysis. Both paths lead to review, code generation and browser checks.](docs/architecture.png)

The diagram follows one example. Its black boxes denote model roles and the white boxes denote programs. The shared runtime is included in [engine/](engine). [TraceLeaf Replicate](https://github.com/BokbokSing/traceleaf-replicate) uses a separate copy with a paper-specific CLI. An additional experiment here uses a [copy of its aggregate table](evaluation/sensitivity.csv). There is no service dependency between the repositories.

The Python harness in `engine/` manages model calls, structured-output validation, bounded code repair, cost reservations, and event records. Agents use different roles and context over the same Responses API. The code is included locally to make this repository self-contained.

- `workflow.py` profiles tables, hashes the inputs, and asks a planner to choose columns, computations, encodings and interactions. It can decline an unsupported question. The planner sees selected prior work and user-provided context. Its plan includes an algorithm, library choices and a required lookup array that may be empty. The harness resolves up to eight names against installed JavaScript exports. The build creates this index in [library-index.mjs](web/library-index.mjs). The visualizer receives any matches and can also write a custom algorithm.
- The analyst generates a Python program. The program filters, joins, cleans and estimates quantities in a namespace isolated with bubblewrap, a read-only Python environment and input files, a private temporary directory, resource limits and no external network. Standard output must contain a finite JSON result. A reviewer reads the code, checks and a bounded output sample. Failed execution or review can lead to revision.
- A presentation-only revision can reuse the exact prior values if the planner requests reuse and the source file metadata including hashes matches. The analysis reviewer checks reused results too. A new filter can instead trigger fresh computation. Each result records a parent ID, a digest of the complete serialized result payload, and the reuse decision.
- The visualizer generates JavaScript against a generic interface with root, data, dimensions, D3 and Observable Plot. There is no chart-type routing table. A sandboxed iframe loads bundled libraries and data. Chromium checks a rendering for execution errors, invalid coordinates, clipped labels, likely text overlaps, covered labels and pointer reachability. Sampling can miss occlusion or flag deliberate overlaps. An automated pass still needs human inspection. A model reviews the screenshot and may request repairs. Only a passing result becomes a completed card. `repair.py RUN_ID` repeats browser checks and can incur charges if a failure requires regeneration.
- `app.py` serves the React application, submits work to a bounded local queue and exposes selected artifacts. The optional curator retrieves candidate titles from the active collection, suggests a hypothesis and can propose a question. It currently expects works.csv with work_id and title for paper discovery. Other CSV analysis uses the generic path.

## Data provenance

The [OpenAlex](https://openalex.org/) CC0 snapshot includes 300 highly cited works citing W2913773162, 864 directed references with both endpoints in the sample, and 1,318 author–work pairs. Two works lack usable author IDs. The seed is excluded. Team size counts distinct author IDs present in the returned records and can be underestimated. This selection overrepresents highly cited work. It cannot support population-wide conclusions. See [source metadata](sample/source.json) and the optional refresh script `dataset.py`. Refreshing may change rankings and break snapshot-specific tests.

The second evaluation uses the other project's [SciSciNet v2](https://northwestern-cssi.github.io/sciscinet/) aggregates. It contains 610 year-by-size cells for non-retracted articles, 1954–2014, with 1–10 authors, positive citations and references, and a finite disruption score in [−1, 1]. Each cell carries its count and sums.

## Evaluation

```bash
python -m pytest -q tests
# With the server running and replayed examples loaded
python tests/browser.py
python tests/history.py /tmp/traceleaf-history
python tests/canvas_tools.py
python tests/interaction.py
# Isolated fictional PDF and stubbed reading reply, never used for analysis
python tests/traceleaf.py /tmp/traceleaf-reading
# Requires optional reading copies
python tests/studio.py
```

The [offline results](evaluation/offline-checks.txt) include eight archived Python and JavaScript pairs executed again, starting from CSV. The [controlled test](tests/test_generalization.py) uses scripted model responses for an unrelated schema, API lookup, failed execution, retry and invalidation when source data changes. That test checks the harness. The [recorded trend question](examples/399fe2537f51/request.json) leaves the choice of representation open. Compare it with the [plan](examples/399fe2537f51/plan.json) and [code](examples/399fe2537f51/view.js). An [earlier connection failure](evaluation/open-question/events.jsonl) is retained alongside the [successful retry](evaluation/hci/85390b73ba2a/request.json).

The following checks use live models and incur charges. Prompts for evaluation live in tests and recorded artifacts. Application logic does not select a visualization from these cases.

```bash
python tests/live.py trend
python tests/live.py network --include-followup
python tests/live.py other
python tests/live.py fixation
python tests/invite.py
python tests/invite.py --free
```

| Recorded input and evidence | What was checked |
|---|---|
| [Annual trend](examples/399fe2537f51/preview.png) | Eight annual medians. Hover includes valid and missing counts. |
| [Force](examples/42f5db75cfcc/preview.png) and [bundling](examples/74da761a4571/preview.png) | Identical payload, 60 nodes, 418 directed edges, 85 cross-field links. A force layout supports dragging and local neighborhoods. A radial hierarchy places related leaves together and groups shared routes. Direction appears on hover. |
| [Area request](examples/bfe5690aceb8/preview.png) and [filtered follow-up](examples/9f26e664f8be/preview.png) | Review and article medians of 130 and 39 citations change to 130 and 41 for 2020–2023. Sample sizes fall from 15 and 261 to 7 and 173. |
| [Field hierarchy](examples/e47280579300/preview.png) | All 300 works partition into 13 fields and 34 subfield tiles. |
| [New dataset and heatmap](evaluation/bb5db7e29d17/preview.png) | Five complete decades by ten sizes. All 50 means checked as total disruption divided by total paper count. |
| [Open HCI question](evaluation/hci/85390b73ba2a/request.json) and [title search](evaluation/hci/6bb9849c78f9/view.js) | All 18 records and both correlations checked independently. The follow-up keeps the same result digest. A separate [repair](examples/f262416f6712/events.jsonl) fixes occluded ticks in the original view. |
| [Similarity question](evaluation/3c50a843543d/request.json), [lookup](evaluation/3c50a843543d/lookup.json) and [repaired view](evaluation/a4692ae9dfbf/preview.png) | The agent chose Ward ordering on five unscaled decade means and a D3 heatmap. Adjacent distances determine heuristic groups. Offline tests recompute all 50 weighted means and counts and 10 nearest neighbors, reproduce the old caption collision and check all 50 hover values and clicks. |

The original similarity view passed on its fourth attempt but a caption covered part of the last row. After the checker changed, a separate [repair run](evaluation/a4692ae9dfbf/events.jsonl) preserved the numerical output and corrected the layout. Secondary profile text may be abbreviated. Inspect individual cells for the values shown to six decimals. Additional evaluation runs stay outside the default gallery.

Review the [optional curator run](evaluation/free/events.jsonl) and its [intermediate output](evaluation/free/values.json). A separate [unsuccessful run](evaluation/analysis-revision/events.jsonl) records Python revisions, a denominator correction and three rejected JavaScript attempts. Its intermediate treatment of missing team sizes as zeros is unsuitable for the final comparison. The completed annual trend excludes missing sizes.

The [initial rendering](evaluation/repair/events.jsonl) passed a still-image review but a transparent layer blocked pointer input. A stricter browser check reproduced that defect. The [repair trace](examples/74da761a4571/events.jsonl) and [revised source](examples/74da761a4571/view.js) document the model's correction. The recorded repair inherits the original question, analysis and parent. Its cost field covers the repair only. The geometry and color checks in tests target that archived implementation specifically. They are outside the live generation path. Readability is a qualitative comparison, with no user study.

## Boundaries

Single-user prototype. Bind only to loopback. Do not publish the development server. See [private trial setup](PRIVATE_TRIAL.md) for the separate authenticated configuration and its outstanding deployment checks. The API sees questions, explicitly shared context, data excerpts, generated code, selected result profiles, and chart previews. Run artifacts are stored locally in plain text. The browser restrictions and process isolation are defense in depth. Generated code and model reviews can still have semantic errors or consume resources. Use small public datasets, inspect results and verify important claims independently. The collection search is local, data discovery is limited to the configured directory, and external literature search, multi-user editing and persistent worker queues are outside this version.

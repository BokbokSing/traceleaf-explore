# Sharing TraceLeaf

The [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) build hosts interactive recordings. The invitation service runs on a Linux or WSL computer while a reviewer is online. Both use the same frontend. The build and rehearsal commands work locally. Only the explicit `share` command starts a tunnel.

## Public archive

Use the Python environment and Node dependencies in [Run locally](README.md#run-locally). Run these commands from `explore`. Choose fresh output paths outside the repository.

```bash
python deploy/build_demo.py ../preview/traceleaf --zip ../TraceLeaf-Pages.zip
python -m http.server 4196 --bind 127.0.0.1 --directory ../preview
```

Keep `../preview` dedicated to this preview. In another terminal with the same environment, run the browser test.

```bash
python tests/pages_browser.py http://127.0.0.1:4196/traceleaf/
```

The exporter verifies `deploy/replay_manifest.json` and the recorded sample tables. It restricts the build to reviewed examples and the two bundled sample collections. Every file in a deployed archive is public, including questions, titles, author metadata, model IDs, recorded events, intermediate values and generated code. The archive contains no reading-copy PDFs or live service. Review the complete output before publishing. Publish only the contents of the new site directory with `index.html` and `.nojekyll` at the publishing root. Keep the source repository and private service separate. See [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Select a recorded analysis and use **Inspect** to interact. The clock opens the recorded steps. Braces open the generated code. **Figure Studio** exports SVG for vector charts. Follow-up examples can open their parent view. Layout changes stay in browser storage on the site origin. Use non-sensitive content on a public site.

## Invitation rehearsal

```bash
python deploy/local_trial.py check --browser
```

This creates a temporary installation, runs an isolated calculation and Chromium validation, checks authentication and runs a local HTTPS browser rehearsal. It omits personal runs, reading-copy PDFs and inherited model credentials. The test uses synthetic billing states. It makes no claim about external connectivity or model access.

## Host setup

Install the [official Linux ngrok agent](https://ngrok.com/downloads/linux) at `~/.local/share/traceleaf/bin/ngrok`. From a private terminal run `python deploy/setup_tunnel.py` and paste only the ngrok Authtoken at its hidden prompt. The helper checks syntax and stores `~/.config/traceleaf/ngrok.yml` with owner-only access. It does not test the account or expose a port.

When the reviewer and host have agreed on the trial window, use the exact assigned ngrok dev domain without a scheme or path. Choose a new, private directory outside all repositories. Set `TRIAL_HOST` to the hostname and `TRIAL_END` to an absolute ISO 8601 time with UTC offset.

```bash
trial="$HOME/.local/state/traceleaf-invitations/reviewer-01"
python deploy/configure.py --host "$TRIAL_HOST" --until "$TRIAL_END" --directory "$trial"
```

This creates a local password and expiry. The following command **opens an external endpoint** for the invitation. Run only after explicit approval.

```bash
python deploy/local_trial.py share "$trial"
```

The default is replay-only. For approved live use, provision a dedicated model credential in `$trial/api_key` with mode `0600` before explicitly adding `--live`. Confirm service availability and data-sharing terms first. Never send service keys to a reviewer. Only share the HTTPS address, username `reviewer` and the password from `$trial/access` via a separate channel. No credentials belong in URLs, shell history, screenshots or repositories.

The launcher builds a temporary copy and binds an ephemeral loopback port. Authentication, host, expiry and ledger checks run before forwarding. It never forwards the development port. The trial has its own application state, but runs under the host's OS account. Restrict use to a trusted reviewer. A password can be forwarded. Local inspection is disabled. Traffic passes through ngrok, which terminates HTTPS. Do not use sensitive data. See [ngrok HTTP endpoints](https://ngrok.com/docs/gateway/endpoints/http) and [free plan limits](https://ngrok.com/docs/pricing-limits/free-plan-limits).

Verify from a separate network with and without the password before sharing. Check for a possible ngrok browser warning. Use **Ctrl+C** to close the endpoint early. Keep the computer awake and online throughout the agreed period. Expiration blocks new access. Already downloaded files, browser state and retained trial data are separate. The same invitation directory preserves uploads, history and the estimated $20 ledger on restart. A new directory creates a separate allowance. Reconcile actual provider usage before reissuing. Review retention and revoke the dedicated credential when finished.

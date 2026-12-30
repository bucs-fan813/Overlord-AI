# Release gate — v0.1.0

- Locate the operational integrated source, not the Lovable prototype. Preserve and verify existing working flows before modifying.
- Separate host configuration from application. Provide a minimal tested portable launch method with pinned dependencies, example config, private defaults and health/status guidance.
- Validate clean install in a separate test environment, preferably Linux container; explicitly list unsupported/untested routes.
- Smoke-test login/lock, state, available engine/model discovery, language, image, gallery, job history, cancellation, failure behavior and restart persistence. No live infrastructure changes required.
- Record actual commands, dependencies, model sources and results in README/install docs. Include synthetic/demo screenshots only; redact all host/private information.
- Exclude credentials, keys, .env, actual configs, private addresses, inventory, personal conversations/prompts/output, logs, model weights, generated artifacts, databases and backups. Audit staged contents and existing history before pushing. No secret values in report.
- Review dependency and model terms; do not choose a license without owner's approval.
- Create a NEW PRIVATE GitHub repository named Overlord-AI under the authorized account. Verify visibility before push. No Pages, public release, public deployment or collaborator grants.
- Commit intended source/docs/artwork and clean config only. Push verified commit to new repo; tag v0.1.0 only after tests succeed. Verify remote commit SHA and tag. Report any blockers, skipped tests and exact setup commands. Never substitute mock code for working application.

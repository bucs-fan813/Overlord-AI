# Overwatch Studio

**Your hardware. Your models. Your workspace.**

Overwatch Studio is a private, self-hosted creative AI workstation. The Overlord-AI repository contains the application and portable deployment configuration, not anyone's personal infrastructure configuration.

## v0.1 scope
- Local language inference with a compatible registered model and worker.
- Local image generation, gallery and job history.
- Model, worker, job and system management from secondary navigation.
- Browser-based workspace; the control plane and worker can share a host or run separately.

The initial implementation was demonstrated with Qwen3 4B and SD Turbo. These are examples, not prerequisites or performance guarantees. The original v0.1 chat submits independent prompts; conversation history is not automatically passed to the model. Video, image editing, comprehensive telemetry and cross-model benchmarking are planned rather than promised.

## Install
See the [one-line installers for Windows, WSL, Linux and macOS](docs/INSTALL.md). To try changes before they merge, [test a branch](docs/INSTALL.md#test-a-branch). The optional Compose build is untested. The UI requires an administrator key by default. See [temporary key-free access](docs/INSTALL.md#temporary-key-free-access) for local trials. Inference requires separately installed engines and weights.

## Architecture
See [Architecture](docs/ARCHITECTURE.md). Models and inference engines are replaceable through adapters and capability registration; the UI uses an existing same-origin API. Runtime data and credentials are not part of this repository.

## Learning roadmap
Capture prompt and completion token counts, queue time, model load time, time to first token, generation time, throughput, peak resources and error causes. Add reproducible comparison runs and real multi-turn conversation context in later releases. No telemetry values are invented when an engine cannot report them.

## Status
v0.1.0. See [validation and limitations](docs/INSTALL.md#validation). Keep the control plane private. Engine and model terms apply separately.

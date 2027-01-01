# ![Overwatch Studio](docs/images/overwatch-studio.png)

<p align="center"><strong>Your hardware. Your models. Your workspace.</strong></p>

<p align="center">
  <a href="docs/INSTALL.md"><strong>Install Studio</strong></a> &nbsp; / &nbsp;
  <a href="docs/INSTALL-REFERENCE.md#compare-local-model-capacity">Check hardware</a> &nbsp; / &nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp; / &nbsp;
  <a href="docs/ORCHESTRATION.md">Orchestration</a> &nbsp; / &nbsp;
  <a href="docs/INSTALL-REFERENCE.md#validation">Known limitations</a>
</p>

Overwatch Studio is a self-hosted workspace for writing and making images with local AI models. Draft a scene, turn it into an image, and revisit the result in your gallery, all from one browser tab.

## Quick start

Run one command as your regular user to install and start Studio.

**Linux (Ubuntu or Debian) · Bash**

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh)
```

**Windows · PowerShell**

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 -ErrorAction Stop | iex; Install-Overlord
```

Leave the terminal open and go to [Overwatch Studio](http://127.0.0.1:8870/). Open the key file shown in the terminal and paste its contents into Studio to sign in.

[Set up your first model](docs/INSTALL.md#use-a-model) · [Other installation options](docs/INSTALL-REFERENCE.md#installer-options)

## Inside the workspace

![Studio’s Chat workspace with a prompt box, creative workflows, and navigation for images, models, and jobs](docs/images/workspace.png)

*Fresh workspace in temporary key-free mode.*

| Workspace | What you can do |
| --- | --- |
| **Chat** | Ask a question or draft a scene. Each prompt stands alone, so include any context you want the model to use. |
| **Images** | Generate an image locally, browse your gallery, and review past jobs. |
| **Controls** | Manage models and workers, check the job queue, and inspect system status. |

The first demo used **Qwen3 4B** for text and **SD Turbo** for images. You can use other compatible models. Performance depends on your hardware and engine. Each engine and model has its own license terms.

## How a prompt runs

![The browser sends a prompt to the API. The scheduler selects a compatible worker, which runs the engine and model.](docs/images/inference.svg)

Start with everything on one machine, or run the worker on a separate computer. The scheduler matches each job to a worker that supports it. Adapters let you change inference engines without changing the browser interface.

The repository includes the app and portable deployment configuration. Your runtime data and credentials stay outside the repository. [Explore the architecture](docs/ARCHITECTURE.md).

## Architecture milestone snapshot — January 1, 2027

This comparison preserves the baseline and desired architecture at the initial observability assessment (baseline commit `3b06fdb`). It is an historical roadmap snapshot, not a claim that planned capabilities are implemented. Future milestones can add their own snapshots without rewriting this one.

### Current architecture — working baseline

```mermaid
flowchart TB
    A["Overwatch Studio<br/>Chat · Images · Jobs · Controls"] --> B["Authenticated API"]
    B --> C["Provider router & scheduler"]
    C --> D["Magnitude"]
    C --> E["llama.cpp"]
    C --> F["Stable Diffusion"]
    D --> G["SQLite jobs & generated assets"]
    E --> G
    F --> G
```

### Desired architecture — roadmap

```mermaid
flowchart TB
    A["Overwatch Studio<br/>Chat · Images · Video · Projects · Lab"] --> B["Context & memory"]
    A --> C["Workflow orchestration"]
    A --> D["Diagnostics"]
    B --> E["Overlord inference router<br/>Capability discovery · Model selection · Job scheduling"]
    C --> E
    D --> E
    E --> F["Local inference<br/>CPU / GPU"]
    E --> G["Remote inference<br/>Private workers"]
    E --> H["Commercial APIs<br/>Opt-in only"]
    F --> I["Persistent observability layer<br/>Run history · Resource telemetry · Model analytics · Benchmark results"]
    G --> I
    H --> I
    I --> J["Overwatch Lab<br/>Compare · Diagnose · Benchmark · Optimize"]
```

| Milestone | Status at this snapshot |
| --- | --- |
| Portable local workspace and inference | Working baseline |
| Capability-aware routing and optional Magnitude | Working baseline |
| Persistent observability, Lab and per-run inspector | Planned |
| Real-time diagnostics | Planned |
| Conversation context, additional creative tools and cross-provider benchmarks | Planned |

## On the roadmap

- **Conversation history** — carry context across prompts.
- **Creative tools** — edit images and generate video.
- **Performance comparisons** — repeat runs across models and compare queue time, model loading, time to first token, generation speed, token counts, peak resource use, and errors. Leave unavailable measurements blank.

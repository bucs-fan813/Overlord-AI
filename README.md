# ![Overwatch Studio](docs/images/overwatch-studio.png)

<p align="center"><strong>Your hardware. Your models. Your workspace.</strong></p>

<p align="center">
  <a href="docs/INSTALL.md"><strong>Install Studio</strong></a> &nbsp; / &nbsp;
  <a href="docs/INSTALL.md#test-a-branch">Test a branch</a> &nbsp; / &nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp; / &nbsp;
  <a href="docs/INSTALL.md#validation">Known limitations</a>
</p>

Overwatch Studio is a self-hosted workspace for writing and making images with local AI models. Draft a scene, turn it into an image, and revisit the result in your gallery, all from one browser tab.

## Launch Studio

Choose your one-line installer for [Windows or WSL](docs/INSTALL.md#windows), [Linux](docs/INSTALL.md#linux), or [macOS](docs/INSTALL.md#macos). Then [verify your first run](docs/INSTALL.md#verify-the-first-run).

**Bring your own models.** To generate text or images, install an inference engine and model weights separately and register a compatible worker. [Try CPU inference](docs/INSTALL.md#optional-cpu-inference) to get started. The optional Compose build is untested.

> [!IMPORTANT]
> Keep Studio private. By default, you need an administrator key to sign in. For a [local trial without a key](docs/INSTALL.md#temporary-key-free-access), anyone who can reach the local port gets administrator access.

## Inside the workspace

![Studio’s Chat workspace with a prompt box, creative workflows, and navigation for images, models, and jobs](docs/images/workspace.png)

*Fresh workspace in temporary key-free mode.*

| In v0.1.0 | What you can do |
| --- | --- |
| **Chat** | Ask a question or draft a scene. Each prompt stands alone, so include any context you want the model to use. |
| **Images** | Generate an image locally, browse your gallery, and review past jobs. |
| **Controls** | Manage models and workers, check the job queue, and inspect system status. |

The first demo used **Qwen3 4B** for text and **SD Turbo** for images. You can use other compatible models. Performance depends on your hardware and engine. Each engine and model has its own license terms.

## How a prompt runs

![The browser sends a prompt to the API. The scheduler selects a compatible worker, which runs the engine and model.](docs/images/inference.svg)

Start with everything on one machine, or run the worker on a separate computer. The scheduler matches each job to a worker that supports it. Adapters let you change inference engines without changing the browser interface.

The repository includes the app and portable deployment configuration. Your runtime data and credentials stay outside the repository. [Explore the architecture](docs/ARCHITECTURE.md).

## On the roadmap

- **Conversation history** — carry context across prompts.
- **Creative tools** — edit images and generate video.
- **Performance comparisons** — repeat runs across models and compare queue time, model loading, time to first token, generation speed, token counts, peak resource use, and errors. Leave unavailable measurements blank.

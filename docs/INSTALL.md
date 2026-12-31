# Install Overwatch Studio

Choose one command for your computer. Each command sets up Studio in your home folder, runs the tests and starts the server. Repeat the same command to resume setup or start Studio again. For inference, [connect Magnitude](#local-chat-with-magnitude) or [install a CPU engine and model](#optional-cpu-inference).

The public installer requires no GitHub account or token. Review [install.sh](../install.sh) or [install.ps1](../install.ps1) before running remote code. The standard commands fetch the published installers from `main`. For an unmerged change, [test its branch](#test-a-branch) or run the scripts from a trusted checkout of that branch.

## Compare local model capacity

Run `--detect` on the machine you want to measure. It ignores all other options, including installation, update and launch flags. It never opens SSH connections, starts a service, installs software or downloads models. PowerShell checks Windows. Run Bash inside WSL for a separate WSL assessment.

From a checkout on Windows:

```powershell
Get-Content -Raw .\install.ps1 | Invoke-Expression
Install-Overlord --detect
```

From a Bash checkout:

```bash
bash install.sh --detect
```

Example output:

```text
🧠 32 GB memory // 💾 406 GB free disk // ⭐ 4.48 (Verified)
```

- **Estimated** works before you install Magnitude. It reads system memory and free space on the home drive, then checks 15 bundled Magnitude 0.3.60 profiles. It also runs when the service is stopped or still assessing models. Bash needs standard system tools, including awk, but no Python for this mode.
- **Verified** means the local Magnitude CLI returned a complete assessment and recommendations. Bash uses Python 3 to parse these. Speed is still a prediction, not a benchmark. The disk value comes from the model storage volume.
- **Error** means the system resources could not be read. A zero score with another label means no eligible models were found in that assessment.

Compare hosts using the **same mode**. Memory uses binary units and disk uses decimal GB, matching the desktop display. WSL reports guest capacity and virtual free disk space, which can exceed physical space. Linux estimates respect visible cgroup v2 memory limits. Neither mode changes the machine or contacts another host for hardware checks.

### How the score works

This is an Overlord score. Offline estimates allow one of each bundled model at its reference settings if the storage and memory requirements fit. They count the model as resident if RAM also covers any streamed weights, and SSD-streamed otherwise. They award no speed points and make no predictions about GPU placement or RAM streaming. The maximum offline score is 5.75. This is a capacity screen, not a guarantee that an engine supports the device.

Verified mode uses Magnitude's hardware report, recommended variants and installed models. Compare results with the same Magnitude version and settings. Each model is considered individually, without assuming simultaneous loading.

- Memory contributes up to 1 point at 64 GiB. Free model storage contributes up to 1 point at 512 GB.
- Only models assessed as fitting count. A new download must fit in free space. Already installed files need no second copy. A base model counts once, preferring its recommended variant.
- Each of the best 20 distinct models contributes up to 0.25 points for coverage and 0.15 for speed. Speed scales linearly to 30 estimated tokens per second, using the sample nearest 25,000 context tokens. Empty slots contribute zero, so extra slow options cannot lower the score.
- Multiply each model's contribution by 1 for fully resident weights, 0.70 for RAM streaming or 0.35 for SSD streaming. Disk streaming takes precedence. An SSD lookup table alone is not streaming.
- Scores round to two decimals. A nonempty result stays between 0.01 and 9.99 unless every ID in the completed local assessment can be accounted for and runs fully resident. That earns 10.00. The CLI often exposes only a subset, so a perfect shortlist alone cannot establish a perfect score. This check covers the local catalog, not every file on Hugging Face.

### Run detection from main

Only the script download requires GitHub access. You can also use the checkout commands above.

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 -ErrorAction Stop | iex; Install-Overlord --detect
```

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh) --detect
```

## Test a branch

For contributors testing an open pull request, use the name of a trusted branch in this repository. These examples use the same branch for the installer and checkout. They keep preview files and data separate from a standard installation.

In PowerShell for Ubuntu on WSL, supply absolute Linux paths for the selected Ubuntu account.

```powershell
$b = Read-Host 'Branch to test'
$preview = Read-Host 'Absolute Linux path for a new preview checkout'
irm "https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/$b/install.ps1?$(Get-Random)" -ErrorAction Stop | iex
Install-Overlord --engine=wsl --branch=$b --install-dir="$preview" --data-dir="$preview-data" --port=8870 --test --start
```

In Bash on Linux, WSL or macOS:

```bash
read -r -p 'Branch to test: ' b
preview="$HOME/Overlord-AI-preview"
bash <(curl -fsSL "https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/$b/install.sh") --branch="$b" --install-dir="$preview" --data-dir="$preview-data" --port=8870 --test --start
```

Open http://127.0.0.1:8870/ after startup. Repeat the same branch and paths on later runs. To test another branch, choose a new preview path. To check hardware only, use the branch URL with `--detect` as the sole installer argument.

## Move a preview installation to main

After the pull request merges, use the commands for your operating system below. A squash merge gives the changes a new commit on `main`. The installer never switches branches in an existing checkout, and `--update` only fast-forwards the selected branch.

1. Stop the preview and [back up its data and keys](#rollback). Keep the preview checkout until you have verified the new installation.
2. Use the standard installer without `--branch`. If the preview occupies the default installation directory, choose a fresh absolute `--install-dir` for `main`.
3. To keep your projects and keys, supply the previous `--data-dir` and `--port` with `--start` on the same operating system. Only one instance should use that data directory at a time.
4. [Verify the first run](#verify-the-first-run) at your selected port. Repeat your chosen paths when updating or restarting.

## Windows

Open **PowerShell** as your regular user. Both options install Visual Studio Code if missing. Approve the Windows prompts for missing software. If `winget` is unavailable, install [App Installer](https://learn.microsoft.com/en-us/windows/package-manager/winget/) from Microsoft Store.

**WSL 2 with Ubuntu** (default)

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 | iex; Install-Overlord --engine=wsl --test --start
```

If Ubuntu is missing, the installer requests administrator access to [install WSL and Ubuntu](https://learn.microsoft.com/en-us/windows/wsl/install). Restart if prompted, open Ubuntu, create your Linux username and password, then run the same command again. The installer uses Ubuntu's home folder and adds the VS Code WSL extension.

<details>
<summary>Check or install WSL manually</summary>

Run `wsl -d Ubuntu -- id -un` in PowerShell. If you already use root in WSL, pass `--wsl-user=root` explicitly. This runs the installer, dependency scripts and Studio with root privileges. Only use trusted branches. No account is created and the WSL default stays unchanged. To use a regular Ubuntu account, pass its name instead.

If you have no regular Ubuntu account, add `--wsl-user=studio --create-wsl-user` to the PowerShell command. This creates the account and home directory once, with no password or sudo privileges. Subsequent runs reuse the account. If prerequisites are missing, install the [Linux packages](#linux) as root first. Open that account's shell with `wsl -d Ubuntu -u studio --cd ~`.

In administrator PowerShell, run `wsl --install -d Ubuntu` if Ubuntu is missing. After restarting, run `wsl -d Ubuntu` and finish creating your account. In a second PowerShell window, check that `wsl --list --verbose` shows version 2. If it shows version 1, back up your Linux files, close Ubuntu and run `wsl --set-version Ubuntu 2`.

</details>

**Native Windows**

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 | iex; Install-Overlord --engine=windows --test --start
```

This option skips WSL entirely. It uses Windows Git, uv, Python and Node.js. NuGet isn't required.

## Linux

Run in Bash on Ubuntu or Debian as a regular user. You need curl to download the installer. If it's missing, run `sudo apt update && sudo apt install -y curl ca-certificates`. The installer uses `sudo` only for missing system packages.

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh) --engine=linux --test --start
```

If you're already in Ubuntu on WSL, you can use this command with `--engine=wsl`.

<details>
<summary>Install Linux prerequisites manually</summary>

```bash
sudo apt update
sudo apt install -y bash ca-certificates curl git openssh-client python3 python3-venv python3-pip coreutils tar gzip xz-utils unzip nano
```

The installer creates a project-specific Python environment. From the installation folder, run `source .venv/bin/activate` and `python -m pip --version` to check it. On Debian without sudo, run the APT commands as root without `sudo`, then return to your regular account.

</details>

## macOS

Run this command in Terminal. If Apple prompts you to install Command Line Tools, finish that installation and run the command again. Studio runs directly on macOS. This path hasn't been tested on a Mac.

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh) --engine=mac --test --start
```

## Temporary key-free access

Studio asks for an administrator key by default. For a trusted, single-user computer, add `--no-login` to an installer command with `--start`, or run `.venv/bin/python -m app --no-login` from the project folder. Keep any custom data directory and port settings. Stop an existing instance before changing modes.

The workspace and Controls open automatically and display **Login off**. Anyone who can reach this local port has administrator access. Use only `127.0.0.1` on your own machine. Avoid shared computers, tunnels and reverse proxies.

To restore the login prompt, stop Studio and repeat the same command without `--no-login`. The original administrator key stays in place. Each key-free launch uses a new temporary session that expires when the process stops.

## Verify the first run

1. Leave the server running. Open [Overwatch Studio](http://127.0.0.1:8770/).
2. Open the key file printed by the installer in a trusted editor. Copy the key into the unlock prompt. Keep it private.
3. Open [Controls](http://127.0.0.1:8770/#control) in a separate tab. Unlock it with the same key. Under **Workers**, check that the local worker shows **Online**. Empty model lists are expected before inference setup.
4. Lock each tab when finished. Press Ctrl+C in the original terminal to stop Studio.

| Environment | Open the key in a second terminal | Restart Studio |
| --- | --- | --- |
| Windows PowerShell | `notepad "$HOME\.overwatch-studio\keys\admin"` | `cd "$HOME\Overlord-AI"; .\.venv\Scripts\python.exe -E -m app` |
| WSL, Linux or macOS | `vi "$HOME/.overwatch-studio/keys/admin"` (type `:q` and press Enter to exit) | `cd "$HOME/Overlord-AI" && .venv/bin/python -m app` |

For WSL, run these commands in Ubuntu. Leave Studio on `127.0.0.1`. It has no built-in TLS or separation between users.

## Installer options

Defaults match this Bash example. Replace the paths or port to customize your installation.

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh) --install-dir="$HOME/Overlord-AI" --data-dir="$HOME/.overwatch-studio" --port=8770 --test --start
```

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 | iex; Install-Overlord --engine=windows --install-dir="$HOME\Overlord-AI" --data-dir="$HOME\.overwatch-studio" --port=8770 --test --start
```

| Option | Effect |
| --- | --- |
| `--detect` | [Report local model capacity](#compare-local-model-capacity) and exit. All other options are ignored. |
| `--engine` | Select `linux`, `mac`, `wsl` or `windows`. Bash detects its host. Windows PowerShell defaults to WSL. |
| `--branch=NAME` | Select a Git branch for setup and updates. Defaults to `main`. Incompatible with `--local`. |
| `--wsl-user=NAME` | Select an existing Ubuntu account in PowerShell. WSL Bash also accepts explicit `--wsl-user=root`. |
| `--create-wsl-user` | Create the named Ubuntu user only when missing. Requires a non-root `--wsl-user=NAME`. |
| `--install-dir` | Choose a new folder or reuse a checkout on the selected branch. Keep `.tools` and `.venv` in place. |
| `--data-dir` | Store keys and data outside the checkout. Requires `--start`. |
| `--port` | Choose a port from 1 to 65535. Requires `--start`. |
| `--test` | Run frontend and Python tests before launch. |
| `--no-login` | Skip both key prompts on loopback for this launch only. Requires `--start`. |
| `--start` | Start Studio or report that it is already running on the requested port. |
| `--dry-run` | Show the plan without installing, updating or starting Studio. |
| `--update` | Fast-forward the selected branch in a clean checkout. Stop Studio first. |
| `--repair` | Reinstall dependencies and rebuild the interface. Stop Studio first. |
| `--rebuild` | Rebuild the interface even if the inputs are unchanged. |
| `--local` | Use trusted source files already in the selected directory. Skip Git. Incompatible with `--update`. |

Use absolute paths for the selected environment. For WSL from PowerShell, omit both paths or specify Linux paths such as `/home/alex/Studio`. PowerShell expands `$HOME` to your Windows profile. For later launches, restore any custom `STUDIO_DATA` and `STUDIO_PORT` settings.

### Test alongside an existing installation

Use a separate folder, data directory and port. For example, run this in Windows PowerShell after extracting a trusted preview into `$HOME\Studio-Trial`.

```powershell
Get-Content -Raw "$HOME\Studio-Trial\install.ps1" | Invoke-Expression
Install-Overlord --engine=windows --local --install-dir="$HOME\Studio-Trial" --data-dir="$HOME\.studio-trial" --port=8870 --test --start --dry-run
```

Remove `--dry-run` to install. Open http://127.0.0.1:8870/ and use the key in `$HOME\.studio-trial\keys\admin`. Repeat the same command, including the data directory and port, to restart this preview. A plain `python -m app` uses the default data directory unless you set overrides.

### What happens on a retry

The installer leaves source files alone unless you request `--update`. It reuses compatible runtimes and compares the frontend inputs and outputs with the last successful build. A missing or changed bundle triggers a rebuild. Explicit tests run every time. An interrupted setup can resume after the checkout completes. Use `--repair` if a dependency is damaged.

Installer launches use loopback and the requested data directory. They ignore inherited Studio overrides, including custom key and configuration paths. Start manually to use an existing custom configuration. Never share a data directory with an older build, a different operating system or a network-mounted instance. A real restart marks interrupted jobs as failed. Starting a second copy with the same data directory and port leaves the running instance alone.

## Private installation

If access to this repository is restricted, obtain the installer files from a trusted checkout that includes these changes. Both installers try anonymous HTTPS first and use GitHub SSH access if that fails. Set up SSH in the environment that runs Git. No token parameter is needed.

<details>
<summary>Set up a GitHub SSH key in Bash</summary>

Generate a [GitHub SSH key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent) on the machine that runs Git. Use a passphrase. If the key already exists, decline the overwrite prompt and use the existing key only if it belongs to you.

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
ssh-keygen -t ed25519 -C "Overlord-AI" -f "$HOME/.ssh/id_ed25519"
eval "$(ssh-agent -s)"
ssh-add "$HOME/.ssh/id_ed25519"
cat "$HOME/.ssh/id_ed25519.pub"
```

1. Copy the entire public line beginning with `ssh-ed25519`. Keep the file without `.pub` private.
2. Sign in to the GitHub account with repository access. Open [New SSH key](https://github.com/settings/ssh/new), enter a device name, choose **Authentication Key**, paste the public line and select **Add SSH key**.
3. Test the connection. Before accepting a new host, compare its fingerprint with [GitHub's published fingerprints](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints).

   ```bash
   ssh -T git@github.com
   ```

4. Check that GitHub greets you by name. The [no shell access message and exit code 1](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/testing-your-ssh-connection) are expected. Check repository access next. Look for `refs/heads/main`.

   ```bash
   git ls-remote --exit-code git@github.com:bucs-fan813/Overlord-AI.git refs/heads/main
   ```

</details>

For native Windows, follow [GitHub's Windows SSH setup](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/generating-a-new-ssh-key-and-adding-it-to-the-ssh-agent?platform=windows). Run one of these commands from the checkout root. Choose a new destination.

```bash
bash install.sh --install-dir="$HOME/Studio" --test --start
```

```powershell
. .\install.ps1; Install-Overlord --engine=windows --install-dir="$HOME\Studio" --test --start
```

For WSL, run the Bash command inside Ubuntu or use `. .\install.ps1; Install-Overlord --engine=wsl --test --start` in PowerShell. Both scripts default to `main`. The original v0.1.0 tag only supports Linux.

## Optional configuration

Run the remaining Bash examples from the project folder on Linux or macOS. You can use `.venv/bin/python` directly without activating the environment.

To try a second instance, run this command in a fresh shell with no Studio overrides. The settings apply only to this command.

```bash
STUDIO_DATA="$HOME/.overwatch-studio-test" STUDIO_PORT=8771 .venv/bin/python -m app
```

Open http://127.0.0.1:8771/ and use the key in `$HOME/.overwatch-studio-test/keys/admin`. If you use an SSH tunnel, forward port 8771 too.

| Variable | Default and behavior |
| --- | --- |
| STUDIO_DATA | `$HOME/.overwatch-studio` holds studio.db, models, assets, archives and keys. Use a new private directory per instance. |
| STUDIO_PORT | 8770, overrides the platform port |
| STUDIO_BIND | 127.0.0.1 for native use. Keep access local or use a private SSH tunnel. |
| STUDIO_CONFIG | Absolute path to a private copy of config/platform.json. Relative data paths resolve under STUDIO_DATA. Set worker ID before first startup, since the registry persists in SQLite. |
| STUDIO_KEYS | Defaults to `$STUDIO_DATA/keys`. Relative paths resolve under `STUDIO_DATA`. An existing admin file must contain at least 32 random ASCII characters. |

Use a separate data directory and admin key for each instance. Each local worker runs one job at a time. Remote workers require dedicated loopback SSH tunnels and paired worker secrets.

## Local chat with Magnitude

1. Install [Magnitude Desktop or the CLI](https://github.com/magnitudedev/magnitude#get-started) in the same environment as Studio. For native Windows use the Windows build. For WSL use the Linux CLI inside the same distribution. Restart Studio after adding the CLI to PATH.
2. Open **Models** or the setup panel in a new chat. Choose **Start and connect** if Studio sees the CLI. If you already opened Desktop or started `magnitude serve`, choose **Connect Magnitude**. Studio uses only `127.0.0.1:10100`. Keep both programs in the same network namespace.
3. Choose **Manage models in Magnitude** for recommendations and downloads. Check license terms, disk space on Magnitude’s storage drive and download size. Download one chat model there. The CLI alternative is `magnitude models recommend` followed by `magnitude models pull MODEL_ID` using the exact ID. Recommendations and downloads may require internet access.
4. In Studio, choose the model under **Default for Chat** and select **Open Chat**. For a test greeting, expand **Connection settings and diagnostics** and select **Test** followed by the model name. The first request may take longer while Magnitude loads the model.

Studio remembers the connection in its data directory. If the service stops, restart it and select **Refresh**. **Disconnect** removes the integration without deleting model files. A CLI service started by Studio stops when Studio exits normally. Desktop and independently started services stay open.

**Auto** picks the first available Magnitude model, then falls back to an active compatible model such as llama.cpp when Magnitude is unavailable. You can select a specific default instead. Failed requests are never replayed automatically. Magnitude manages its own model files, hardware placement and memory. Studio records the API model ID, not a verified checksum of the weights. Images still require a separate engine.

See the [local API](https://docs.magnitude.dev/api/overview) and [CLI reference](https://docs.magnitude.dev/reference).

## Optional CPU inference

Stop Studio with Ctrl+C and work from the project folder. Use binaries built for your operating system and CPU. For Chat, install `llama-server` and leave local port 18771 free. For Images, install `sd-cli`. Add the binaries to `PATH` or set absolute paths in your private platform file.

On **Ubuntu x86-64** only, install `unzip` with `sudo apt install -y unzip` if needed. The [engine installer](../scripts/engines) downloads both engines, checks archive hashes and runs each binary with `--help`. Review the script and upstream terms first. We checked the script's syntax only.

```bash
bash scripts/engines
```

After using the Ubuntu installer, repeat these commands each time you start Studio in a new shell.

```bash
base="${STUDIO_DATA:-$HOME/.overwatch-studio}/engines"
export PATH="$base/llama:$base/sd:$PATH"
.venv/bin/python -m app
```

1. Open **Controls** and check **Engines**. If an engine is missing, run `llama-server --help` or `sd-cli --help` in the same shell after stopping Studio.
2. In **Models**, select **Manifest**. Review the [model registry](../models/registry.json) and current terms for [Qwen3 4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF) or [SD Turbo](https://huggingface.co/stabilityai/sd-turbo), especially SD Turbo's use restrictions.
3. Allow more than 3 GiB of free disk space beyond the download size, plus working memory. Select **Download**, then **Activate**. Studio doesn't download models automatically.
4. Try a short prompt in **Chat** or generate a 512 × 512 image in **Images**. Check **Jobs** and **Library**.

## Optional Compose build (untested)

Use Docker Compose v2 from the repository root. Stop any server using port 8770. The build needs access to the image and npm registries. The image includes the interface and server. For inference, build a derivative image with compatible engines and libraries.

Keep the Compose network private. The container listens on all internal interfaces. The host publishes the port on loopback only.

```sh
docker compose config
docker compose up -d --build
docker compose ps
docker compose logs --tail 30 studio
```

To read the key privately, create a temporary copy and open it in nano. Close nano with Ctrl+X after copying the key.

```bash
key_file="$(mktemp)" &&
  docker compose exec -T studio cat /data/keys/admin > "$key_file" &&
  nano -v "$key_file"
rm -f -- "$key_file"
```

Run `docker compose down` to stop Studio. Keep the named volume to preserve your data.

## Validation

Use `--test` during installation to run the frontend and Python suites. The installer targets Python 3.14.4 and Node.js 22.22.1. Windows and macOS also use [psutil](../requirements.txt) to read resource usage.

For developers, run `bash scripts/test-install.sh` from a Linux checkout as a regular user. It uses a local Git mirror and a temporary home, downloads dependencies and checks HTTP startup. Add `--offline` for argument and repository checks only. In Windows PowerShell, run `Get-Content -Raw .\scripts\test-install.ps1 | Invoke-Expression` from the repository root to simulate WSL setup in a test shell.

Tests use simulated inference. They don't verify model downloads, real generation, browser workflows or performance. The native Windows and Ubuntu WSL 2 checks used local source files and real dependency downloads. The optional Ubuntu engine installer only supports x86-64. Clean Windows provisioning, macOS, ARM and Compose remain unverified.

## Rollback

Before upgrading, stop Studio and back up the entire data directory or volume, any separate key directory and your private configuration. Keep backups private.

To roll back, stop the new instance and preserve its data. Restore the previous build and its matching backup together. For a first installation, stopping Studio is enough.

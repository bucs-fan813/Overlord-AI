# Install Overwatch Studio

Run one command as your regular user. Studio installs in your home folder and starts automatically. PowerShell runs Studio directly on Windows. For an existing [WSL setup](INSTALL-REFERENCE.md#windows), add `--engine=wsl`.

**Linux (Ubuntu or Debian) · Bash**

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.sh)
```

**Windows · PowerShell**

```powershell
irm https://raw.githubusercontent.com/bucs-fan813/Overlord-AI/refs/heads/main/install.ps1 -ErrorAction Stop | iex; Install-Overlord
```

Leave the terminal open and go to [Overwatch Studio](http://127.0.0.1:8870/). Open the key file shown in the terminal and paste its contents into Studio to sign in.

## Use a model

**Chat** — Open [Magnitude](https://github.com/magnitudedev/magnitude#get-started) on the same system and download a chat model. In Studio, open **Models → Connect Magnitude**, choose **Default for Chat**, then **Open Chat**.

**Images** — [Set up SD Turbo](INSTALL-REFERENCE.md#optional-cpu-inference) separately.

## Stop or restart

Press **Ctrl+C** in the terminal to stop Studio. Run the same command to start it again. If port 8870 is busy, add `--port=8872` to the end of the command and open [port 8872](http://127.0.0.1:8872/).

[Check hardware](INSTALL-REFERENCE.md#compare-local-model-capacity) · [macOS](INSTALL-REFERENCE.md#macos) · [Move a preview to main](INSTALL-REFERENCE.md#move-a-preview-installation-to-main) · [All options](INSTALL-REFERENCE.md#installer-options)

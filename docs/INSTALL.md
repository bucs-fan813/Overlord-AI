# Self-hosted setup

## Native Linux

Use a dedicated account and a fresh checkout. The tested toolchain was Linux x86-64 under WSL2, Python 3.14.4 with SQLite, Bash, Node 22.22.1 and npm 9.2.0. Python uses only the standard library. Node is needed for builds and frontend tests. The production server serves the compiled Lovable-derived interface itself.

```sh
git clone --branch v0.1.0 https://github.com/bucs-fan813/Overlord-AI.git
cd Overlord-AI
(cd redesign && npm ci --legacy-peer-deps --no-audit --no-fund && npm run build)
python3 -m app
```

Open http://127.0.0.1:8770/ and unlock with the contents of the generated file `~/.overwatch-studio/keys/admin`. Use a trusted local editor. Keep this key private. Controls at `/#control` opens separately and requires its own unlock. Lock each tab when finished. Verify System shows a healthy local worker. Without engines, model choices will be empty. To check the static server from another terminal run `curl -fsS http://127.0.0.1:8770/ >/dev/null`.

Stop with Ctrl+C. To change defaults, set these before starting the process.

| Variable | Default and behavior |
| --- | --- |
| STUDIO_DATA | `$HOME/.overwatch-studio` holds studio.db, models, assets, archives and keys. Use a new private directory per instance. |
| STUDIO_PORT | 8770, overrides the platform port |
| STUDIO_BIND | 127.0.0.1 for native use. Keep access local or use a private SSH tunnel. |
| STUDIO_CONFIG | Absolute path to a private copy of config/platform.json. Relative data paths resolve under STUDIO_DATA. Set worker ID before first startup, since the registry persists in SQLite. |
| STUDIO_KEYS | Defaults to keys under STUDIO_DATA. An existing admin file must contain at least 32 random ASCII characters. |

Run one instance per data directory. Only one job executes locally at a time. Worker endpoints require dedicated loopback SSH tunnels and paired worker secrets. Never share administrator credentials between instances. The service has no multi-user isolation or built-in TLS.

## Optional CPU inference

The same process schedules jobs and starts local subprocesses. Supply compatible llama-server and sd-cli binaries on PATH or set absolute binary paths in a private platform file. Restart after changing engines. Startup checks each binary with --help. The language adapter also needs an unused loopback port (default 18771).

For compatible Ubuntu x86-64 hosts only, the optional helper downloads the upstream llama.cpp b13810 and stable-diffusion.cpp master-1352-400a530 releases, verifies pinned archive hashes and runs the binaries with --help. Review scripts/engines and upstream terms first. Requires Bash, curl, sha256sum, tar, gzip and unzip. This helper was syntax checked only.

```sh
bash scripts/engines
base="${STUDIO_DATA:-$HOME/.overwatch-studio}/engines"
export PATH="$base/llama:$base/sd:$PATH"
python3 -m app
```

Under Controls, review the manifest and applicable terms before selecting Download and then Activate. The pinned sources are [Qwen3 4B GGUF](https://huggingface.co/Qwen/Qwen3-4B-GGUF) and [SD Turbo](https://huggingface.co/stabilityai/sd-turbo). See models/registry.json for exact revisions, byte counts, hashes and recorded license metadata. Review current terms independently, especially SD Turbo usage restrictions. The other examples are unapproved. No automatic downloads occur. Allow artifact size plus more than 3 GiB disk reserve and additional working memory. Local manifests use files from STUDIO_DATA/import. Verify a short prompt in Chat and a 512 × 512 output in Images, then check Jobs and Library.

## Optional Compose build (untested)

Requires Docker with Compose v2 and access to the image and npm registries. Run from the repository root. The default image packages the UI and control plane only. Local inference needs a derivative image with compatible binaries and libraries. The container listens on all internal interfaces. Keep the Compose network private and the published port on loopback.

```sh
docker compose config
docker compose up -d --build
docker compose ps
docker compose logs --tail 30 studio
```

Retrieve /data/keys/admin privately, for example with `(umask 077 && docker compose exec -T studio cat /data/keys/admin > "$HOME/.studio-compose-key")` using a fresh destination. Keep that copy outside Git. The named volume holds persistent data. Stop with `docker compose down` and retain the volume.

## Validation

Run after the native build in a clean environment with no Studio overrides.

```sh
(cd redesign && npm test)
python3 -m unittest discover -s tests -v
```

The clean Linux build passed two frontend tests and eight Python tests. Coverage includes routing, unlock and lock with a simulated transport, actual loopback API authentication and static files, state, manifest lifecycle, engine discovery, failure, cancellation, job history, asset retrieval, restart persistence and peer delegation. Language and image execution used test fixtures. No browser automation, real generation, live worker, model downloads or performance checks were run. npm reported deprecated packages and Vite flagged the single large UI bundle.

Only the native Linux control plane was exercised. Other Linux distributions, VMs, ARM and Compose are untested. Native Windows and macOS are unsupported because scheduling relies on Linux procfs, CPU affinity and process control. GPU inference, Kubernetes and video generation are outside this release. Dependencies and model artifacts retain their own terms. No project license is granted here.

## Rollback

Stop the new instance and preserve its data. For upgrades, back up the entire stopped data directory or volume and private configuration beforehand. Restore the matching backup and prior build together. For a first install, leave the instance stopped. The release requires no change to an existing installation.

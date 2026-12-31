#!/usr/bin/env bash
# Standalone bootstrap for Studio. Keep main's call last.
set -euo pipefail

usage() {
    cat <<'HELP'
Usage: bash install.sh --detect  (read-only hardware summary, ignores all other options)
       bash install.sh [--branch=main] [--engine=linux|wsl|mac] [--install-dir=/absolute/path] [--test] [--start | --no-start] [--no-login]
                       [--port=8870] [--data-dir=/absolute/path]
Install or reuse Studio (default ~/Overlord-AI). Existing source is unchanged by default.
--update fast-forwards the selected clean branch. --local uses a trusted source folder without Git.
--repair reinstalls dependencies. --rebuild forces a frontend build.
--dry-run shows planned actions without installing or starting anything.
--test runs both test suites. Studio starts here by default. Use --no-start to install only.
--port and --data-dir apply to this launch only.
In WSL only, --wsl-user=root explicitly allows installation and startup as root.
Use install.ps1 for native Windows or to set up WSL from PowerShell.
HELP
}

fail() { printf 'Install failed: %s\n' "$1" >&2; exit 1; }

release_url() {
    local url=https://github.com/bucs-fan813/Overlord-AI.git ref="refs/heads/${1:-main}"
    # Public releases need no credential helper, account or SSH key.
    if GIT_TERMINAL_PROMPT=0 GIT_ASKPASS=/bin/false git -c credential.helper= \
        ls-remote --exit-code "$url" "$ref" >/dev/null 2>&1; then
        printf '%s\n' "$url"
        return
    elif [[ $? == 2 ]]; then
        fail "Branch ${ref#refs/heads/} does not exist on GitHub."
    fi
    echo 'Anonymous HTTPS unavailable. Checking private GitHub access over SSH.' >&2
    url=git@github.com:bucs-fan813/Overlord-AI.git
    git ls-remote --exit-code "$url" "$ref" >/dev/null ||
        fail "Cannot reach $ref. Check your connection and repository access."
    printf '%s\n' "$url"
}

prepare_host() {
    local host=linux
    case $(uname -s) in
        Darwin) host=mac ;;
        Linux)
            [[ -e /etc/debian_version ]] || fail 'Use Ubuntu or Debian.'
            if grep -qi microsoft /proc/sys/kernel/osrelease; then host=wsl; fi ;;
        *) fail 'Use PowerShell and install.ps1 for Windows.' ;;
    esac
    [[ -z $engine || $engine == "$host" || ($engine == linux && $host == wsl) ]] ||
        fail "This host is $host. Select the matching engine."
    if [[ $root_requested == yes ]]; then
        [[ $host == wsl && ${engine:-wsl} == wsl && $EUID == 0 ]] ||
            fail '--wsl-user=root requires a WSL root shell.'
        echo 'Running the installer, package scripts and Studio as WSL root.' >&2
    elif (( EUID == 0 )); then
        fail 'Run as your regular user or explicitly select --wsl-user=root in WSL.'
    fi
    if [[ $host == mac ]]; then
        if ! xcode-select -p >/dev/null 2>&1; then
            xcode-select --install
            fail 'Finish installing Apple Command Line Tools, then rerun this command.'
        fi
        return
    fi
    local missing=() pkg
    for pkg in ca-certificates curl git openssh-client python3 python3-venv coreutils tar gzip xz-utils; do
        if [[ $(dpkg-query -W -f='${db:Status-Status}' "$pkg" 2>/dev/null) != installed ]]; then
            missing+=("$pkg")
        fi
    done
    if (( ${#missing[@]} )); then
        local apt=(apt-get)
        if (( EUID != 0 )); then
            command -v sudo >/dev/null || fail "Ask an administrator to install: ${missing[*]}"
            apt=(sudo apt-get)
        fi
        "${apt[@]}" update
        "${apt[@]}" install -y "${missing[@]}"
    fi
}

setup_python() {
    local python=python3
    if [[ -x .venv/bin/python ]] && .venv/bin/python -c 'import pip,sys,sqlite3;sys.exit(sys.version_info[:3] != (3,14,4))'; then
        if [[ $(uname -s) == Darwin ]]; then
            if [[ $repair == yes ]] || ! .venv/bin/python -c 'import psutil;assert psutil.__version__=="7.2.2"' 2>/dev/null; then
                .venv/bin/python -m pip install --force-reinstall --only-binary=:all: -r requirements.txt
            fi
        fi
        return
    fi
    if [[ -e .venv || -L .venv ]]; then
        mv .venv ".venv.backup.$(date +%s).$$"
    fi
    if [[ $(python3 -c 'import platform; print(platform.python_version())') != 3.14.4 ]]; then
        # Bootstrap uv privately and keep its managed interpreter with this checkout.
        python3 -m venv .tools/bootstrap
        .tools/bootstrap/bin/python -m pip install --disable-pip-version-check \
            --only-binary=:all: --no-deps --require-hashes -r /dev/stdin <<'PINS'
uv==0.11.14 \
    --hash=sha256:078f2e63da89c8fcf6d578f02156045c5990c57d76464aab3f3f798d3fff95cd \
    --hash=sha256:dcdad43d52c130e3159e84ab1844e04d819d2c4a2495a687d27f80d560a3650e \
    --hash=sha256:379e64b236cf55f762a8308d7efe4365d5296ba29f3a4868761bc45b4e915a71 \
    --hash=sha256:9923da7c63d70de9fe71829503d7e7ebfd6304e804d7232aad5f716e190db25b \
    --hash=sha256:29c12a562441fc2d604e6920c558cacce74a55f889468708683a79b35a6e18a1
PINS
        export UV_PYTHON_INSTALL_DIR="$PWD/.tools/python"
        .tools/bootstrap/bin/uv python install --no-bin 3.14.4
        python=$(.tools/bootstrap/bin/uv python find --managed-python 3.14.4)
    fi
    "$python" -m venv .venv
    .venv/bin/python -c 'import os, platform, sqlite3
if platform.python_version() != "3.14.4":
    raise SystemExit("Expected Python 3.14.4")
print("Python", platform.python_version(), "SQLite", sqlite3.sqlite_version)'
    if [[ $(uname -s) == Darwin ]]; then
        .venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
    fi
    .venv/bin/python -c 'from workers.scheduler import capacity; print("Available CPUs:", capacity()["cpu"])'
}

setup_node() {
    local arch digest os=linux ext=xz
    if [[ -x .tools/node/bin/node && -x .tools/node/bin/npm ]]; then
        export PATH="$PWD/.tools/node/bin:$PATH"
    fi
    if [[ $(node --version 2>/dev/null || :) == v22.22.1 ]] && npm --version >/dev/null 2>&1; then
        return
    fi
    case $(uname -s)-$(uname -m) in
        Linux-x86_64) arch=x64; digest=9a6bc82f9b491279147219f6a18add1e18424dce90d41d2a5fcd69d4924ba3aa ;;
        Linux-aarch64) arch=arm64; digest=0f3550d58d45e5d3cf7103d9e3f69937f09fe82fb5dd474c66a5d816fa58c9ee ;;
        Darwin-arm64) os=darwin; ext=gz; arch=arm64; digest=679ad4966339e4ef4900f57996714864e4211b898825bb840c3086c419fbcef2 ;;
        Darwin-x86_64) os=darwin; ext=gz; arch=x64; digest=07b13722d558790fca20bb1ecf61bde24b7a4863111f7be77fc57251a407359a ;;
        *) fail 'No pinned Node.js archive for this CPU.' ;;
    esac
    mkdir -p .tools/node
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 \
        "https://nodejs.org/dist/v22.22.1/node-v22.22.1-$os-$arch.tar.$ext" -o .tools/node.tar
    .venv/bin/python - "$digest" <<'PYTHON'
import hashlib, sys
with open('.tools/node.tar', 'rb') as archive:
    if hashlib.file_digest(archive, 'sha256').hexdigest() != sys.argv[1]:
        raise SystemExit('Node.js checksum mismatch')
PYTHON
    tar -xf .tools/node.tar --strip-components=1 -C .tools/node
    rm .tools/node.tar
    export PATH="$PWD/.tools/node/bin:$PATH"
}

# No Python or service required. Match the embedded catalog in install.ps1.
estimate_resources() {
    local LC_ALL=C memory disk limit group
    export LC_ALL
    case "$(uname -s)" in
        Linux)
            memory=$(awk '/^MemTotal:/ {printf "%.0f",$2*1024}' /proc/meminfo) || return 1
            group="/sys/fs/cgroup$(awk -F: '$1=="0" {print $3}' /proc/self/cgroup)"
            while [[ $group == /sys/fs/cgroup* ]]; do
                if [[ -r $group/memory.max ]]; then
                    read -r limit < "$group/memory.max" || return 1
                    if [[ $limit =~ ^[0-9]+$ ]] && (( limit < memory )); then memory=$limit; fi
                fi
                group=${group%/*}
            done ;;
        Darwin) memory=$(sysctl -n hw.memsize) || return 1 ;;
        *) return 1 ;;
    esac
    disk=$(df -Pk "${HOME:-/}" | awk 'END {if ($4 ~ /^[0-9]+$/) printf "%.0f",$4*1024}') || return 1
    [[ $memory =~ ^[1-9][0-9]*$ && $disk =~ ^[0-9]+$ ]] || return 1
    # Magnitude 0.3.60 snapshot: base, storage MB, working memory MB, streamed MB.
    awk -v ram="$memory" -v disk="$disk" '
        function cap(x) {return x>1 ? 1 : x}
        $2*1e6 <= disk && $3*1e6 <= ram {
            credits += (($3+$4)*1e6 <= ram ? 1 : .35)
        }
        END {
            points = credits ? credits/4 + cap(ram/68719476736) + cap(disk/512e9) : 0
            printf "🧠 %.0f GB memory // 💾 %.0f GB free disk // ⭐ %.2f (Estimated)\n",int(ram/1073741824+.5),int(disk/1e9+.5),int(points*100+.5)/100
        }' <<'CATALOG'
lfm3-1.7b 1050 3393 0
qwen3.5-4b 4352 11613 0
gemma-4-12b-it-qat 7146 12589 0
nemotron-3.5-bolt-e4b 7909 7256 0
qwen3.8-27b 10191 17641 0
muse-glimmer-1.5-30b 10552 16238 0
inkling-2-mini 11425 17201 0
qwen3.6-35b-a3b 13899 17790 3524
qwen4-35b-a3b 23760 16968 0
nemotron-3.5-bolt-74b-a9b 24751 17807 13021
mistral-5-nano-95b 33058 17535 20764
nemotron-3.5-super-vl-120b-a12b 67496 17787 53832
qwen3.8-flash-next 70118 17759 31519
inkling-2-small 191245 17193 180885
deepseek-v4.1-flash 249752 17677 128221
CATALOG
}

detect_resources() {
    local cli
    cli=$(command -v magnitude || printf '%s' "${HOME:-}/.magnitude/bin/magnitude")
    if [[ -x $cli ]] && command -v python3 >/dev/null && magnitude_resources "$cli"; then
        return
    fi
    estimate_resources || printf '🧠 ? GB memory // 💾 ? GB free disk // ⭐ 0.00 (Error)\n'
}

magnitude_resources() {
    python3 - "$1" <<'PY'
import json, math, subprocess, sys

def query(*args):
    result = subprocess.run([sys.argv[1], *args, '--json'], capture_output=True,
                            timeout=12, check=True)
    return json.loads(result.stdout)

def score(memory, disk):
    listing = query('models', 'list', '--all')
    recs = query('models', 'recommend', '--limit', '1000')
    progress = listing['preparation']['assessment']
    if listing.get('initializing') or recs.get('initializing') or not progress['complete']:
        raise ValueError('Incomplete assessment')
    total = progress['totalModels']
    if total <= 0 or progress['settledModels'] != total:
        raise ValueError('Incomplete catalog')

    # One representative per base. Include installed models even on a full disk.
    installed = {m['modelId'] for m in listing['models']
                 if m.get('acquisitionState', {}).get('_tag') == 'Installed'}
    bases = {variant: row['base'] for row in recs['models'] for variant in row.get('rungs', [])}
    candidates = [(row['base'], row['model']) for row in recs['models']]
    candidates += [(bases.get(m['modelId']) or (m.get('explore') or {}).get('groupId') or m['modelId'], m)
                   for m in listing['models'] if m['modelId'] in installed]
    resident = set()
    picks = {}
    for base, model in candidates:
        ident = model['modelId']
        a = model['servingState']['assessment']
        if a['_tag'] != 'Fits' or (ident not in installed and model['storageBytes'] > disk):
            continue
        placement = a['placement']
        # lookupDiskBytes is a static lookup table, not streamed weights.
        if placement['diskBytes'] > 0:
            weight = .35
        elif placement['hostBytes'] > 0:
            weight = .70
        elif a['residency']['_tag'] == 'Resident':
            weight = 1
            resident.add(ident)
        else:
            raise ValueError('Unknown placement')
        if base in picks:
            continue
        samples = a['residency']['performance']['samples']
        speed = min(samples, key=lambda s: abs(s['contextTokens']-25000))['estimatedTokensPerSecond']
        if not math.isfinite(speed) or speed < 0:
            raise ValueError('Invalid speed')
        picks[base] = weight, speed
    n = len(picks)
    if not n:
        return 0
    known = set(bases).union(m['modelId'] for _, m in candidates)
    if len(resident) == total and resident == known:
        return 10
    # Average over 20 slots, leaving missing slots at zero. Additional runnable
    # models can improve the score without diluting faster, resident options.
    credits = sorted(w*(5 + 3*min(t/30, 1)) for w, t in picks.values())
    points = sum(credits[-20:])/20 + min(memory/2**36, 1) + min(disk/512e9, 1)
    return max(.01, min(9.99, math.floor(points*100+.5)/100))

try:
    hw = query('hardware')['hardware']
    memory, disk = hw['totalSystemMemoryBytes'], hw['modelStorage']['freeBytes']
    if memory <= 0 or disk < 0:
        raise ValueError('Invalid hardware')
    value = score(memory, disk)
except (KeyError, AttributeError, ArithmeticError, TypeError, ValueError, OSError, subprocess.SubprocessError):
    sys.exit(1)

print('🧠 {} GB memory // 💾 {} GB free disk // ⭐ {:.2f} (Verified)'.format(
      int(memory/2**30+.5), int(disk/1e9+.5), value))

PY
}

main() {
    local option
    for option in "$@"; do
        if [[ $option == --detect ]]; then detect_resources; return; fi
    done
    local dest="$HOME/Overlord-AI" port="" data="" tests=no start=yes arg tool
    local root_requested=no no_login=no
    local repo branch=main branch_set=no engine="" update=no repair=no dry=no local_source=no
    local -a flags=()
    for arg in "$@"; do
        case $arg in
            -h|--help) usage; return ;;
            --branch=*)
                branch=${arg#*=}
                branch_set=yes
                [[ $branch =~ ^[a-zA-Z0-9_][a-zA-Z0-9._/-]*$ && $branch != *..* && $branch != *//* &&
                   $branch != */.* && $branch != *.lock && $branch != *.lock/* && $branch != */ &&
                   $branch != *. && $branch != HEAD ]] || fail 'Invalid branch name.'
                ;;
            --wsl-user=root) root_requested=yes ;;
            --engine=linux|--engine=wsl|--engine=mac) engine=${arg#*=} ;;
            --engine=windows) fail 'Run Install-Overlord --engine=windows in PowerShell.' ;;
            --install-dir=/*) dest=${arg#*=} ;;
            --data-dir=/*) data=${arg#*=} ;;
            --port=*)
                port=${arg#*=}
                if [[ ! $port =~ ^[1-9][0-9]{0,4}$ ]] || (( port > 65535 )); then
                    fail 'Use a port from 1 to 65535.'
                fi
                ;;
            --test) tests=yes; flags+=(--test) ;;
            --repair) repair=yes; flags+=(--repair) ;;
            --rebuild) flags+=(--rebuild) ;;
            --update) update=yes ;;
            --local) local_source=yes ;;
            --dry-run) dry=yes; flags+=(--dry-run) ;;
            --start) start=yes ;;
            --no-start) start=no ;;
            --no-login) no_login=yes ;;
            *) fail 'Unknown option or relative path. See --help.' ;;
        esac
    done
    [[ $start == yes || ( $no_login == no && -z $data$port ) ]] || fail 'Launch options conflict with --no-start.'
    port=${port:-8870}
    [[ $local_source == no || $branch_set == no ]] || fail '--local cannot select a Git branch.'
    [[ $local_source == no || $update == no ]] || fail '--local cannot update from Git.'
    [[ ! -L $dest ]] || fail 'Refusing a symlink destination.'
    if [[ $local_source == yes ]]; then
        [[ -f $dest/scripts/reconcile.py && -f $dest/app/__main__.py ]] || fail 'Select the trusted Studio source directory with --install-dir.'
    elif [[ -e $dest ]]; then
        [[ -d $dest/.git ]] || fail 'Existing folder is not a Studio checkout.'
        repo=$(git -C "$dest" config --get remote.origin.url) || fail 'Missing origin.'
        case "$repo" in
            https://github.com/bucs-fan813/Overlord-AI.git|git@github.com:bucs-fan813/Overlord-AI.git) ;;
            *) fail 'Unexpected Git origin. Leaving the folder untouched.' ;;
        esac
        [[ $(git -C "$dest" branch --show-current) == "$branch" ]] ||
            fail "Existing checkout is not on $branch. Use a different --install-dir or select its branch."
        if [[ $update == yes ]]; then
            [[ -z $(git --no-optional-locks -C "$dest" status --porcelain) ]] ||
                fail 'Updates require a clean working tree.'
        fi
    fi
    if [[ $dry == yes ]]; then
        echo "Dry run: check prerequisites and Python/Node in $dest"
        if [[ ! -d $dest ]]; then echo "Clone $branch and install dependencies, then build."
        elif [[ $update == yes ]]; then echo "Fast-forward $branch and check dependencies and interface."
        else echo 'Reuse existing source without fetching.'
        fi
        if [[ -x $dest/.venv/bin/python && -f $dest/scripts/reconcile.py ]]; then
            "$dest/.venv/bin/python" -I -B "$dest/scripts/reconcile.py" "${flags[@]}"
        else echo 'Prepare virtual environment and check build inputs.'
        fi
        if [[ $no_login == yes ]]; then echo 'Login off for this launch.'; fi
        if [[ $tests == yes ]]; then echo 'Run tests.'; fi
        if [[ $start == yes ]]; then echo "Ensure Studio on port $port with ${data:-$HOME/.overwatch-studio}"; fi
        return 0
    fi
    prepare_host
    for tool in git python3 curl tar; do
        command -v "$tool" >/dev/null || fail "Missing $tool."
    done
    umask 077
    unset STUDIO_BIND STUDIO_CONFIG STUDIO_KEYS STUDIO_DATA STUDIO_PORT PYTHONHOME PYTHONPATH
    data=${data:-$HOME/.overwatch-studio}
    if [[ $start == yes ]]; then
        case "$(python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]))' "$data")/" in
            "$(python3 -c 'import os,sys; print(os.path.realpath(sys.argv[1]))' "$dest")/"*) fail 'Keep Studio data outside the checkout.' ;;
        esac
    fi
    if [[ ! -d $dest ]]; then
        repo=$(release_url "$branch")
        # Clone into a unique sibling. A failed transfer never occupies the destination.
        stage=$(mktemp -d "$dest.partial.XXXXXXXX")
        trap 'rm -rf -- "$stage"' EXIT
        git clone --branch "$branch" "$repo" "$stage"
        [[ ! -e $dest ]] || fail 'Another installer created the destination.'
        mv "$stage" "$dest"
        trap - EXIT
    fi
    cd -- "$dest"
    if [[ $update == yes ]]; then
        git fetch origin "refs/heads/$branch"
        git merge-base --is-ancestor HEAD FETCH_HEAD || fail 'Local commits differ. Update manually.'
        git merge --ff-only FETCH_HEAD
    fi
    [[ -f scripts/reconcile.py ]] || fail 'This checkout predates the installer. Choose a branch with installer support.'
    unset VIRTUAL_ENV
    setup_python
    setup_node
    .venv/bin/python scripts/reconcile.py ${flags[@]+"${flags[@]}"}
    printf 'Studio ready in %s. Repeat the same command to reuse your settings.\n' "$PWD"
    if [[ $start == yes ]]; then
        export STUDIO_PORT=$port STUDIO_DATA="$data"
        if [[ $no_login == yes ]]; then
            printf 'Open http://127.0.0.1:%s/ after startup.\n' "$STUDIO_PORT"
            exec .venv/bin/python -m app --no-login
        fi
        printf 'Open http://127.0.0.1:%s/ after startup. Key file: %s/keys/admin\n' "$STUDIO_PORT" "$STUDIO_DATA"
        exec .venv/bin/python -m app
    fi
}

if [[ ${BASH_SOURCE[0]:-$0} == "$0" ]]; then
    main "$@"
fi

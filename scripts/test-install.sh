#!/usr/bin/env bash
# Run from a checkout with the main branch. Uses real package downloads.
set -euo pipefail
cd "$(dirname "$0")/.."
installer="$PWD/install.sh"
bash -n "$installer"
bash <(cat "$installer") --help >/dev/null
for option in --branch=.. --branch=/bad --branch=-oops --branch=test.lock --branch=foo//bar --bad --engine=bad --engine=windows --port=0 --port=65536 --install-dir=relative --data-dir=relative; do
    if error=$(bash "$installer" "$option" 2>&1) || [[ $error == *"regular user"* ]]; then
        echo "Unexpected success for $option" >&2
        exit 1
    fi
done
# Detection wins even over malformed flags and works with SSH-style stdin.
for mode in direct stdin; do
    if [[ $mode == direct ]]; then
        summary=$(bash "$installer" --bad --start --detect --update)
    else
        summary=$(bash -s -- --help --detect < "$installer")
    fi
    [[ $summary != *$'\n'* && $summary == *" GB memory // "*" GB free disk // "* ]]
    [[ $summary =~ (10|[0-9])[.][0-9]{2}[[:space:]]\((Estimated|Verified)\)$ ]]
done
# Exercise both transports without network access or credentials.
(
    # shellcheck source=install.sh
    source "$installer"
    mirror=$(mktemp -d)
    trap 'rm -rf -- "$mirror"' EXIT
    git clone -q --bare --no-hardlinks . "$mirror/repo"
    git -C "$mirror/repo" branch -f main HEAD
    git -C "$mirror/repo" branch -f feat/test HEAD
    export GIT_ALLOW_PROTOCOL=file GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
    public=https://github.com/bucs-fan813/Overlord-AI.git
    private=git@github.com:bucs-fan813/Overlord-AI.git
    export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.file://$mirror/repo.insteadOf"
    export GIT_CONFIG_VALUE_0="$public"
    [[ $(release_url) == "$public" ]]
    [[ $(release_url feat/test) == "$public" ]]
    if (release_url other/missing) 2>/dev/null; then exit 1; fi
    git clone -q --branch feat/test "$public" "$mirror/trial"
    bash "$installer" --dry-run --branch=feat/test --update --install-dir="$mirror/trial" >/dev/null
    if bash "$installer" --dry-run --branch=main --install-dir="$mirror/trial" >/dev/null 2>&1; then exit 1; fi
    export GIT_CONFIG_VALUE_0="$private"
    [[ $(release_url) == "$private" ]]
)
plan=$(bash "$installer" --dry-run)
[[ $plan == *"Ensure Studio on port 8870 "* && $plan != *"Login off"* ]]
[[ $(bash "$installer" --dry-run --port=9123) == *"Ensure Studio on port 9123 "* ]]
plan=$(bash "$installer" --dry-run --no-start)
[[ $plan != *"Ensure Studio"* ]]
if bash "$installer" --dry-run --no-start --no-login 2>/dev/null; then exit 1; fi
bash "$installer" --dry-run --rebuild --repair --test --start >/dev/null
if bash "$installer" --update --local --dry-run >/dev/null 2>&1; then exit 1; fi
if [[ ${1:-} == --offline ]]; then
    echo 'Installer argument and repository access checks passed.'
    exit 0
fi
(( EUID != 0 )) || { echo 'Run integration checks as a regular user.' >&2; exit 1; }
work=$(mktemp -d)
server=
# Called indirectly by the EXIT trap.
# shellcheck disable=SC2317
cleanup() {
    if [[ -n $server ]]; then
        kill "$server" 2>/dev/null || true
        wait "$server" 2>/dev/null || true
    fi
    rm -rf -- "$work"
}
trap cleanup EXIT
git clone --bare --no-hardlinks . "$work/release.git"
git -C "$work/release.git" branch -f feat/test HEAD
export HOME="$work"
git config --global url."file://$work/release.git".insteadOf https://github.com/bucs-fan813/Overlord-AI.git
dest="$work/Studio test"
port=$(python3 -c 'import socket
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    print(sock.getsockname()[1])')
cp "$installer" "$work/install.sh"
# Start with no checkout so the test exercises branch selection during cloning.
mkdir "$work/unrelated"
if bash "$installer" --install-dir="$work/unrelated" >/dev/null 2>&1; then exit 1; fi
bash <(curl -fsSL "file://$work/install.sh") --branch=feat/test --install-dir="$dest" --test --start \
    --port="$port" --data-dir="$work/data" &
server=$!
for ((i=0; i<600; i++)); do
    kill -0 "$server" || { wait "$server"; exit 1; }
    if [[ -s $work/data/keys/admin ]] && curl -fsS "http://127.0.0.1:$port/" -o /dev/null; then
        [[ $("$dest/.venv/bin/python" --version) == 'Python 3.14.4' ]]
        [[ $(git -C "$dest" branch --show-current) == feat/test ]]
        marker="$dest/.tools/build.json"
        stamp=$(stat -c %Y "$marker")
        echo 'local edit' >> "$dest/README.md"
        bash "$installer" --branch=feat/test --install-dir="$dest" --start --port="$port" --data-dir="$work/data" | grep -q 'already running'
        [[ $(stat -c %Y "$marker") == "$stamp" ]]
        if bash "$installer" --branch=feat/test --install-dir="$dest" --update >/dev/null 2>&1; then exit 1; fi
        grep -q 'local edit' "$dest/README.md"
        kill "$server"
        wait "$server" || true
        server=
        rm "$dest/redesign/dist/ui.js"
        bash "$installer" --branch=feat/test --install-dir="$dest" --no-start
        [[ -s "$dest/redesign/dist/ui.js" ]]
        echo 'Branch clone, repeated launch, local edit protection and missing build recovery passed.'
        exit 0
    fi
    sleep 1
done
echo 'Timed out waiting for Studio.' >&2
exit 1

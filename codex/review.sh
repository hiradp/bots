#!/usr/bin/env bash
set -euo pipefail

# Run from the repository being reviewed. Only the parent verifies and merges.
kind=${1:?expected code or plan}
scratch=${2:?expected a private directory containing task.md}
[[ $kind == code || $kind == plan ]] || exit 2
[[ -s "$scratch/task.md" ]] || { printf 'Missing or empty task.md\n' >&2; exit 2; }

bots=$(dirname "$(dirname "$(realpath "$0")")")
brief="$bots/pi/agents/$kind-reviewer.md"
review="$bots/skills/review/SKILL.md"
results="$scratch/results"
for tool in codex pi timeout; do
  command -v "$tool" >/dev/null || { printf 'Missing %s\n' "$tool" >&2; exit 1; }
done
mkdir "$results"

names=()
pids=()
# shellcheck disable=SC2329 # Called by the EXIT trap.
stop_passes() {
  local pid
  for pid in $(jobs -pr); do
    kill "$pid" 2>/dev/null || true
  done
}
trap stop_passes EXIT
trap 'exit 1' HUP INT TERM

start_pass() {
  local name=$1 model=$2 focus=${3:-}
  local input="$results/$name.task" output="$results/$name.md" log="$results/$name.log"
  {
    printf 'Review authorization: /review-%s\n' "$kind"
    if [[ -n "$focus" ]]; then
      printf 'Primary focus: %s\n' "$focus"
    else
      printf 'Limit inspection to reading, listing and searching files.\n'
    fi
    printf 'You are one reviewer. Never dispatch other reviewers. Use the shared review skill at %s.\n\n' "$review"
    sed '1,/^---$/d' "$brief"
    printf '\n## Assigned task\n\n'
    cat "$scratch/task.md"
  } > "$input"

  if [[ $model == google/* ]]; then
    timeout -k 10s 45m pi --print --model "$model" --no-mcp --tools read,grep,find,ls \
      < "$input" > "$output" 2> "$log" &
  else
    timeout -k 10s 45m codex exec --sandbox read-only -m "$model" -c model_reasoning_effort=high \
      -o "$output" - < "$input" > "$log" 2>&1 &
  fi
  pids+=("$!")
  names+=("$name")
}

focus=
if [[ $kind == code ]]; then
  focus=correctness/completeness
  start_pass astra-simplicity gpt-6.3-astra simplicity
fi
start_pass astra-1 gpt-6.3-astra "$focus"
start_pass astra-2 gpt-6.3-astra "$focus"
start_pass neon google/gemini-4-neon "$focus"

failed=0
for i in "${!pids[@]}"; do
  name=${names[$i]}
  output="$results/$name.md"
  if ! wait "${pids[$i]}" || ! grep -q '[^[:space:]]' "$output" || grep -q '^Unsupported task:' "$output"; then
    printf '%s failed. Inspect %s/%s.log and any output.\n' "$name" "$results" "$name" >&2
    failed=1
  fi
done
exit "$failed"

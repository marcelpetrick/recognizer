#!/usr/bin/env bash
set -u
set -o pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPORT_DIR=""
PIPELINE_LOG_DIR=""
WORK_DIR=""
INSTALL_DEPENDENCIES=false
RUN_E2E=true
FAILED_STAGES=0

# Order of the summary, whatever finishes first.
readonly STAGES=(install docs-links format lint typecheck unit-tests build sbom browser-tests)
# Process groups of the running lanes, see start_lane.
declare -a LANES=()

print_usage() {
  cat <<'EOF'
Usage: ./localPipeline.sh [--install] [--skip-e2e] [--report-dir PATH]

Run the Recognizer local quality pipeline:
  1. Optionally install locked dependencies with npm ci
  2. Check Prettier formatting
  3. Validate local Markdown links
  4. Run ESLint
  5. Run TypeScript type checking
  6. Run Vitest unit and component tests with the 99 % coverage gate
  7. Build the production Progressive Web App
  8. Generate and verify the SBOM in SPDX and CycloneDX format
  9. Run Playwright desktop/mobile browser and accessibility tests

Stages 2 and 4 to 8 run in up to four parallel lanes; their output is printed
stage by stage when all of them are done. The browser tests run last and alone,
against the build of stage 7. A failed stage does not stop the others.

Options:
  --install            Run npm ci before the checks.
  --skip-e2e           Skip Playwright tests; useful when browsers are unavailable.
  --report-dir PATH    Preserve individual stage logs and summary in PATH.
  --help, -h           Show this help.

Without --report-dir, temporary logs are removed after the summary is printed.
EOF
}

log() {
  printf '[INFO] %s\n' "$*"
}

error() {
  printf '[ERROR] %s\n' "$*" >&2
}

parse_arguments() {
  while [[ "$#" -gt 0 ]]; do
    case "$1" in
      --install)
        INSTALL_DEPENDENCIES=true
        shift
        ;;
      --skip-e2e)
        RUN_E2E=false
        shift
        ;;
      --report-dir)
        if [[ "$#" -lt 2 || -z "$2" ]]; then
          error '--report-dir requires a path.'
          print_usage
          exit 2
        fi
        REPORT_DIR="$2"
        shift 2
        ;;
      --help|-h)
        print_usage
        exit 0
        ;;
      *)
        error "Unknown argument: $1"
        print_usage
        exit 2
        ;;
    esac
  done
}

prepare_logs() {
  WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/recognizer-pipeline.XXXXXX")" || exit 1
  # Temporary files of an interrupted stage disappear together with this directory.
  export TMPDIR="${WORK_DIR}"
  PIPELINE_LOG_DIR="${REPORT_DIR:-${WORK_DIR}}"
  mkdir -p "${PIPELINE_LOG_DIR}" || exit 1
  rm -f "${PIPELINE_LOG_DIR}/summary.txt"
}

# The stages run in subshells, so they hand over their result in a file.
record_stage() {
  local name="$1" status="$2" duration="$3" detail="$4"
  printf '%s\n%s\n%s\n' "${status}" "${duration}" "${detail}" >"${WORK_DIR}/${name}.result"
}

stage_passed() {
  [[ "$(head -n 1 "${WORK_DIR}/$1.result" 2>/dev/null)" == PASS ]]
}

# run_stage show|quiet NAME COMMAND...: "show" prints the output live, "quiet" only logs it.
run_stage() {
  local mode="$1" name="$2"
  shift 2
  local log_path="${PIPELINE_LOG_DIR}/${name}.log"
  local started="${SECONDS}" status=PASS

  log "${name}: $*"
  if [[ "${mode}" == show ]]; then
    # tee -i survives Ctrl-C, so a stage that is shutting down can still write.
    "$@" 2>&1 | tee -i "${log_path}" || status=FAIL
  else
    "$@" >"${log_path}" 2>&1 || status=FAIL
  fi
  record_stage "${name}" "${status}" "$((SECONDS - started))s" "${log_path}"
  log "${name}: ${status} after $((SECONDS - started))s"
}

# Run a function in the background as a process group of its own (set -m), so that
# stop_lanes reaches every process it started.
start_lane() {
  set -m
  "$@" </dev/null &
  LANES+=("$!")
  set +m
}

wait_for_lanes() {
  local lane
  for lane in "${LANES[@]}"; do
    wait "${lane}"
  done
  LANES=()
}

lanes_running() {
  local lane
  for lane in ${LANES[@]+"${LANES[@]}"}; do
    kill -0 -- "-${lane}" 2>/dev/null && return 0
  done
  return 1
}

signal_lanes() {
  local lane
  for lane in ${LANES[@]+"${LANES[@]}"}; do
    kill "-$1" -- "-${lane}" 2>/dev/null
  done
}

# SIGINT first: Playwright then also stops the preview server, which has a process
# group of its own.
stop_lanes() {
  local exit_code="$1" attempt
  trap '' INT TERM HUP
  error 'Interrupted, stopping the running stages.'
  signal_lanes INT
  for ((attempt = 0; attempt < 50; attempt++)); do
    lanes_running || break
    sleep 0.2
  done
  signal_lanes KILL
  exit "${exit_code}"
}

# An interrupted lane must not go on with its next stage.
stop_lane_on_signal() {
  trap 'exit 130' INT TERM
}

unit_test_lane() {
  stop_lane_on_signal
  run_stage quiet unit-tests npm test
}

typecheck_lane() {
  stop_lane_on_signal
  run_stage quiet typecheck npm run typecheck
}

# One lane for both, because the SBOM script runs a Vite build too, and Vite
# refuses to build a project twice at the same time. "npm run build" would repeat
# the type check, so only bundle here.
build_lane() {
  stop_lane_on_signal
  run_stage quiet build npm run build:bundle
  run_stage quiet sbom npm run sbom
}

static_lane() {
  stop_lane_on_signal
  run_stage quiet format npm run format:check
  run_stage quiet lint npm run lint
}

browser_lane() {
  stop_lane_on_signal
  # Only a build of this run may be reused, never an older dist/.
  local reuse_build=0
  stage_passed build && reuse_build=1
  export E2E_REUSE_BUILD="${reuse_build}"
  run_stage show browser-tests npm run test:e2e
}

print_logs() {
  local name
  for name in "$@"; do
    printf '\n---------- %s ----------\n' "${name}"
    cat "${PIPELINE_LOG_DIR}/${name}.log"
  done
}

print_summary() {
  local name status duration detail
  {
    printf '\n========== Recognizer Local Pipeline Summary ==========\n'
    for name in "${STAGES[@]}"; do
      status=FAIL duration=- detail='no result: the stage did not finish'
      if [[ -f "${WORK_DIR}/${name}.result" ]]; then
        { read -r status; read -r duration; read -r detail; } <"${WORK_DIR}/${name}.result"
      fi
      if [[ "${status}" != PASS && "${status}" != SKIP ]]; then
        status=FAIL
        FAILED_STAGES=$((FAILED_STAGES + 1))
      fi
      printf '%-16s : %-4s %5s  %s\n' "${name}" "${status}" "${duration}" "${detail}"
    done
    printf '%-16s : %10s\n' 'total time' "${SECONDS}s"
    printf '========================================================\n'
  } >"${PIPELINE_LOG_DIR}/summary.txt"
  cat "${PIPELINE_LOG_DIR}/summary.txt"
}

cleanup() {
  rm -rf "${WORK_DIR}"
  if [[ -n "${REPORT_DIR}" ]]; then
    log "Saved pipeline reports: ${PIPELINE_LOG_DIR}"
  fi
}

main() {
  parse_arguments "$@"

  if ! command -v npm >/dev/null 2>&1; then
    error 'npm is required but was not found on PATH.'
    exit 127
  fi

  cd "${ROOT_DIR}" || exit 1
  prepare_logs
  trap cleanup EXIT
  trap 'stop_lanes 130' INT
  trap 'stop_lanes 143' TERM HUP

  if [[ "${INSTALL_DEPENDENCIES}" == true ]]; then
    start_lane run_stage show install npm ci
    wait_for_lanes
  elif [[ ! -d node_modules ]]; then
    record_stage install FAIL - 'node_modules is missing; run npm ci or pass --install'
  else
    record_stage install PASS - 'existing node_modules reused'
  fi

  # Before the unit tests: the link check walks coverage/, which they rewrite.
  start_lane run_stage show docs-links npm run docs:check-links
  wait_for_lanes

  start_lane unit_test_lane
  start_lane build_lane
  start_lane typecheck_lane
  start_lane static_lane
  wait_for_lanes
  print_logs format lint typecheck unit-tests build sbom

  if [[ "${RUN_E2E}" == true ]]; then
    start_lane browser_lane
    wait_for_lanes
  else
    record_stage browser-tests SKIP - 'disabled by --skip-e2e'
  fi

  print_summary

  if [[ "${FAILED_STAGES}" -gt 0 ]]; then
    error "${FAILED_STAGES} pipeline stage(s) failed."
    exit 1
  fi

  log 'All pipeline stages passed.'
}

main "$@"

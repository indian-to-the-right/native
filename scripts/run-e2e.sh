#!/usr/bin/env bash
set -euo pipefail

get_java_major_version() {
  "$1" -version 2>&1 | awk -F'"' '/version/ { gsub(/[^0-9.].*/, "", $2); split($2, parts, "."); print parts[1]; exit }'
}

is_java_17_or_newer() {
  local java_major_version
  java_major_version="$(get_java_major_version "$1")"
  [ -n "${java_major_version}" ] && [ "${java_major_version}" -eq "${java_major_version}" ] 2>/dev/null && [ "${java_major_version}" -ge 17 ]
}

if [ -n "${JAVA_HOME:-}" ] && [ -x "${JAVA_HOME}/bin/java" ] && is_java_17_or_newer "${JAVA_HOME}/bin/java"; then
  :
else
  for java_home_candidate in \
    /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
    /usr/lib/jvm/java-17-openjdk-amd64 \
    /usr/lib/jvm/java-17-openjdk; do
    if [ -x "${java_home_candidate}/bin/java" ]; then
      export JAVA_HOME="${java_home_candidate}"
      break
    fi
  done
fi

if [ -z "${JAVA_HOME:-}" ] || [ ! -x "${JAVA_HOME}/bin/java" ] || ! is_java_17_or_newer "${JAVA_HOME}/bin/java"; then
  echo "Maestro requires Java 17 or newer." >&2
  exit 1
fi

if ! command -v maestro >/dev/null 2>&1 && [ -x "${HOME}/.maestro/bin/maestro" ]; then
  export PATH="${HOME}/.maestro/bin:${PATH}"
fi

if ! command -v maestro >/dev/null 2>&1; then
  echo "Maestro CLI not found. Install it from https://maestro.mobile.dev/" >&2
  exit 1
fi

exec maestro test .maestro/flows "$@"
#!/usr/bin/env bash
# Runs every check in mobile/.maestro on the Android emulator or phone that is connected.
#   scripts/maestro.sh app.apk [folder for the screenshots and logs]
# The app must be a test build (com.nheil.kinbar.V2): the checks use its debug menu. On your own
# phone it asks before anything else, because every check wipes the app's data first.
set -uo pipefail
apk=$1
out=${2:-maestro-results}
cd "$(dirname "$0")/.."
if [ -z "${CI:-}" ]; then
  read -rp "This erases all Kinbar V2 data on the connected device. Type yes to go on: " ok
  [ "$ok" = yes ] || exit 1
fi
mkdir -p "$out"
adb install -r "$apk" || exit 1
adb logcat -c || true
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
maestro test --no-ansi --format junit --output "$out/report.xml" --test-output-dir "$out" .maestro
code=$?
adb logcat -d > "$out/logcat.txt" || true
exit $code

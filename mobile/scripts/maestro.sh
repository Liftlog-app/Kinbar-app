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
# On a just-started emulator the home screen app hangs, and "Pixel Launcher isn't responding" covers
# Kinbar. Nothing here needs it, so it is switched off. Never on a phone.
if [ -n "${CI:-}" ]; then
  adb shell pm disable-user --user 0 com.google.android.apps.nexuslauncher
  adb shell am force-stop com.google.android.apps.nexuslauncher
fi
adb logcat -c || true
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
maestro test --no-ansi --format junit --output "$out/report.xml" --test-output-dir "$out" .maestro
code=$?
adb logcat -d > "$out/logcat.txt" || true
# How long each step took, so a slow or stuck one shows without opening the download.
echo "--- the steps, in seconds"
python3 - "$out" <<'PY'
import glob, json, sys
for f in sorted(glob.glob(sys.argv[1] + '/**/commands*.json', recursive=True)):
    print(f.split('/')[-1])
    rows = [((c.get('metadata') or {}), c.get('command') or {}) for c in json.load(open(f)) if isinstance(c, dict)]
    for m, c in sorted(rows, key=lambda r: r[0].get('timestamp') or 0):
        if not c: continue
        name, what = next(iter(c.items()))
        print(f"{(m.get('duration') or 0) / 1000:7.1f}  {m.get('status', ''):10} {name:28} {json.dumps(what)[:110]}")
PY
# Why it failed, in the log itself: what is on the screen now, and what the app and Android said.
if [ $code -ne 0 ]; then
  echo "--- in front"
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'
  echo "--- on the screen"
  python3 - "$out" <<'PY'
import glob, json, sys
files = sorted(glob.glob(sys.argv[1] + '/**/screen-hierarchy/*.json', recursive=True))
def walk(n):
    if isinstance(n, dict):
        a = n.get('attributes') or {}
        i, t = a.get('resource-id') or '', a.get('text') or a.get('accessibilityText') or ''
        if i or t: print(f"{i:28} {t[:60]!r:64} {a.get('bounds', '')}")
        for v in n.values(): walk(v)
    elif isinstance(n, list):
        for v in n: walk(v)
for f in files[-1:]: walk(json.load(open(f)))
if not files: print('no screen was saved; files:', glob.glob(sys.argv[1] + '/**/*', recursive=True)[:60])
PY
  echo "--- the app's own lines"
  grep -E 'AndroidRuntime|ReactNative|SoLoader|unknown:|DEBUG  *:|ANR in|Kinbar|com.nheil' "$out/logcat.txt" | grep -vE ' Maestro |ViewManagerPropertyUpdater' | tail -60
fi
exit $code

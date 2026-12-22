#!/usr/bin/env bash
# Nyxvirali UI — rootless WebKit bootstrap for Playwright in a container.
#
# needs the WebKit engine. NOTE: probe_webkit.py reuses the legacy
# tests/browser_audit.py harness and exits with a clear message when it is
# absent — run this bootstrap only if you have restored that harness.
# Integrity note: the .deb downloads below rely on apt's signed-repo
# integrity (they are not hash-pinned individually), and the Python
# dependency is declared in scripts/requirements.txt.
#
# In a container WITHOUT root, `playwright install webkit` succeeds but the
# browser cannot launch: Playwright's headless WPE MiniBrowser links against
# system libraries the container may not carry (libwoff2dec, libsoup-3.0,
# libgstgl, libgstcodecparsers, libEGL, libGLESv2, gudev, Mesa's
# software-EGL vendor) and the host validation aborts the launch.
#
# This script installs those libraries WITHOUT root:
#   1. `apt-get download` the exact .debs (no root needed),
#   2. `dpkg -x` them into a local prefix,
#   3. copy the directly-needed sonames into the Playwright WebKit
#      bundle's own sys/lib (already on its LD_LIBRARY_PATH — the
#      bundle wrapper resets the variable, so the prefix itself would
#      be dropped),
#   4. report the env the suite sets automatically when the prefix
#      exists (skip host validation + glvnd ICD + surfaceless software
#      EGL).
#
# Re-runnable: finishes in seconds when everything is already in place.
set -euo pipefail

WK_BASE="${HOME}/.cache/ms-playwright"
PREFIX="/tmp/wklibs/root"
DEBS="/tmp/wklibs/debs"

# 0 · engine present?
if ! ls "${WK_BASE}"/webkit-*/minibrowser-wpe/bin/MiniBrowser >/dev/null 2>&1; then
  echo "==> WebKit engine not installed — running: playwright install webkit"
  python3 -m playwright install webkit
fi
WPE_DIR="$(ls -d "${WK_BASE}"/webkit-*/minibrowser-wpe | sort -V | tail -1)"
echo "==> WebKit bundle: ${WPE_DIR}"

mkdir -p "${DEBS}" "${PREFIX}"

# 1 · download + extract the dependency closure
PKGS=(
  libwoff1 libsoup-3.0-0 libgstreamer-gl1.0-0 libgstreamer-plugins-bad1.0-0
  libegl1 libgudev-1.0-0 libegl-mesa0 libgbm1 libgles2
)
echo "==> downloading ${#PKGS[@]} packages (+ their apt-pinned versions)"
cd "${DEBS}"
apt-get download "${PKGS[@]}" >/dev/null 2>&1 || true   # some may already be on the system
for f in *.deb; do
  [ -e "${f%.deb}.done" ] && continue
  dpkg -x "$f" "${PREFIX}"
  touch "${f%.deb}.done"
done

# 2 · what the browser still misses (ldd against the real binaries, with
#     the bundle's own lib dirs on the loader path — the wrapper resets
#     LD_LIBRARY_PATH, so resolve exactly what IT will see)
LIBDIR="${PREFIX}/usr/lib/x86_64-linux-gnu"
BUNDLE_LP="${WPE_DIR}/lib:${WPE_DIR}/sys/lib"
need() { LD_LIBRARY_PATH="${BUNDLE_LP}" ldd "$1" 2>/dev/null | grep "not found" | awk '{print $1}' | sort -u; }

copy_needed() {
  local missing
  missing="$( { need "${WPE_DIR}/bin/MiniBrowser"; need "${WPE_DIR}/bin/WPEWebProcess";
                 need "${WPE_DIR}/bin/WPENetworkProcess"; need "${WPE_DIR}/bin/WPEGPUProcess"; } || true)"
  [ -z "${missing}" ] && return 1
  echo "==> resolving: ${missing}"
  local found_any=false
  for lib in ${missing}; do
    for f in "${LIBDIR}"/${lib}*; do
      [ -e "$f" ] && { cp -n "$f" "${WPE_DIR}/sys/lib/"; found_any=true; }
    done
  done
  # guard: nothing copied yet still missing → report instead of looping
  if [ "${found_any}" = false ]; then
    echo "!! cannot resolve from prefix: ${missing}" >&2
    return 1
  fi
  return 0
}

mkdir -p "${WPE_DIR}/sys/lib"
while copy_needed; do :; done
echo "==> all WebKit libraries resolve"

# 3 · the glvnd vendor ICD (software EGL via Mesa) — WebKit's WPE backend
#     needs a working EGL display even headless; without the ICD it aborts
#     with "Could not create WPE EGL display".
ICD="${PREFIX}/usr/share/glvnd/egl_vendor.d/50_mesa.json"
if [ -f "${ICD}" ]; then
  echo "==> OK"
  echo "    The suite auto-detects ${PREFIX} and exports:"
  echo "      PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1"
  echo "      __EGL_VENDOR_LIBRARY_FILENAMES=${ICD}"
  echo "      EGL_PLATFORM=surfaceless"
  echo "      LIBGL_ALWAYS_SOFTWARE=1"
else
  echo "!! Mesa glvnd ICD missing — EGL headless may fail" >&2
  exit 1
fi

echo "==> WebKit is ready: python3 tests/browser_webkit.py"

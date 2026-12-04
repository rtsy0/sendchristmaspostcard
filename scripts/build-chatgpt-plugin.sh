#!/usr/bin/env bash
# Builds the ChatGPT / Codex plugin ZIP for upload at platform.openai.com/plugins.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dist
python3 - <<'PY'
import os, zipfile
out = "dist/send-christmas-postcard-plugin.zip"
root = "plugins/chatgpt"
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for base, _, files in os.walk(root):
        for f in sorted(files):
            path = os.path.join(base, f)
            z.write(path, os.path.relpath(path, root))
print(out)
PY

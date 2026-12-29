#!/usr/bin/env bash
# Build dist/launchable.exe (Windows x64) via Node SEA cross-compile.
set -euo pipefail
cd "$(dirname "$0")/.."
NODE_VER="${NODE_VER:-v22.14.0}"
mkdir -p dist .exe-build
# 1. embed frontend assets
node -e "const fs=require('fs');const files=['index.html','styles.css','app.js','byok.js','generator.js','backend.js','platform.js','clerk.js','flow.js','ui.js','workspace.js','README.md'];const o={};for(const f of files)o[f]=fs.readFileSync(f,'utf8');fs.writeFileSync('scripts/assets.generated.js','module.exports='+JSON.stringify(o)+';')"
# 2. bundle to single CJS (mongodb stays external/lazy; file DB is default in exe)
npx -y esbuild scripts/exe-entry.js --bundle --platform=node --target=node22 --external:mongodb --outfile=.exe-build/bundle.cjs
# 3. SEA blob
cat > .exe-build/sea-config.json <<JSON
{"main":".exe-build/bundle.cjs","output":".exe-build/sea-prep.blob","disableExperimentalSEAWarning":true,"useSnapshot":false,"useCodeCache":false}
JSON
node --experimental-sea-config .exe-build/sea-config.json
# 4. Windows node binary + inject blob
if [ ! -f .exe-build/node.exe ]; then
  curl -fsSL "https://nodejs.org/dist/$NODE_VER/win-x64/node.exe" -o .exe-build/node.exe
fi
cp .exe-build/node.exe dist/launchable.exe
npx -y postject dist/launchable.exe NODE_SEA_BLOB .exe-build/sea-prep.blob \
  --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2
ls -lh dist/launchable.exe

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force .cache,public/core | Out-Null
$archive = '.cache/busytex.tar.gz'
$hash = '4f63731fe4ec9238d877846074ab424350add6f6e956944def389e6752d2c78b'
if (!(Test-Path $archive)) {
 curl.exe --fail -L --retry 2 https://github.com/TeXlyre/texlyre-busytex/releases/download/assets-v1.4.1/busytex-assets.tar.gz -o $archive
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne $hash) {throw 'Check the BusyTeX archive. Digest mismatch.'}
tar -xzf $archive -C public/core
if ($LASTEXITCODE) {throw 'Could not extract TeX assets.'}
$revision = '0a36fefeb913055c8c7a1a29b63d82b96b2e841a'
if (!(Test-Path .cache/siwc)) {
 git clone --no-checkout https://github.com/openai/sign-in-with-chatgpt-devkit.git .cache/siwc
 if ($LASTEXITCODE) { throw 'Could not fetch the local sign-in SDK.' }
 git -C .cache/siwc checkout --detach $revision
}
if ((git -C .cache/siwc rev-parse HEAD) -ne $revision -or (git -C .cache/siwc status --porcelain)) {throw 'Unexpected SDK revision or changes.'}
Push-Location .cache/siwc
try {
 npm ci --ignore-scripts -w '@siwc/local' --include-workspace-root --no-fund --no-audit
 if ($LASTEXITCODE) {throw 'Could not install SDK dependencies.'}
 npm run build -w '@siwc/local'
 if ($LASTEXITCODE) {throw 'Could not compile sign-in SDK.'}
} finally { Pop-Location }

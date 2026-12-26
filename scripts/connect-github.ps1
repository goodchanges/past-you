# Lets the court read GitHub's push log for one repo, and nothing else.
# The key goes straight to Fly.io. It is never shown, saved on this computer or given to a Sprite.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\connect-github.ps1
param([securestring]$Key, [string]$Org = 'personal')

$repo = ((Get-Content (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json).repository) -replace '^github:', ''
$path = "/repos/$repo/activity"
$OutputEncoding = [Text.Encoding]::ASCII # no invisible characters in front of the message

$env:Path += ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
$fly = (Get-Command flyctl, fly -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $fly) { Write-Host 'The Fly.io tool was not found.' -ForegroundColor Red; exit 1 }

if (-not $Key) { $Key = Read-Host 'Paste your GitHub key here (it stays hidden), then press Enter' -AsSecureString }
$plain = [Net.NetworkCredential]::new('', $Key).Password.Trim()
if ($plain -notmatch '^github_pat_\w+$') { Write-Host 'That is not a fine-grained GitHub key. It should start with github_pat_' -ForegroundColor Red; exit 1 }

$connector = @{
  name = 'github-pushes'; description = "Read-only push log of $repo"
  base_api_url = 'https://api.github.com'; test_url = "https://api.github.com$path"
  access_token = $plain; auth_method = 'header'; auth_header_prefix = 'Bearer'
}
function Send-Fly($address, $body) {
  $reply = ($body | ConvertTo-Json -Depth 5 -Compress) | & $fly sprites api -o $Org $address -X POST -H 'content-type: application/json' -d '@-'
  try { ($reply -join "`n") | ConvertFrom-Json } catch { $null }
}

Write-Host "Checking that the key can read the push log of $repo..."
$check = (Send-Fly '/v1/oauth/connections/custom_api/test' $connector).result
if ($check.status -ne 'ok' -and $check.status -ne 'success') {
  Write-Host "GitHub did not accept it: $($check.message). Nothing was saved." -ForegroundColor Red
  Write-Host 'Check that you chose "Only select repositories", picked past-you, and gave Contents read-only access.'
  exit 1
}

# Only the main court may use it, and only for this one address. Witnesses are refused.
$connector.access_policy = @{ name_prefix = 'court-main'; allowed_endpoints = @($path) }
$saved = Send-Fly '/v1/oauth/connections/custom_api' $connector
$plain = $null; $connector = $null
if (($saved | ConvertTo-Json -Depth 8) -match 'github-pushes') { Write-Host 'CONNECTED. Go back to Claude and say "connected".' -ForegroundColor Green }
else { Write-Host "Fly.io did not save it: $(($saved | ConvertTo-Json -Depth 8 -Compress))" -ForegroundColor Red; exit 1 }

$ErrorActionPreference = 'Stop'
# Download public trust anchors; no account credentials are sent.
$response = Invoke-WebRequest -Uri 'https://pki.goog/roots.pem' -UseBasicParsing
$pem = if ($response.Content -is [byte[]]) { [System.Text.Encoding]::UTF8.GetString($response.Content) } else { [string]$response.Content }
if (-not $pem.Contains('-----BEGIN CERTIFICATE-----')) { throw 'Certificate download did not contain PEM certificates.' }
$destination = Join-Path $PSScriptRoot '../firmware/TacoBellTracker/root_ca.h'
$header = "#pragma once`nconst char ROOT_CA[] PROGMEM = R`"ROOTCA(`n" + $pem + "`n)ROOTCA`";`n"
[System.IO.File]::WriteAllText($destination, $header, [System.Text.UTF8Encoding]::new($false))
Write-Output 'Created firmware/TacoBellTracker/root_ca.h with Google trust anchors.'

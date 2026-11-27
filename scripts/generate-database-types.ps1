$ErrorActionPreference = 'Stop'
$projectRef = 'pkxuxdkgrdnddfcmmiyw'
$generatedTypes = & npx.cmd --yes supabase gen types --project-id $projectRef --schema public
if ($LASTEXITCODE -ne 0) { throw 'Supabase type generation failed. Authenticate the CLI first; the current type file was not overwritten.' }
$destination = Join-Path $PSScriptRoot '../src/types/database.ts'
$text = "// Generated from FITORA Development via Supabase. Do not edit manually.`n" + ($generatedTypes -join "`n") + "`n"
[System.IO.File]::WriteAllText($destination, $text, [System.Text.UTF8Encoding]::new($false))
Write-Output 'Updated src/types/database.ts'

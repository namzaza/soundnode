# สร้าง docs/SoundNode-report.pdf จาก docs/report.html ด้วย Microsoft Edge
# วิธีใช้ (ใน VS Code terminal ที่โฟลเดอร์โครงงาน):  powershell -ExecutionPolicy Bypass -File docs\build-pdf.ps1
$ErrorActionPreference = 'Stop'
$docs = Split-Path -Parent $MyInvocation.MyCommand.Path
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { throw 'ไม่พบ Microsoft Edge' }

# Edge อ่าน path ที่มีอักขระพิเศษ (เช่น —) ไม่ได้ดี จึงคัดลอกไปทำในโฟลเดอร์ชั่วคราวก่อน
$work = Join-Path $env:TEMP 'soundnode-report'
$prof = Join-Path $env:TEMP 'soundnode-report-edge'
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
Copy-Item (Join-Path $docs 'report.html') $work
Copy-Item (Join-Path $docs 'img') $work -Recurse
$pdf = Join-Path $work 'report.pdf'
$url = ([System.Uri](Join-Path $work 'report.html')).AbsoluteUri

$p = Start-Process -FilePath $edge -PassThru -ArgumentList @('--headless', '--disable-gpu', "--user-data-dir=$prof", '--no-pdf-header-footer', '--virtual-time-budget=8000', "--print-to-pdf=$pdf", $url)
for ($i = 0; $i -lt 60 -and -not (Test-Path $pdf); $i++) { Start-Sleep -Milliseconds 500 }
Start-Sleep 1
Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like "*soundnode-report-edge*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
if (-not (Test-Path $pdf)) { throw 'สร้าง PDF ไม่สำเร็จ' }
$out = Join-Path $docs 'SoundNode-report.pdf'
Copy-Item $pdf $out -Force
Write-Host "สร้างแล้ว: $out"

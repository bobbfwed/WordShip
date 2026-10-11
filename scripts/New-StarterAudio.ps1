$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskAudioDirectory = Join-Path $taskRoot 'public\assets\audio\words'
New-Item -ItemType Directory -Path $taskAudioDirectory -Force | Out-Null
$taskNarrator = New-Object System.Speech.Synthesis.SpeechSynthesizer
$taskEntries = @()
try {
  $taskNarrator.SelectVoice('Microsoft David Desktop')
  foreach ($taskWord in @('class', 'black', 'plug', 'what', 'put', 'rug', 'kids')) {
    $taskPath = Join-Path $taskAudioDirectory ($taskWord + '.wav')
    $taskNarrator.SetOutputToWaveFile($taskPath)
    $taskNarrator.Speak($taskWord)
    $taskNarrator.SetOutputToNull()
    $taskEntries += @{
      id = 'bundled-word-' + $taskWord
      path = '/assets/audio/words/' + $taskWord + '.wav'
      transcript = $taskWord
      locale = 'en-US'
      source = 'Windows System.Speech / Microsoft David Desktop'
      kind = 'synthesized_audio_file'
      approval = 'needs_parent_review'
      sha256 = (Get-FileHash -LiteralPath $taskPath -Algorithm SHA256).Hash.ToLowerInvariant()
      mimeType = 'audio/wav'
    }
  }
} finally { $taskNarrator.Dispose() }
$taskJson = ConvertTo-Json -InputObject @($taskEntries) -Depth 4
[System.IO.File]::WriteAllText((Join-Path $taskAudioDirectory 'manifest.json'), $taskJson, [System.Text.UTF8Encoding]::new($false))
Write-Output 'Generated seven whole-word preview recordings; all require parent review.'

# Fetches the pinned dependencies for a Windows build: JUCE and the WebView2 SDK.
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot
$JuceCommit = 'ae9ad0d7bc5f7a96d11c69b23c1560132aadb99a' # 9.0.7, the same as in CMakeLists.txt
$WebViewVersion = '1.0.3485.44' # the version JUCE 9.0.7 recommends
$WebViewHash = 'bc09150b179246ac90189649b13be8e6b11b3ac200e817e18df106e1f3cf489e'

$Juce = Join-Path $Root 'third_party/JUCE'
if (-not (Test-Path "$Juce/CMakeLists.txt")) {
    git init -q $Juce
    git -C $Juce fetch -q --depth 1 https://github.com/juce-framework/JUCE.git $JuceCommit
    if ($LASTEXITCODE -ne 0) { throw 'Could not fetch JUCE' }
    git -C $Juce checkout -q FETCH_HEAD
}

$WebView = Join-Path $Root "third_party/Microsoft.Web.WebView2.$WebViewVersion"
if (-not (Test-Path $WebView)) {
    $Package = Join-Path ([IO.Path]::GetTempPath()) 'webview2.zip'
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$WebViewVersion/microsoft.web.webview2.$WebViewVersion.nupkg" -OutFile $Package
    if ((Get-FileHash $Package -Algorithm SHA256).Hash -ne $WebViewHash) { throw 'The WebView2 package does not match its checksum' }
    Expand-Archive $Package $WebView
    Remove-Item $Package
}

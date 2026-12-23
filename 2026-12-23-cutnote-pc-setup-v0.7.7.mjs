export const setupVersion='0.7.7';
// Tools before v0.7.6 report no version. A newer tool than this page needs no download.
export function connectorCurrent(version){
  if(!/^\d+\.\d+\.\d+$/.test(version??''))return false;
  const running=version.split('.').map(Number),wanted=setupVersion.split('.').map(Number);
  const index=running.findIndex((part,i)=>part!==wanted[i]);
  return index<0||running[index]>wanted[index];
}
export function validateOrigin(value){
  if(typeof value!=='string'||!/^(https?:\/\/)[a-zA-Z0-9.:[\]-]+$/.test(value))throw Error('안전한 사이트 origin이 필요합니다.');
  const url=new URL(value);
  if(url.origin!==value||url.username||url.password||(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))))throw Error('HTTPS 사이트 또는 로컬 개발 주소에서만 받을 수 있습니다.');
  return url.origin;
}
export function validateRelease(manifest,origin){
  validateOrigin(origin);
  if(manifest?.version!==setupVersion||manifest.package?.path!=='/downloads/2026-12-23-Cutnote-PC-v0.7.7.zip'||!/^[a-fA-F0-9]{64}$/.test(manifest.package?.sha256??''))throw Error('PC 연결 도구 배포 정보가 올바르지 않습니다.');
  return {url:new URL(manifest.package.path,origin).href,sha256:manifest.package.sha256.toLowerCase()};
}
// The values stay in validated environment variables, never interpolated into PowerShell code.
export function downloaderPowerShell(){return [
  "$ErrorActionPreference='Stop'",
  "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12",
  "Add-Type -AssemblyName System.IO.Compression.FileSystem",
  "$root=Join-Path $env:LOCALAPPDATA 'Cutnote'",
  "$legacyRoot=Join-Path $env:LOCALAPPDATA 'REA Video'",
  "if(-not(Test-Path -LiteralPath $root) -and (Test-Path -LiteralPath $legacyRoot)){$root=$legacyRoot}",
  "$stage=Join-Path $root ('setup-v0.7.3-'+[guid]::NewGuid().ToString('N'))",
  "$null=New-Item -ItemType Directory -Path $stage",
  "$zip=Join-Path $stage 'pc.zip'",
  "Write-Host 'Downloading PC connection tool...'",
  "Invoke-WebRequest -UseBasicParsing -Uri $env:REA_PACKAGE_URL -OutFile $zip",
  "$stream=[IO.File]::OpenRead($zip); $hasher=[Security.Cryptography.SHA256]::Create(); try{$hash=[BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-','')}finally{$stream.Dispose();$hasher.Dispose()}",
  "if($hash -ne $env:REA_PACKAGE_SHA256){throw 'Package SHA256 mismatch'}",
  "$bundle=Join-Path $stage 'bundle'",
  "$null=New-Item -ItemType Directory -Path $bundle",
  "$prefix=[IO.Path]::GetFullPath($bundle)+[IO.Path]::DirectorySeparatorChar",
  "$archive=[IO.Compression.ZipFile]::OpenRead($zip)",
  "try{foreach($entry in $archive.Entries){$name=$entry.FullName.Replace('/',[IO.Path]::DirectorySeparatorChar); if($name.Contains(':') -or [IO.Path]::IsPathRooted($name) -or (($entry.ExternalAttributes -shr 16) -band 61440) -eq 40960){throw 'Unsafe ZIP entry'}; $target=[IO.Path]::GetFullPath((Join-Path $bundle $name)); if(-not $target.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw 'ZIP path traversal'}; if($entry.Name){$null=New-Item -ItemType Directory -Force -Path ([IO.Path]::GetDirectoryName($target)); [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$target,$false)}else{$null=New-Item -ItemType Directory -Force -Path $target}}}finally{$archive.Dispose()}",
  "$bridgeName=([string][char]0xbe0c)+([string][char]0xb9bf)+([string][char]0xc9c0)",
  "$script=Join-Path (Join-Path $bundle $bridgeName) '2026-11-30-Cutnote-PC-Connect-v0.7.3.ps1'",
  "if(-not(Test-Path -LiteralPath $script -PathType Leaf)){throw 'Bootstrap missing from package'}",
  "& $script -SiteOrigin $env:REA_SITE_ORIGIN -Provider $env:REA_PROVIDER -InstallRoot $root",
  "if(-not $?){throw 'PC setup failed'}"
].join('; ');}
export function generateSetupCmd({origin,provider,manifest}){
  validateOrigin(origin);
  if(!['codex','claude'].includes(provider))throw Error('지원하지 않는 AI 선택입니다.');
  const release=validateRelease(manifest,origin);
  return ['@echo off','setlocal DisableDelayedExpansion','rem Cutnote PC connection tool v0.7.3',`set "REA_SITE_ORIGIN=${origin}"`,`set "REA_PROVIDER=${provider}"`,`set "REA_PACKAGE_URL=${release.url}"`,`set "REA_PACKAGE_SHA256=${release.sha256}"`,'echo Checking and installing missing components only. Progress appears in this window.',`powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "try { ${downloaderPowerShell()} } catch { Write-Host $_ -ForegroundColor Red; exit 1 }"`,'if errorlevel 1 (echo PC setup failed. Review the error above. & pause & exit /b 1)','echo PC connection setup finished. Return to your browser.','endlocal',''].join('\r\n');
}
export function wirePcSetup({button,status,origin,provider,tryConnect,onConnected=()=>{},fetchRelease=()=>fetch('./2026-12-23-cutnote-pc-release-v0.7.7.json',{cache:'no-store'}),save,onDownloaded}){
  button.onclick=async()=>{
    button.disabled=true;
    try{
      validateOrigin(origin());
      if(tryConnect){
        status.textContent='PC 연결을 확인하는 중';
        let connected;try{connected=await tryConnect();}catch{}
        if(connectorCurrent(connected?.connectorVersion)){onConnected(connected);status.textContent='PC에 연결되었습니다.';return;}
      }
      status.textContent='배포 정보를 확인하는 중';
      const response=await fetchRelease();
      if(!response.ok)throw Error('PC 연결 도구 배포 정보를 받을 수 없습니다.');
      const cmd=generateSetupCmd({origin:origin(),provider:provider(),manifest:await response.json()});
      save(cmd,'2026-11-30-Cutnote-PC-Connect-v0.7.3.cmd');
      status.textContent='받은 CMD를 실행하세요. 설치된 항목부터 확인하며 누락·구버전만 보완합니다. 최초 설정 후에는 Windows 로그인 시 백그라운드에서 연결합니다. 이 화면에서는 실제 연결을 확인합니다.';
      onDownloaded();
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  };
}

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'backend'; $frontend = Join-Path $root 'frontend'; $ia = Join-Path $root 'ia'

foreach ($path in @((Join-Path $backend 'package-lock.json'), (Join-Path $frontend 'package-lock.json'), (Join-Path $ia 'requirements.txt'))) {
  if (-not (Test-Path $path)) { throw "No encuentro el proyecto en la ruta esperada: $path" }
}

$logFile = Join-Path $root 'iniciar.log'
Set-Content -Path $logFile -Encoding UTF8 -Value "AbarroTec iniciar.ps1 - $(Get-Date -Format 's') - PowerShell $($PSVersionTable.PSVersion)"
function Write-Log([string]$text) { Add-Content -Path $logFile -Encoding UTF8 -Value "$(Get-Date -Format 'HH:mm:ss') $text" }

function Describe-Secret([string]$v) {
  if ($null -eq $v) { return 'sin valor' }
  $d = ([regex]::Matches($v, '\d')).Count; $l = ([regex]::Matches($v, '[A-Za-z]')).Count
  $sp = ([regex]::Matches($v, '\s')).Count; $na = ([regex]::Matches($v, '[^\x00-\x7F]')).Count
  $sym = $v.Length - $d - $l - $sp - $na
  return "longitud=$($v.Length) dígitos=$d letras=$l símbolos=$sym espacios=$sp no-ASCII=$na"
}

function Read-SecretText([string]$prompt) {
  $secure = Read-Host $prompt -AsSecureString
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
}

function Read-NewSecret([string]$prompt, [int]$min = 8) {
  while ($true) {
    $value = Read-SecretText "$prompt (mínimo $min caracteres)"
    if ($value.Length -ge $min) { return $value }
    Write-Log "Contraseña rechazada en '$prompt': $(Describe-Secret $value) (mínimo $min)"
    Write-Warning "Leí $($value.Length) caracteres y se necesitan al menos $min (los números también cuentan). Intenta de nuevo."
  }
}

function Ask([string]$prompt, [string]$default) {
  $value = Read-Host "$prompt [$default]"
  if ($value) { return $value } else { return $default }
}

function Test-LocalPort([int]$port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $pending = $client.BeginConnect('127.0.0.1', $port, $null, $null)
    if (-not $pending.AsyncWaitHandle.WaitOne(500)) { return $false }
    $client.EndConnect($pending); return $true
  } catch { return $false } finally { $client.Close() }
}

function Start-LocalService([int]$port, [string]$program, [string[]]$arguments, [string]$workingDirectory, [string]$name) {
  if (Test-LocalPort $port) { Write-Host "$name ya está escuchando en el puerto $port."; return }
  Write-Log "Iniciando $name en el puerto $port"
  Start-Process -FilePath $program -ArgumentList $arguments -WorkingDirectory $workingDirectory | Out-Null
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-LocalPort $port) { Write-Host "$name iniciado en el puerto $port."; return }
  }
  throw "$name no respondió en el puerto $port. Revisa la ventana del servicio para ver el error."
}

$mysqlHost = Ask 'Servidor MySQL' '127.0.0.1'
$mysqlPort = 0
if (-not [int]::TryParse((Ask 'Puerto MySQL' '3306'), [ref]$mysqlPort) -or $mysqlPort -lt 1 -or $mysqlPort -gt 65535) { throw 'El puerto de MySQL no es válido.' }
$mysqlAdmin = Ask 'Usuario administrador de MySQL' 'root'
$mysqlAdminPassword = Read-SecretText 'Contraseña de ESE usuario administrador de MySQL (la que ya usas, p. ej. la de root)'
$database = Ask 'Nombre de la base de datos' 'abarrotec_dev'
$databaseUser = Ask 'Usuario de la app para MySQL' 'abarrotec'
Write-Host 'A continuación inventa una contraseña NUEVA para el usuario de la app; el script la creará en MySQL.'
$databasePassword = Read-NewSecret 'Contraseña NUEVA para el usuario MySQL de la app'
$adminUsername = Ask 'Usuario administrador para iniciar sesión en AbarroTec' 'admin'
$adminPassword = Read-NewSecret 'Contraseña para el administrador de AbarroTec'

Write-Log "Entradas: host=$mysqlHost puerto=$mysqlPort adminMySQL=$mysqlAdmin base=$database usuarioApp=$databaseUser usuarioAbarroTec=$adminUsername"
Write-Log "Contraseña admin MySQL: $(Describe-Secret $mysqlAdminPassword)"
Write-Log "Contraseña usuario app MySQL: $(Describe-Secret $databasePassword)"
Write-Log "Contraseña admin AbarroTec: $(Describe-Secret $adminPassword)"

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
$pythonLauncher = Get-Command py.exe -ErrorAction SilentlyContinue
if (-not $nodeCommand -or -not $npmCommand -or -not $pythonLauncher) { throw 'Se requiere Node.js 24+, npm y Python (py.exe) instalados y disponibles en PATH.' }
$nodeVersion = (& $nodeCommand.Source --version).Trim()
Write-Log "Node $nodeVersion; npm $($npmCommand.Source); py $($pythonLauncher.Source)"
if ($nodeVersion -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 24) { throw "Se requiere Node.js 24 o superior. Versión encontrada: $nodeVersion" }

$names = @('SETUP_MYSQL_HOST','SETUP_MYSQL_PORT','SETUP_MYSQL_ADMIN','SETUP_MYSQL_ADMIN_PASSWORD','SETUP_DATABASE','SETUP_DATABASE_USER',
  'SETUP_DATABASE_PASSWORD','SETUP_ADMIN_USERNAME','SETUP_ADMIN_PASSWORD','DB_HOST','DB_PORT','DB_USER','DB_PASSWORD','DB_NAME','DATABASE_URL','SETUP_LOG')
$original = @{}
foreach ($n in $names) { $item = Get-Item "Env:$n" -ErrorAction SilentlyContinue; if ($item) { $original[$n] = $item.Value } }

try {
  $svc = Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^MySQL' -and $_.Status -ne 'Running' } | Select-Object -First 1
  if ($svc) {
    try { Write-Host "Iniciando el servicio $($svc.Name)..."; Start-Service -Name $svc.Name; (Get-Service -Name $svc.Name).WaitForStatus('Running', [TimeSpan]::FromSeconds(30)) }
    catch { Write-Warning "No se pudo iniciar $($svc.Name) (¿falta ejecutar como administrador?). Inícialo a mano si MySQL no responde." }
  }

  foreach ($dir in @($backend, $frontend)) {
    Write-Host "Instalando dependencias de $(Split-Path -Leaf $dir)..."
    Push-Location $dir
    try { & $npmCommand.Source ci; if ($LASTEXITCODE -ne 0) { throw "Falló npm ci en $dir." } } finally { Pop-Location }
  }
  Write-Host 'Instalando dependencias de IA...'
  & $pythonLauncher.Source -m pip install -r (Join-Path $ia 'requirements.txt')
  if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de dependencias de Python.' }

  $env:SETUP_MYSQL_HOST = $mysqlHost; $env:SETUP_MYSQL_PORT = "$mysqlPort"
  $env:SETUP_MYSQL_ADMIN = $mysqlAdmin; $env:SETUP_MYSQL_ADMIN_PASSWORD = $mysqlAdminPassword
  $env:SETUP_DATABASE = $database; $env:SETUP_DATABASE_USER = $databaseUser; $env:SETUP_DATABASE_PASSWORD = $databasePassword
  $env:SETUP_ADMIN_USERNAME = $adminUsername; $env:SETUP_ADMIN_PASSWORD = $adminPassword; $env:SETUP_LOG = $logFile

  Write-Host 'Preparando base de datos, migraciones y cuenta de administrador...'
  Push-Location $backend
  $previous = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try {
    & $nodeCommand.Source 'scripts/setup-local.js' 2>&1 | ForEach-Object { Write-Host "$_"; Write-Log "[setup-local] $_" }
    $exitCode = $LASTEXITCODE
  }
  finally { $ErrorActionPreference = $previous; Pop-Location }
  Write-Log "setup-local terminó con código $exitCode"
  if ($exitCode -ne 0) { throw "Falló la configuración de MySQL. No se inició la aplicación. Detalle en: $logFile" }

  Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
  $env:DB_HOST = $mysqlHost; $env:DB_PORT = "$mysqlPort"; $env:DB_USER = $databaseUser; $env:DB_PASSWORD = $databasePassword; $env:DB_NAME = $database

  Start-LocalService 3000 $nodeCommand.Source @('src/server.js') $backend 'Backend'
  Start-LocalService 5173 $nodeCommand.Source @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1') $frontend 'Frontend'
  Start-LocalService 8001 $pythonLauncher.Source @('-u', 'servidor.py') $ia 'Servicio de IA'

  Write-Host ''
  Write-Host 'AbarroTec está listo: http://127.0.0.1:5173/'
  Write-Host "Usuario de la app: $adminUsername"
  Write-Host 'Las contraseñas no se muestran. Puedes cerrar esta ventana; los servicios siguen ejecutándose.'
  Start-Process 'http://127.0.0.1:5173/'
}
catch {
  Write-Log "ERROR: $($_.Exception.Message)"
  Write-Log ($_ | Out-String)
  Write-Host ''
  Write-Host "Ocurrió un error. El detalle quedó en: $logFile" -ForegroundColor Red
  throw
}
finally {
  foreach ($n in $names) { if ($original.ContainsKey($n)) { Set-Item "Env:$n" $original[$n] } else { Remove-Item "Env:$n" -ErrorAction SilentlyContinue } }
}

# Thiết lập hoặc khởi động SQL Server 2022 tại cổng 1433 cho dự án Mây Beauty.
# Hỗ trợ cả dịch vụ SQL Server trên Windows lẫn Docker container SQL Server 2022 chính thức của Microsoft.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$envPath = Join-Path $root '.env'
$saPassword = 'MayBeauty@2026'

if (Test-Path $envPath) {
    foreach ($line in Get-Content $envPath) {
        if ($line -match '^\s*SQL_PASSWORD\s*=\s*(.+)\s*$') {
            $saPassword = $Matches[1].Trim().Trim('"')
        }
    }
}

$sqlServices = Get-Service | Where-Object { $_.Name -eq 'MSSQLSERVER' -or $_.Name -like 'MSSQL$*' }
if ($sqlServices) {
    foreach ($svc in $sqlServices) {
        if ($svc.Status -ne 'Running') {
            Write-Host "Đang khởi động dịch vụ Windows SQL Server: $($svc.Name)..."
            Start-Service -Name $svc.Name
        } else {
            Write-Host "Dịch vụ Windows SQL Server ($($svc.Name)) đang chạy."
        }
    }
    Write-Host "SQL Server trên Windows đã sẵn sàng. Chạy: npm run dev"
    exit 0
}

if (Get-Command docker -ErrorAction SilentlyContinue) {
    $containerName = 'may-beauty-sql2022'
    $existing = docker ps -a --filter "name=^/${containerName}$" --format "{{.Names}}"
    if ($existing -eq $containerName) {
        Write-Host "Đang khởi động container SQL Server 2022 ($containerName)..."
        docker start $containerName | Out-Null
    } else {
        Write-Host "Chưa cài SQL Server trên Windows. Đang khởi tạo SQL Server 2022 qua Docker tại localhost:1433..."
        docker run -d --name $containerName `
            -e "ACCEPT_EULA=Y" `
            -e "MSSQL_SA_PASSWORD=$saPassword" `
            -e "MSSQL_PID=Developer" `
            -p 1433:1433 `
            -v may_beauty_sql2022_data:/var/opt/mssql `
            mcr.microsoft.com/mssql/server:2022-latest | Out-Null
    }
    Write-Host "Đang chờ SQL Server 2022 khởi động tại 127.0.0.1:1433..."
    Start-Sleep -Seconds 5
    Write-Host "SQL Server 2022 đã sẵn sàng tại 127.0.0.1,1433 (User: sa / Password: $saPassword). Chạy: npm run dev"
    exit 0
}

throw "Không tìm thấy dịch vụ SQL Server 2022 hoặc Docker trên máy. Vui lòng cài đặt SQL Server 2022 (Developer/Express) hoặc bật Docker Desktop."

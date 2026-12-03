; Inno Setup Script - Bộ cài Offline Windows cho Quản lý Đối tượng & Địa bàn
; Đóng gói ứng dụng desktop WebView2 + Runtime nội bộ + Hủy kích hoạt khi gỡ cài đặt

#define MyAppName "Quản lý Đối tượng & Địa bàn"
#define MyAppVersion "1.0.2"
#define MyAppExeName "QuanLyDoiTuong.exe"

[Setup]
AppId={{8F6D1F74-2A9E-4B18-9A41-2C6D8A5F1002}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
DefaultDirName={autopf}\QuanLyDoiTuong
DefaultGroupName={#MyAppName}
DisableProgramGroupPage=yes
OutputDir=output
OutputBaseFilename=CaiDat_QuanLyDoiTuong_Offline_v{#MyAppVersion}
SetupIconFile=..\public\favicon.ico
UninstallDisplayIcon={app}\{#MyAppExeName}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Tạo biểu tượng trên màn hình Desktop"; GroupDescription: "Tùy chọn biểu tượng:"

[Files]
; File thực thi WebView2 Desktop (.NET 8 Self-Contained)
Source: "publish\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
; Mã nguồn server & bản build React (npm run build)
Source: "..\dist\*"; DestDir: "{app}\app\dist"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\server.ts"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "..\package.json"; DestDir: "{app}\app"; Flags: ignoreversion
Source: "..\node_modules\*"; DestDir: "{app}\app\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs
; Bộ cài WebView2 Offline Bootstrapper (nếu đóng gói cho máy Windows chưa có sẵn)
; Source: "redist\MicrosoftEdgeWebView2RuntimeInstallerX64.exe"; DestDir: "{tmp}"; Flags: deleteafterinstall

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; IconFilename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[UninstallRun]
; Xóa dữ liệu kích hoạt và phiên WebView2 khi gỡ phần mềm để cài lại bắt buộc kích hoạt lại
Filename: "{app}\{#MyAppExeName}"; Parameters: "--uninstall-cleanup"; Flags: runhidden waituntilterminated

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\QuanLyDoiTuong"
Type: files; Name: "{app}\app\.data\device-activation.json"
Type: filesandordirs; Name: "{app}\app\.data"

# Đóng gói Desktop Windows (WebView2) — Quản lý Đối tượng & Địa bàn

Thư mục này chứa lớp vỏ desktop Windows sử dụng **Microsoft Edge WebView2** để chạy ứng dụng **Quản lý Đối tượng & Địa bàn** trong một cửa sổ Windows độc lập, hỗ trợ đóng gói bộ cài offline.

## 1. Bảo mật WebView2 đã tích hợp (`MainForm.cs`)
- **Giới hạn địa chỉ nội bộ**: Sự kiện `NavigationStarting` chỉ cho phép điều hướng tới đúng địa chỉ loopback `http://127.0.0.1:<port>` do chính ứng dụng khởi chạy (`HOST=127.0.0.1`).
- **Tách liên kết ngoài sang trình duyệt mặc định**: Sự kiện `NewWindowRequested`, `NavigationStarting` và kênh `WebMessageReceived` (`OPEN_EXTERNAL_URL`) tự động chuyển các liên kết ngoài (`openstreetmap.org`, website, Zalo...) sang trình duyệt mặc định của Windows (`UseShellExecute = true`), tách hoàn toàn khỏi phiên làm việc hồ sơ.
- **Khóa công cụ trình duyệt**: Tắt `AreDevToolsEnabled`, `AreDefaultContextMenusEnabled`, `IsStatusBarEnabled`, `AreBrowserAcceleratorKeysEnabled`, `IsPasswordAutosaveEnabled`, và `IsGeneralAutofillEnabled`.

## 2. Quản lý dữ liệu phiên & Thư mục WebView2 riêng (`Program.cs`, `MainForm.cs`)
- **Thư mục dữ liệu riêng**: Cấu hình `userDataFolder` tại `%LocalAppData%\QuanLyDoiTuong\WebView2Data`, tách biệt hoàn toàn với trình duyệt Edge/Chrome của người dùng.
- **Khóa phiên khi đóng rồi mở lại cửa sổ**:
  - Trạng thái mở khóa phiên được lưu trong `sessionStorage` (`ward_police_active_window_session_v1`) và tự hủy khi đóng cửa sổ.
  - Khi đóng cửa sổ (`FormClosing`), host WebView2 gửi thông điệp `LOCK_SESSION` về ứng dụng React, xóa toàn bộ cookie phiên (`DeleteAllCookies()`) và xóa `sessionStorage` để lần mở cửa sổ tiếp theo **luôn khóa phiên và yêu cầu đăng nhập lại**.

## 3. Kích hoạt lại khi gỡ phần mềm trên thiết bị đã kích hoạt
- Khi kích hoạt lần đầu bằng mật khẩu nhà phát triển, máy chủ ghi nhận mã cài đặt tại `.data/device-activation.json` và đồng bộ với trình duyệt/WebView2.
- Khi gỡ cài đặt qua bộ cài Windows (`installer.iss`), tác vụ `--uninstall-cleanup` và `[UninstallDelete]` xóa toàn bộ `%LocalAppData%\QuanLyDoiTuong` và `.data\device-activation.json`. Nếu cài lại trên cùng thiết bị, phần mềm sẽ phát hiện trạng thái đã gỡ và **bắt buộc xác thực kích hoạt lại**.

## 4. Hướng dẫn đóng gói bộ cài offline trên Windows
1. Cài **.NET 8 SDK** và **Inno Setup 6** trên máy Windows đóng gói.
2. Tại thư mục gốc dự án, build giao diện web:
   ```bash
   npm install
   npm run build
   ```
3. Build ứng dụng desktop WebView2:
   ```powershell
   dotnet publish desktop-webview2\QuanLyDoiTuong.Desktop.csproj -c Release -r win-x64 -o desktop-webview2\publish
   ```
4. Mở `desktop-webview2\installer.iss` bằng **Inno Setup** và nhấn **Compile** để tạo file bộ cài offline `.exe`.

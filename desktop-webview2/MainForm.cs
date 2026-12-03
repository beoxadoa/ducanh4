using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace QuanLyDoiTuong.Desktop;

public sealed class MainForm : Form
{
    private readonly WebView2 _webView = new();
    private Process? _backendProcess;
    private int _localPort;
    private string _allowedOrigin = string.Empty;
    private bool _closingHandled;

    public MainForm()
    {
        Text = "Quản lý Đối tượng & Địa bàn";
        Width = 1366;
        Height = 840;
        MinimumSize = new Size(1024, 680);
        StartPosition = FormStartPosition.CenterScreen;

        _webView.Dock = DockStyle.Fill;
        Controls.Add(_webView);

        Load += MainForm_Load;
        FormClosing += MainForm_FormClosing;
    }

    private async void MainForm_Load(object? sender, EventArgs e)
    {
        try
        {
            _localPort = FindFreeLoopbackPort();
            _allowedOrigin = $"http://127.0.0.1:{_localPort}";

            StartLocalBackend(_localPort);
            await WaitForLocalBackendAsync(_allowedOrigin);
            await InitializeIsolatedWebViewAsync();
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                $"Không thể khởi động cửa sổ Quản lý Đối tượng & Địa bàn:\n{ex.Message}",
                "Lỗi khởi động",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error
            );
            Close();
        }
    }

    private async Task InitializeIsolatedWebViewAsync()
    {
        var userDataFolder = Program.GetWebView2UserDataFolder();
        Directory.CreateDirectory(userDataFolder);

        var envOptions = new CoreWebView2EnvironmentOptions(
            additionalBrowserArguments: "--disable-features=msEdgeSignIn,PasswordManagerOnboarding"
        );

        var environment = await CoreWebView2Environment.CreateAsync(
            browserExecutableFolder: null,
            userDataFolder: userDataFolder,
            options: envOptions
        );

        await _webView.EnsureCoreWebView2Async(environment);

        var core = _webView.CoreWebView2;

        // Hardened WebView2 settings
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.AreDefaultContextMenusEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.AreBrowserAcceleratorKeysEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.Settings.IsScriptEnabled = true;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.UserAgent = $"{core.Settings.UserAgent} QuanLyDoiTuongDesktop/1.0.2";

        // Strict internal origin confinement
        core.NavigationStarting += Core_NavigationStarting;
        core.NewWindowRequested += Core_NewWindowRequested;
        core.WebMessageReceived += Core_WebMessageReceived;

        core.Navigate(_allowedOrigin);
    }

    private void Core_NavigationStarting(object? sender, CoreWebView2NavigationStartingEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(e.Uri) || e.Uri.Equals("about:blank", StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        if (IsAllowedInternalUrl(e.Uri))
        {
            return;
        }

        // Block any navigation outside internal localhost app origin and hand off to default browser
        e.Cancel = true;
        OpenInDefaultWindowsBrowser(e.Uri);
    }

    private void Core_NewWindowRequested(object? sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!string.IsNullOrWhiteSpace(e.Uri) && !IsAllowedInternalUrl(e.Uri))
        {
            OpenInDefaultWindowsBrowser(e.Uri);
        }
    }

    private void Core_WebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var root = doc.RootElement;
            if (!root.TryGetProperty("type", out var typeProp)) return;
            var msgType = typeProp.GetString();

            if (string.Equals(msgType, "OPEN_EXTERNAL_URL", StringComparison.Ordinal) &&
                root.TryGetProperty("url", out var urlProp))
            {
                var targetUrl = urlProp.GetString();
                if (!string.IsNullOrWhiteSpace(targetUrl) && !IsAllowedInternalUrl(targetUrl))
                {
                    OpenInDefaultWindowsBrowser(targetUrl);
                }
            }
        }
        catch
        {
            // Ignore malformed messages
        }
    }

    private bool IsAllowedInternalUrl(string rawUrl)
    {
        if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri)) return false;
        if (!string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }
        return string.Equals(uri.Host, "127.0.0.1", StringComparison.OrdinalIgnoreCase) &&
               uri.Port == _localPort;
    }

    private static void OpenInDefaultWindowsBrowser(string rawUrl)
    {
        if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri)) return;
        if (!string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(uri.Scheme, Uri.UriSchemeHttp, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        Process.Start(new ProcessStartInfo
        {
            FileName = uri.ToString(),
            UseShellExecute = true,
        });
    }

    private async void MainForm_FormClosing(object? sender, FormClosingEventArgs e)
    {
        if (_closingHandled)
        {
            StopLocalBackend();
            return;
        }

        e.Cancel = true;
        _closingHandled = true;

        try
        {
            if (_webView.CoreWebView2 != null)
            {
                // Lock active session and clear transient session cookies before closing window
                _webView.CoreWebView2.PostWebMessageAsJson("{\"type\":\"LOCK_SESSION\"}");
                _webView.CoreWebView2.CookieManager.DeleteAllCookies();
                await _webView.CoreWebView2.ExecuteScriptAsync(
                    "try { sessionStorage.clear(); } catch (e) {}"
                );
            }
        }
        catch
        {
            // Best-effort session cleanup
        }
        finally
        {
            StopLocalBackend();
            Close();
        }
    }

    private void StartLocalBackend(int port)
    {
        var baseDir = AppContext.BaseDirectory;
        var bundledNode = Path.Combine(baseDir, "runtime", "node.exe");
        var nodeExe = File.Exists(bundledNode) ? bundledNode : "node";
        var serverEntry = Path.Combine(baseDir, "app", "server.ts");

        var startInfo = new ProcessStartInfo
        {
            FileName = nodeExe,
            Arguments = $"--import tsx \"{serverEntry}\"",
            WorkingDirectory = Path.Combine(baseDir, "app"),
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
        };
        startInfo.Environment["NODE_ENV"] = "production";
        startInfo.Environment["HOST"] = "127.0.0.1";
        startInfo.Environment["PORT"] = port.ToString();

        _backendProcess = Process.Start(startInfo);
    }

    private static async Task WaitForLocalBackendAsync(string baseUrl)
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromMilliseconds(500) };
        for (int attempt = 0; attempt < 40; attempt++)
        {
            try
            {
                var resp = await client.GetAsync($"{baseUrl}/api/auth/activation-status");
                if (resp.IsSuccessStatusCode) return;
            }
            catch
            {
                // Server still booting
            }
            await Task.Delay(150);
        }
        throw new TimeoutException("Máy chủ nội bộ không phản hồi trên 127.0.0.1.");
    }

    private void StopLocalBackend()
    {
        try
        {
            if (_backendProcess != null && !_backendProcess.HasExited)
            {
                _backendProcess.Kill(entireProcessTree: true);
                _backendProcess.Dispose();
                _backendProcess = null;
            }
        }
        catch
        {
            // Ignore shutdown errors
        }
    }

    private static int FindFreeLoopbackPort()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        return ((IPEndPoint)listener.LocalEndpoint).Port;
    }
}

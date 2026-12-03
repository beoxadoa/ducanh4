using System;
using System.IO;
using System.Threading;
using System.Windows.Forms;

namespace QuanLyDoiTuong.Desktop;

internal static class Program
{
    private const string AppMutexName = @"Local\QuanLyDoiTuong_DiaBan_SingleInstance";

    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Length > 0 && string.Equals(args[0], "--uninstall-cleanup", StringComparison.OrdinalIgnoreCase))
        {
            PerformUninstallCleanup();
            return;
        }

        using var mutex = new Mutex(true, AppMutexName, out bool createdNew);
        if (!createdNew)
        {
            MessageBox.Show(
                "Phần mềm Quản lý Đối tượng & Địa bàn đang chạy trong một cửa sổ khác.",
                "Quản lý Đối tượng & Địa bàn",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information
            );
            return;
        }

        ApplicationConfiguration.Initialize();
        Application.Run(new MainForm());
    }

    internal static string GetAppDataRoot()
    {
        return Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "QuanLyDoiTuong"
        );
    }

    internal static string GetWebView2UserDataFolder()
    {
        return Path.Combine(GetAppDataRoot(), "WebView2Data");
    }

    private static void PerformUninstallCleanup()
    {
        try
        {
            var appDataRoot = GetAppDataRoot();
            if (Directory.Exists(appDataRoot))
            {
                Directory.Delete(appDataRoot, recursive: true);
            }

            var installDir = AppContext.BaseDirectory;
            var activationFile = Path.Combine(installDir, ".data", "device-activation.json");
            if (File.Exists(activationFile))
            {
                File.Delete(activationFile);
            }
        }
        catch
        {
            // Best-effort cleanup during uninstallation
        }
    }
}

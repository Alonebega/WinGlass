using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Windows;
using Microsoft.Web.WebView2.Core;
using WinGlass.Bridge;
using WinGlass.Services;

namespace WinGlass;

public partial class MainWindow : Window
{
    private readonly AppBridge _bridge;

    public MainWindow()
    {
        InitializeComponent();
        var data = new AppDataStore();
        _bridge = new AppBridge(this, data);
        Loaded += OnLoaded;
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        try
        {
            await AppWebView.EnsureCoreWebView2Async();
            AppWebView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            AppWebView.CoreWebView2.Settings.AreDevToolsEnabled = false;
            AppWebView.CoreWebView2.Settings.IsStatusBarEnabled = false;
            AppWebView.CoreWebView2.Settings.IsZoomControlEnabled = false;
            AppWebView.CoreWebView2.WebMessageReceived += OnWebMessageReceived;
            var html = Path.Combine(AppContext.BaseDirectory, "UI", "index.html");
            if (!File.Exists(html))
                throw new FileNotFoundException("UI/index.html was not found.", html);
            AppWebView.Source = new Uri(html);
        }
        catch (Exception ex)
        {
            MessageBox.Show(this,
                "راه‌اندازی رابط WinGlass ناموفق بود. مطمئن شوید Microsoft Edge WebView2 Runtime نصب است.\n\n" + ex.Message,
                "WinGlass", MessageBoxButton.OK, MessageBoxImage.Error);
        }
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var response = await _bridge.HandleAsync(doc.RootElement);
            AppWebView.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(response, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
        }
        catch (Exception ex)
        {
            AppWebView.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new
            {
                type = "error",
                message = ex.Message
            }));
        }
    }
}

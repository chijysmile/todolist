// 7za.exe shim：转发给同目录 7za-real.exe。
// 唯一用途：winCodeSign 归档里的 darwin 软链在 Windows 普通权限下建不出来，
// 7-Zip 解压后 exit=2（"Cannot create symbolic link"），但 Windows 构建根本
// 用不到 darwin 内容，其余文件都已解出。shim 检测 stderr 含 "symbolic link"
// 且退出码为 2 时按成功(0)放行，让 electron-builder 继续。
// 一次性垫片：npm 重装 node_modules 后 7zip-bin 会覆盖 7za.exe，需重新打垫片。
using System;
using System.Diagnostics;
using System.IO;
using System.Text;

class Shim7za
{
    static string Quote(string s)
    {
        if (s.Length == 0) return "\"\"";
        if (s.IndexOf(' ') < 0 && s.IndexOf('"') < 0) return s;
        return "\"" + s.Replace("\"", "\\\"") + "\"";
    }

    static int Main(string[] args)
    {
        string real = Path.Combine(AppContext.BaseDirectory, "7za-real.exe");
        if (!File.Exists(real))
        {
            Console.Error.WriteLine("[7za-shim] 7za-real.exe not found: " + real);
            return 1;
        }
        var sb = new StringBuilder();
        foreach (string a in args)
        {
            if (sb.Length > 0) sb.Append(' ');
            sb.Append(Quote(a));
        }
        var psi = new ProcessStartInfo(real, sb.ToString())
        {
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        using (var p = Process.Start(psi))
        {
            string outp = p.StandardOutput.ReadToEnd();
            string err = p.StandardError.ReadToEnd();
            p.WaitForExit();
            Console.Out.Write(outp);
            Console.Error.Write(err);
            int rc = p.ExitCode;
            // 软链失败(2)但实际解压成功 → 放行；其余退出码原样透传
            if (rc == 2 && err.IndexOf("symbolic link", StringComparison.OrdinalIgnoreCase) >= 0)
                rc = 0;
            return rc;
        }
    }
}

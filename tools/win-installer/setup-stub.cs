// UX-R5-02 원터치 설치 프로그램(사용자 2026-11-20 15:29): exe 하나 — 두 번 누르면 안에 든 파일(앱 ZIP · install.ps1 · 라이선스)을
// 임시 폴더에 꺼내 install.ps1을 숨김 창으로 돌리고(진행은 작은 설치 창), 끝나면 임시 폴더를 지운다. 관리자 권한 없음.
// 만들기: Windows에 들어 있는 .NET Framework csc.exe로 컴파일(make-setup.ps1) — 새로 설치하는 도구 없음.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;

static class RenatSetup {
  [STAThread]
  static int Main(string[] argv) {
    string dir = Path.Combine(Path.GetTempPath(), "renat-setup-" + Guid.NewGuid().ToString("N").Substring(0, 8));
    try {
      Directory.CreateDirectory(dir);
      Assembly me = Assembly.GetExecutingAssembly();
      foreach (string name in me.GetManifestResourceNames()) {
        using (Stream src = me.GetManifestResourceStream(name))
        using (FileStream dst = File.Create(Path.Combine(dir, name))) { src.CopyTo(dst, 1 << 20); }
      }
      ProcessStartInfo si = new ProcessStartInfo("powershell.exe",
        "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + Path.Combine(dir, "install.ps1") + "\" " + string.Join(" ", Array.ConvertAll(argv, a => a.IndexOf(' ') >= 0 ? "\"" + a + "\"" : a))); // 시험용 손잡이(-Dest · -NoShortcuts · -NoLaunch)를 그대로 넘김 — 보통은 없음
      si.UseShellExecute = false; si.CreateNoWindow = true; si.WorkingDirectory = dir;
      using (Process p = Process.Start(si)) { p.WaitForExit(); return p.ExitCode; }
    } catch (Exception e) {
      System.Windows.Forms.MessageBox.Show("설치 파일을 꺼내지 못했어요.\n\n" + e.Message, "Renat Table 설치");
      return 1;
    } finally {
      try { Directory.Delete(dir, true); } catch { }
    }
  }
}

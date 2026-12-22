using System;
using System.Runtime.InteropServices;
using System.Text;
using System.IO;
using System.Collections.Generic;

// P60: 导出 CPU 设备能力(DEV_ 41 个)为 JSON,供 plc-gen 生成链路做容量自检。
//
// 用法: devicecaps.exe <outJson>
//
// 实测结论(2026-12-10,P59 探针):
//   · DEV_ 系列**不需要打开工程**:PRJ_Open 失败(0xA00003EA)时返回值与打开成功时
//     **逐项完全相同**;template.smart(DEM)与 q1.smart(SH3,SR60)也完全相同。
//   · 换 CPU 型号(把容器里 ST40 改成 SR20/SR60)返回值同样不变。
//   ⇒ 这组值是 MicroWIN 的**全局设备能力基线**(不随项目/型号变化),
//     用途是"把项目里的硬编码容量假设换成可执行出处",不是"按型号查容量"。
//   · 因此本程序**不加载工程**,只起 COM 服务后直接取数,省掉 3 秒 PRJ_Open。
class P60
{
    const string INSTALL = @"D:\smart200";

    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool SetDllDirectory(string p);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryEx(string p, IntPtr h, uint f);
    [DllImport("kernel32", CharSet = CharSet.Ansi)] static extern IntPtr GetModuleHandle(string n);
    [DllImport("kernel32", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr h, string n);
    [DllImport("kernel32")] static extern IntPtr GetProcAddress(IntPtr h, IntPtr o);
    [DllImport("kernel32")] static extern int SetThreadLocale(int l);
    [DllImport("ole32")] static extern int CoInitializeEx(IntPtr p, uint c);
    [DllImport("user32")] static extern bool PeekMessage(out MSG m, IntPtr h, uint a, uint b, uint r);
    [DllImport("user32")] static extern bool TranslateMessage(ref MSG m);
    [DllImport("user32")] static extern IntPtr DispatchMessage(ref MSG m);

    [StructLayout(LayoutKind.Sequential)]
    struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public int x, y; }

    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void ThisCtor(IntPtr s, IntPtr p);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int Cdecl1(IntPtr a);
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int Cdecl4(IntPtr a, IntPtr b, IntPtr c, IntPtr d);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int F1(IntPtr a);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int F2(IntPtr a, IntPtr b);

    const uint ALT = 0x8;
    static IntPtr hExec, pCtor;

    static void Pump() { MSG m; while (PeekMessage(out m, IntPtr.Zero, 0, 0, 1)) { TranslateMessage(ref m); DispatchMessage(ref m); } }
    static IntPtr MakeCS(string s)
    {
        IntPtr buf = Marshal.AllocHGlobal(16);
        for (int i = 0; i < 16; i++) Marshal.WriteByte(buf, i, 0);
        IntPtr psz = Marshal.StringToHGlobalAnsi(s);
        try { ((ThisCtor)Marshal.GetDelegateForFunctionPointer(pCtor, typeof(ThisCtor)))(buf, psz); }
        finally { Marshal.FreeHGlobal(psz); }
        return buf;
    }
    static IntPtr Buf(int n, byte fill) { IntPtr p = Marshal.AllocHGlobal(n); for (int i = 0; i < n; i++) Marshal.WriteByte(p, i, fill); return p; }

    // ---- 单出参:名字 → 实测值;失败记 -1 ----
    static readonly string[] ONE_OUT = {
        "DEV_GetAIMemBytes", "DEV_GetAQMemBytes", "DEV_GetIMemBytes", "DEV_GetLadMemWords",
        "DEV_GetLinearPTOClockSpeed", "DEV_GetMMemBytes", "DEV_GetMaxInterruptRoutines",
        "DEV_GetMaxSubroutines", "DEV_GetNumHSCs", "DEV_GetNumPorts", "DEV_GetNumRecipes",
        "DEV_GetNumRetentiveMemBytes", "DEV_GetOnBoardAIMemBytes", "DEV_GetOnBoardAQMemBytes",
        "DEV_GetQMemBytes", "DEV_GetTotalPIDs", "DEV_GetVMemBytes",
    };
    static readonly string[] ONE_OUT_BOOL = {
        "DEV_IsAutoTuneSupported", "DEV_IsDSTSupported", "DEV_IsDataBlockSupported",
        "DEV_IsDownloadSupported", "DEV_IsExecutionStatusSupported", "DEV_IsForceSupported",
        "DEV_IsLinearPTOSupported", "DEV_IsMultipleScanSupported", "DEV_IsPowerupResetSupported",
        "DEV_IsReadTODSupported", "DEV_IsReadVarSupported", "DEV_IsResetScanSupported",
        "DEV_IsSTLStatusSupported", "DEV_IsStartSupported", "DEV_IsStopSupported",
        "DEV_IsUploadSupported", "DEV_IsWriteAnyModeSupported", "DEV_IsWriteMCSupported",
        "DEV_IsWriteTODSupported", "DEV_IsWriteVarSupported",
    };

    static string Mangle(string bare)
    {
        // 单出参统一签名 ?NAME@@YGJAAH@Z(int* 出参);无参同名变体不存在(已按导出表核对)
        return "?" + bare + "@@YGJAAH@Z";
    }

    static void Main(string[] args)
    {
        // ★ 输出策略(2026-12-10 实测教训):
        //   本进程加载 MicroWIN 的 DLL 之后,写文件只在**部分目录**成功 ——
        //   exe 同目录、plc-gen 下可写;写到 %TEMP% 或 D:\smart200 会抛
        //   未捕获异常(连日志都写不出来,stderr 只剩"无法打印异常字符串")。
        //   所以:①JSON 一律打到 stdout(调用方读管道,不依赖文件)
        //        ②同时写一份到 exe 同目录(恒可写)作为兜底
        string outPath = args.Length >= 1 ? args[0]
            : Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "devicecaps.out.json");
        // ★ 日志固定写到 exe 同目录:实测把日志跟着输出路径走时,输出到
        //   %TEMP% 或 D:\smart200 会连日志都写不出来(目录策略/权限),
        //   导致"崩在哪"完全看不见。exe 同目录恒可写。
        string logp = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "devicecaps.log");
        try { if (File.Exists(logp)) File.Delete(logp); } catch { }
        Action<string> L = (s) => { try { File.AppendAllText(logp, s + "\r\n", new UTF8Encoding(false)); } catch { } };
        L("START args=" + string.Join("|", args) + " cwd=" + Environment.CurrentDirectory);
        var ints = new Dictionary<string, int>();
        var bools = new Dictionary<string, int>();
        var errors = new List<string>();
        string fatal = null;

        try
        {
            SetThreadLocale(0x804); CoInitializeEx(IntPtr.Zero, 0);
            SetDllDirectory(INSTALL); Environment.CurrentDirectory = INSTALL;
            string[] d = { "executive.dll","regmgr.dll","evtmgr.dll","Res409.dll","res404.dll","res804.dll",
                           "Interface Classes.dll","systemdata.dll","compilers.dll","datamanagers.dll",
                           "objectmanagers.dll","storeretrieveverify.dll" };
            foreach (string x in d)
            {
                IntPtr h = LoadLibraryEx(Path.Combine(INSTALL, x), IntPtr.Zero, ALT);
                if (h == IntPtr.Zero) errors.Add("LoadLibrary failed: " + x);
                else if (x == "executive.dll") hExec = h;
            }
            if (hExec == IntPtr.Zero) throw new Exception("executive.dll not loaded (check " + INSTALL + ")");
            L("dlls loaded");
            pCtor = GetProcAddress(GetModuleHandle("mfc140.dll"), (IntPtr)310);
            if (pCtor == IntPtr.Zero) throw new Exception("mfc140.dll!310 (CString this-ctor) not found");

            var fCom = (Cdecl1)Marshal.GetDelegateForFunctionPointer(
                GetProcAddress(hExec, "?SYS_CreateCOMServers@@YGJAAV?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@@Z"),
                typeof(Cdecl1));
            L("pCtor ok, before COMServers");
            int hrCom = fCom(MakeCS("MWSMART"));
            L("COMServers hr=0x" + ((uint)hrCom).ToString("X8"));
            if (hrCom != 0) errors.Add("SYS_CreateCOMServers hr=0x" + ((uint)hrCom).ToString("X8"));
            Pump();

            // ★ 关键(2026-12-10 实测):DEV_ 系列在**从未调用过 PRJ_Open** 的进程里会直接崩溃。
            //   调一次即可,且**不需要打开成功** —— 传不存在的路径(hr=0xA00003EA)后
            //   DEV_ 返回值与打开真工程时逐项相同。这里刻意不打开任何工程文件,
            //   以免触碰模板/产物。
            var fOpen = (Cdecl4)Marshal.GetDelegateForFunctionPointer<Cdecl4>(GetProcAddress(hExec, "?PRJ_Open@@YAJABV?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@00PAG@Z"));
            string dummy = Path.Combine(Path.GetTempPath(), "devicecaps_none.smart");
            int hrOpen = fOpen(MakeCS(dummy), MakeCS(""), MakeCS(""), MakeCS(dummy));
            L("PRJ_Open(假路径) hr=0x" + ((uint)hrOpen).ToString("X8"));
            Pump();

            L("Pump done, ONE_OUT " + ONE_OUT.Length);
            foreach (string bare in ONE_OUT)
            {
                L("  " + bare);
                IntPtr p = GetProcAddress(hExec, Mangle(bare));
                if (p == IntPtr.Zero) { errors.Add("missing export " + bare); continue; }
                IntPtr o = Buf(8, 0xCD);
                int hr = ((F1)Marshal.GetDelegateForFunctionPointer(p, typeof(F1)))(o);
                if (hr != 0) { errors.Add(bare + " hr=0x" + ((uint)hr).ToString("X8")); continue; }
                ints[bare.Substring(4)] = Marshal.ReadInt32(o, 0);
            }
            L("ONE_OUT done, ONE_OUT_BOOL " + ONE_OUT_BOOL.Length);
            foreach (string bare in ONE_OUT_BOOL)
            {
                L("  " + bare);
                IntPtr p = GetProcAddress(hExec, Mangle(bare));
                if (p == IntPtr.Zero) { errors.Add("missing export " + bare); continue; }
                IntPtr o = Buf(8, 0xCD);
                int hr = ((F1)Marshal.GetDelegateForFunctionPointer(p, typeof(F1)))(o);
                if (hr != 0) { errors.Add(bare + " hr=0x" + ((uint)hr).ToString("X8")); continue; }
                bools[bare.Substring(4)] = Marshal.ReadInt32(o, 0);
            }
            L("bool done");
            // 双出参
            {
                IntPtr p = GetProcAddress(hExec, "?DEV_GetNumDataLogsAndMaxRecordSize@@YGJAAH0@Z");
                if (p == IntPtr.Zero) errors.Add("missing export DEV_GetNumDataLogsAndMaxRecordSize");
                else
                {
                    IntPtr a = Buf(8, 0xCD), b = Buf(8, 0xCD);
                    int hr = ((F2)Marshal.GetDelegateForFunctionPointer(p, typeof(F2)))(a, b);
                    if (hr != 0) errors.Add("DEV_GetNumDataLogsAndMaxRecordSize hr=0x" + ((uint)hr).ToString("X8"));
                    else { ints["NumDataLogs"] = Marshal.ReadInt32(a, 0); ints["MaxDataLogRecordSize"] = Marshal.ReadInt32(b, 0); }
                }
            }
            // 带入参(取第 0 路作代表值)
            {
                IntPtr p = GetProcAddress(hExec, "?DEV_GetNumHSCModes@@YGJHAAH@Z");
                if (p == IntPtr.Zero) errors.Add("missing export DEV_GetNumHSCModes");
                else
                {
                    IntPtr o = Buf(8, 0xCD);
                    int hr = ((F2)Marshal.GetDelegateForFunctionPointer(p, typeof(F2)))((IntPtr)0, o);
                    if (hr != 0) errors.Add("DEV_GetNumHSCModes hr=0x" + ((uint)hr).ToString("X8"));
                    else ints["NumHSCModes"] = Marshal.ReadInt32(o, 0);
                }
            }
        }
        catch (Exception e) { fatal = e.GetType().Name + ": " + e.Message; }

        var sb = new StringBuilder();
        sb.Append("{\r\n");
        sb.Append("  \"ok\": ").Append(fatal == null ? "true" : "false").Append(",\r\n");
        if (fatal != null) sb.Append("  \"fatal\": ").Append(Q(fatal)).Append(",\r\n");
        sb.Append("  \"ints\": {");
        bool first = true;
        foreach (var kv in ints) { sb.Append(first ? "\r\n" : ",\r\n").Append("    ").Append(Q(kv.Key)).Append(": ").Append(kv.Value); first = false; }
        sb.Append(ints.Count > 0 ? "\r\n  },\r\n" : "},\r\n");
        sb.Append("  \"bools\": {");
        first = true;
        foreach (var kv in bools) { sb.Append(first ? "\r\n" : ",\r\n").Append("    ").Append(Q(kv.Key)).Append(": ").Append(kv.Value); first = false; }
        sb.Append(bools.Count > 0 ? "\r\n  },\r\n" : "},\r\n");
        sb.Append("  \"errors\": [");
        for (int i = 0; i < errors.Count; i++) sb.Append(i == 0 ? "\r\n" : ",\r\n").Append("    ").Append(Q(errors[i]));
        sb.Append(errors.Count > 0 ? "\r\n  ]\r\n" : "]\r\n");
        sb.Append("}\r\n");

        string json = sb.ToString();
        // 文件兜底:失败不致命(实测某些目录写不了)
        try { File.WriteAllText(outPath, json, new UTF8Encoding(false)); }
        catch (Exception we) { L("WriteFile failed: " + we.GetType().Name + " @ " + outPath); }
        // 主通道:stdout
        Console.Out.Write(json);
        Console.Out.Flush();
    }

    static string Q(string s)
    {
        var b = new StringBuilder("\"");
        foreach (char c in s)
        {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < ' ') b.Append(' ');
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
}

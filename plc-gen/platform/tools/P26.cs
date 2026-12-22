using System;
using System.Runtime.InteropServices;
using System.Text;
using System.IO;

// P26: 对已有的 .smart 产物建 I/O 变量表并按名字映射命名,然后保存。
// 参数: <prjAbs> <nameMapFile> [rows]
//   行格式沿用 p12map.txt:  I|bitIndex|name   Q|bitIndex|name
//   ⚠️ prjAbs 必须是纯 ASCII 路径(PRJ_Open 用 ANSI CString,中文路径会返回 0xA00003EA/3E9)
class P26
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
    [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int CdeclVoid();
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SymCreate(IntPtr id);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SymRows(IntPtr id, IntPtr n);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SymSetName(IntPtr id, ushort row, IntPtr cs);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SymInsertRow(IntPtr id, ushort row, ushort count);

    const uint ALT = 0x8;
    static IntPtr hExec, pCtor;
    static void Say(string s) { Console.WriteLine(s); Console.Out.Flush(); }
    static IntPtr F(string n) { IntPtr p = GetProcAddress(hExec, n); if (p == IntPtr.Zero) Say("!! 缺导出: " + n); return p; }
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
    static string HR(int hr) { return "0x" + ((uint)hr).ToString("X8"); }

    static void Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;
        if (args.Length < 2) { Say("usage: P26 <prjAbs> <nameMapFile> [rows]"); return; }
        string prj = args[0];
        string nameMap = args[1];
        int wantRows = args.Length > 2 ? int.Parse(args[2]) : 0;
        if (!File.Exists(prj)) { Say("!! 工程不存在: " + prj); return; }
        Say("PRJ=" + prj);

        SetThreadLocale(0x804); CoInitializeEx(IntPtr.Zero, 0);
        SetDllDirectory(INSTALL); Environment.CurrentDirectory = INSTALL;
        string[] d = { "executive.dll","regmgr.dll","evtmgr.dll","Res409.dll","res404.dll","res804.dll",
                       "Interface Classes.dll","systemdata.dll","compilers.dll","datamanagers.dll",
                       "objectmanagers.dll","storeretrieveverify.dll" };
        foreach (string x in d) { IntPtr h = LoadLibraryEx(Path.Combine(INSTALL, x), IntPtr.Zero, ALT); if (x == "executive.dll") hExec = h; }
        pCtor = GetProcAddress(GetModuleHandle("mfc140.dll"), (IntPtr)310);

        var fCom = (Cdecl1)Marshal.GetDelegateForFunctionPointer(F("?SYS_CreateCOMServers@@YGJAAV?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@@Z"), typeof(Cdecl1));
        Say("COMServers " + HR(fCom(MakeCS("MWSMART"))));

        var fOpen = (Cdecl4)Marshal.GetDelegateForFunctionPointer(F("?PRJ_Open@@YAJABV?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@00PAG@Z"), typeof(Cdecl4));
        int hrO = fOpen(MakeCS(prj), MakeCS(""), MakeCS(""), MakeCS(prj));
        Say("Open " + HR(hrO));
        if (hrO != 0) { Say("ABORT"); return; }
        Pump();

        var fCreate = (SymCreate)Marshal.GetDelegateForFunctionPointer(F("?SYM_CreateIOSymbolTable@@YAJAAVMW_ID@@@Z"), typeof(SymCreate));
        var fRows = (SymRows)Marshal.GetDelegateForFunctionPointer(F("?SYM_GetNumberRows@@YAJABVMW_ID@@AAG@Z"), typeof(SymRows));
        var fName = (SymSetName)Marshal.GetDelegateForFunctionPointer(F("?SYM_SetName@@YAJABVMW_ID@@GABV?$CStringT@DV?$StrTraitMFC_DLL@DV?$ChTraitsCRT@D@ATL@@@@@ATL@@@Z"), typeof(SymSetName));
        var fInsert = (SymInsertRow)Marshal.GetDelegateForFunctionPointer(F("?SYM_InsertRow@@YAJABVMW_ID@@GG@Z"), typeof(SymInsertRow));

        IntPtr ioId = Marshal.AllocHGlobal(64); for (int i = 0; i < 64; i++) Marshal.WriteByte(ioId, i, 0);
        Say("[I/O表] create " + HR(fCreate(ioId)));
        IntPtr cnt = Marshal.AllocHGlobal(8); Marshal.WriteInt16(cnt, 0, -1); fRows(ioId, cnt);
        ushort rows = (ushort)Marshal.ReadInt16(cnt, 0);
        Say("[I/O表] 初始 rows=" + rows);
        int target = wantRows > 0 ? wantRows : (rows > 0 ? rows : 60);
        if (rows < target)
        {
            Say("[I/O表] InsertRow(0," + target + ") " + HR(fInsert(ioId, 0, (ushort)target)));
            Marshal.WriteInt16(cnt, 0, -1); fRows(ioId, cnt); rows = (ushort)Marshal.ReadInt16(cnt, 0);
        }
        // ★ DI 行数:真机 SR60 的 I 区固定 36 行(row0..row35 = I0.0..I4.3),Q 从 row36 起。
        //   InsertRow 出来的 rows*3/5 只在 rows=60 时等于 36;要覆盖到 Q12.7(bit 99)必须扩行,
        //   此时 DI 必须人为钉成 36,否则 Q 行号 = rows*3/5 + bit 会整体错位。
        int di = args.Length > 3 ? int.Parse(args[3]) : rows * 3 / 5;
        Say("[I/O表] rows=" + rows + " DI=" + di);

        int named = 0, failed = 0, skip = 0;
        if (File.Exists(nameMap))
        {
            foreach (string line in File.ReadAllLines(nameMap, Encoding.UTF8))
            {
                string t = line.Trim();
                if (t.Length == 0 || t[0] == '#') continue;
                string[] p = t.Split(new char[] { '|' }, 3);
                if (p.Length < 3) continue;
                int idx; string nm = p[2];
                if (p[0] == "I") { idx = int.Parse(p[1]); }
                else { idx = di + int.Parse(p[1]); }
                if (idx >= rows) { skip++; continue; }
                int hr = fName(ioId, (ushort)idx, MakeCS(nm));
                if (hr == 0) named++; else failed++;
                if (named + failed <= 8) Say("   row=" + idx + " " + p[0] + p[1] + " hr=" + HR(hr) + " " + nm);
            }
        }
        Say("[I/O表] named=" + named + " failed=" + failed + " 越界跳过=" + skip);

        var fSave = (CdeclVoid)Marshal.GetDelegateForFunctionPointer(F("?PRJ_Save@@YAJXZ"), typeof(CdeclVoid));
        Say("[Save] " + HR(fSave()) + " size=" + (File.Exists(prj) ? new FileInfo(prj).Length : -1));
        Say("DONE");
    }
}

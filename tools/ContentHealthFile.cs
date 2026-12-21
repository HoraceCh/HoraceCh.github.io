using System;
using System.IO;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using Microsoft.Win32.SafeHandles;

internal static class ContentHealthFile {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFileW(string path, uint access, uint share,
    IntPtr security, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
  static extern uint GetFinalPathNameByHandleW(SafeFileHandle handle, StringBuilder path, uint size, uint flags);
  [DllImport("kernel32.dll")]
  static extern bool GetFileInformationByHandle(SafeFileHandle handle, out Info info);
  [DllImport("advapi32.dll")]
  static extern bool GetKernelObjectSecurity(SafeFileHandle handle, uint parts,
    [Out] byte[] descriptor, uint size, out uint required);

  [StructLayout(LayoutKind.Sequential)]
  struct Info {
    public uint Attributes, CreatedLow, CreatedHigh, AccessLow, AccessHigh, WriteLow, WriteHigh,
      Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
  }

  static bool Trusted(SecurityIdentifier sid) {
    return sid != null && (sid.Equals(WindowsIdentity.GetCurrent().User) ||
      sid.IsWellKnown(WellKnownSidType.LocalSystemSid) ||
      sid.IsWellKnown(WellKnownSidType.BuiltinAdministratorsSid));
  }

  static void InspectAcl(SafeFileHandle handle, bool strict, bool driveRoot = false) {
    uint size;
    var bytes = new byte[65536];
    if (!GetKernelObjectSecurity(handle, 5, bytes, (uint)bytes.Length, out size) ||
        size == 0 || size > bytes.Length) throw new IOException();
    var security = new RawSecurityDescriptor(bytes, 0);
    bool systemDriveOwner = driveRoot && security.Owner.Value ==
      "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";
    if ((!Trusted(security.Owner) && !systemDriveOwner) || security.DiscretionaryAcl == null ||
        (strict && (security.ControlFlags & ControlFlags.DiscretionaryAclProtected) == 0))
      throw new UnauthorizedAccessException();
    foreach (GenericAce ace in security.DiscretionaryAcl) {
      if (ace.AceType == AceType.AccessDenied) continue;
      if (ace.AceType != AceType.AccessAllowed) throw new UnauthorizedAccessException();
      var grant = (CommonAce)ace;
      if (Trusted(grant.SecurityIdentifier)) continue;
      if (strict || ((ace.AceFlags & AceFlags.InheritOnly) == 0 &&
          (grant.AccessMask & unchecked((int)0x500D0150)) != 0)) throw new UnauthorizedAccessException();
    }
  }

  static Info Inspect(SafeFileHandle handle, string path, bool directory) {
    Info info;
    var final = new StringBuilder(1024);
    uint count = GetFinalPathNameByHandleW(handle, final, 1024, 0);
    if (count == 0 || count >= 1024 || final.ToString() != @"\\?\" + path ||
        !GetFileInformationByHandle(handle, out info) || (info.Attributes & 0x400) != 0 ||
        ((info.Attributes & 0x10) != 0) != directory || (!directory && info.Links != 1))
      throw new IOException();
    return info;
  }

  static byte[] Read(string path, bool receipt) {
    if (Path.GetFullPath(path) != path || path.Substring(1, 2) != @":\" ||
        path.IndexOf(':', 2) >= 0) throw new IOException();
    var drive = new DriveInfo(Path.GetPathRoot(path));
    if (drive.DriveType != DriveType.Fixed || drive.DriveFormat != "NTFS") throw new IOException();
    string dir = Path.GetDirectoryName(path);
    var chain = new Stack<string>();
    for (string p = dir; p != null; p = Path.GetDirectoryName(p)) chain.Push(p);
    var handles = new List<SafeFileHandle>();
    try {
      uint? volume = null;
      while (chain.Count > 0) {
        string parent = chain.Pop();
        var h = CreateFileW(parent, 0x20080, 3, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
        handles.Add(h);
        var d = Inspect(h, parent, true);
        if (volume.HasValue && volume.Value != d.Volume) throw new IOException();
        volume = d.Volume;
        if (receipt) InspectAcl(h, parent == dir, handles.Count == 1);
      }
      using (var h = CreateFileW(path, 0x80000000, 1, IntPtr.Zero, 3, 0x00200000, IntPtr.Zero)) {
        var before = Inspect(h, path, false);
        if (before.Volume != volume || before.SizeHigh != 0 || before.SizeLow == 0 ||
            before.SizeLow > (receipt ? 4096 : 2097152)) throw new IOException();
        if (receipt) InspectAcl(h, true);
        using (var stream = new FileStream(h, FileAccess.Read)) {
          var bytes = new byte[before.SizeLow];
          int offset = 0;
          while (offset < bytes.Length) {
            int count = stream.Read(bytes, offset, bytes.Length - offset);
            if (count == 0) throw new IOException();
            offset += count;
          }
          if (stream.ReadByte() != -1) throw new IOException();
          var after = Inspect(h, path, false);
          if (after.Volume != before.Volume || after.IndexLow != before.IndexLow ||
              after.IndexHigh != before.IndexHigh || after.WriteLow != before.WriteLow ||
              after.WriteHigh != before.WriteHigh || after.SizeHigh != 0 ||
              after.SizeLow != before.SizeLow || after.Attributes != before.Attributes) throw new IOException();
          if (receipt) {
            InspectAcl(h, true);
            for (int i = 0; i < handles.Count; i++) InspectAcl(handles[i], i == handles.Count - 1, i == 0);
          }
          return bytes;
        }
      }
    } finally {
      foreach (var h in handles) h.Dispose();
    }
  }

  public static int Main(string[] args) {
    try {
      if (args.Length != 2 || (args[0] != "receipt" && args[0] != "artifact")) return 1;
      var bytes = Read(args[1], args[0] == "receipt");
      Console.OpenStandardOutput().Write(bytes, 0, bytes.Length);
      return 0;
    } catch { return 1; }
  }
}

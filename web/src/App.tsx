
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  Camera, RefreshCw, LogOut, Search, ChevronLeft,
  CalendarDays, Folder, File, Clock3, ArrowLeft,
  ShieldCheck, AlertTriangle, WifiOff, Mail,
  CheckCircle2, Bell, CircleAlert, HardDrive
} from "lucide-react";
import "./App.css";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string
);

const ADMIN_USERNAME = "admin";
const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL as string;

const LOCATIONS = [
  { code: "0394", name: "KC Kapas Krampung" },
  { code: "2017", name: "KK Kapasan" },
  { code: "3191", name: "Unit Kenjeran" },
  { code: "7594", name: "Unit Bronggalan" },
  { code: "6549", name: "Unit Pogot" },
  { code: "7616", name: "Unit Setro" },
  { code: "3193", name: "Unit Kapas Krampung" },
  { code: "3190", name: "Unit Pecindilan" },
  { code: "7614", name: "Unit Keputih" },
  { code: "3187", name: "Unit Mulyosari" },
  { code: "0877", name: "Unit Dharmawangsa" },
  { code: "7987", name: "Unit Bulak Banteng" },
  { code: "1051", name: "KK Ampel" },
];

type Run = {
  id: string;
  scanner_name: string;
  root_path: string;
  scanned_at: string;
};

type Day = {
  id?: string;
  scan_run_id: string;
  backup_date: string;
  folder_name?: string;
  folder_path?: string;
  direct_entries?: number;
  direct_folders?: number;
  total_files?: number;
  latest_file_modified_at?: string | null;
};

type Device = {
  code: string;
  name: string;
  run: Run | null;
  days: Day[];
  status: "ONLINE" | "TERLAMBAT" | "OFFLINE" | "BELUM SCAN";
};

type AlertLog = {
  id: string;
  scanner_code: string;
  backup_date: string;
  detected_at: string | null;
  resolved_at: string | null;
  email_sent_at: string | null;
};

type DriveStorage = {
  scanner_name: string;
  drive: string;
  total_gb: number;
  used_gb: number;
  free_gb: number;
  used_percent: number;
  scanned_at: string;
  updated_at: string;
};

type StorageSummary = {
  total: number;
  used: number;
  free: number;
  percent: number;
};

type AlertFilter = "SEMUA" | "BELUM SELESAI" | "SELESAI";

const colors = {
  muted: "#718096",
};

function getJakartaMonthRange() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);

  const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonthStart = new Date(Date.UTC(year, month, 1))
    .toISOString()
    .slice(0, 10);

  const monthName = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return { startDate, nextMonthStart, monthName };
}

function getStatus(run: Run | null): Device["status"] {
  if (!run?.scanned_at) return "BELUM SCAN";

  const minutes =
    (Date.now() - new Date(run.scanned_at).getTime()) / 60000;

  if (minutes <= 60 && minutes >= -5) return "ONLINE";
  if (minutes <= 90 && minutes >= -5) return "TERLAMBAT";
  return "OFFLINE";
}

function dateKey(value: string) {
  const digits = value.replace(/\D/g, "");

  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }

  return value.slice(0, 10);
}

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDay(value?: string | null) {
  if (!value) return "-";

  const parts = dateKey(value).split("-");
  if (parts.length !== 3) return value;

  return new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2])
  ).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatGB(value: number) {
  if (!Number.isFinite(value)) return "0 GB";

  if (value >= 1024) {
    return `${(value / 1024).toLocaleString("id-ID", {
      maximumFractionDigits: 2,
    })} TB`;
  }

  return `${value.toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  })} GB`;
}

function storageStatus(usedPercent: number) {
  if (usedPercent >= 90) {
    return {
      label: "KRITIS",
      color: "#dc2626",
      background: "#fff0f0",
    };
  }

  if (usedPercent >= 80) {
    return {
      label: "HAMPIR HABIS",
      color: "#b45309",
      background: "#fff7e6",
    };
  }

  return {
    label: "AMAN",
    color: "#15803d",
    background: "#eaf7ef",
  };
}

function statusStyle(status: Device["status"]) {
  if (status === "ONLINE") {
    return { color: "#15803d", background: "#eaf7ef" };
  }
  if (status === "TERLAMBAT") {
    return { color: "#b45309", background: "#fff7e6" };
  }
  if (status === "OFFLINE") {
    return { color: "#dc2626", background: "#fff0f0" };
  }
  return { color: "#64748b", background: "#f1f5f9" };
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [devices, setDevices] = useState<Device[]>([]);
  const [allRuns, setAllRuns] = useState<Run[]>([]);
  const [alerts, setAlerts] = useState<AlertLog[]>([]);
  const [driveStorage, setDriveStorage] = useState<DriveStorage[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [alertFilter, setAlertFilter] = useState<AlertFilter>("BELUM SELESAI");

  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );
  const [selectedDate, setSelectedDate] = useState("");

  const currentMonth = getJakartaMonthRange();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => setSession(currentSession)
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const monthRange = getJakartaMonthRange();

      const [
        { data: runs, error: runError },
        { data: alertRows, error: alertError },
        { data: driveRows, error: driveError },
      ] = await Promise.all([
        supabase
          .from("scan_runs")
          .select("id, scanner_name, root_path, scanned_at")
          .order("scanned_at", { ascending: false })
          .limit(1000),

        supabase
          .from("cctv_notification_logs")
          .select(
            "id, scanner_code, backup_date, detected_at, resolved_at, email_sent_at"
          )
          .gte("backup_date", monthRange.startDate)
          .lt("backup_date", monthRange.nextMonthStart)
          .order("detected_at", { ascending: false })
          .limit(2000),

        supabase
          .from("drive_storage")
          .select(
            "scanner_name, drive, total_gb, used_gb, free_gb, used_percent, scanned_at, updated_at"
          )
          .order("scanner_name")
          .order("drive"),
      ]);

      if (runError) throw runError;
      if (alertError) throw alertError;
      if (driveError) throw driveError;

      const runList = (runs || []) as Run[];

      setAllRuns(runList);
      setAlerts((alertRows || []) as AlertLog[]);
      setDriveStorage((driveRows || []) as DriveStorage[]);

      const latestByCode = new Map<string, Run>();

      runList.forEach((run) => {
        const code = String(run.scanner_name || "").trim();
        if (!latestByCode.has(code)) latestByCode.set(code, run);
      });

      const latestIds = Array.from(latestByCode.values()).map(
        (run) => run.id
      );

      let backupRows: Day[] = [];

      if (latestIds.length > 0) {
        const { data: backups, error: backupError } = await supabase
          .from("backup_dates")
          .select(
            "id, scan_run_id, backup_date, folder_name, folder_path, direct_entries, direct_folders, total_files, latest_file_modified_at"
          )
          .in("scan_run_id", latestIds)
          .order("backup_date", { ascending: false })
          .limit(20000);

        if (backupError) throw backupError;
        backupRows = (backups || []) as Day[];
      }

      const result: Device[] = LOCATIONS.map((location) => {
        const run = latestByCode.get(location.code) || null;

        const days = run
          ? backupRows.filter((day) => day.scan_run_id === run.id)
          : [];

        return {
          ...location,
          run,
          days,
          status: getStatus(run),
        };
      });

      setDevices(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengambil data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (session) loadData();
  }, [session]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (username.trim().toLowerCase() !== ADMIN_USERNAME) {
      setError("Username tidak dikenal.");
      return;
    }

    if (!ADMIN_EMAIL) {
      setError("Email admin belum dikonfigurasi pada Vercel Environment Variables.");
      return;
    }

    if (!password) {
      setError("Password wajib diisi.");
      return;
    }

    const { error: loginError } = await supabase.auth.signInWithPassword({
      email: ADMIN_EMAIL,
      password,
    });

    if (loginError) setError("Username atau password salah.");
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSelectedCode(null);
    setUsername("");
    setPassword("");
  }

  const totals = useMemo(() => ({
    online: devices.filter((d) => d.status === "ONLINE").length,
    late: devices.filter((d) => d.status === "TERLAMBAT").length,
    offline: devices.filter((d) => d.status === "OFFLINE").length,
    notScanned: devices.filter((d) => d.status === "BELUM SCAN").length,
  }), [devices]);

  const activeAlerts = alerts.filter((a) => !a.resolved_at);
  const resolvedAlerts = alerts.filter((a) => !!a.resolved_at);
  const sentAlerts = alerts.filter((a) => !!a.email_sent_at);

  const filteredDevices = devices.filter((device) =>
    `${device.name} ${device.code}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selected = devices.find((device) => device.code === selectedCode);
  const selectedDays = selected?.days || [];

  // Hanya drive selain C: yang digunakan.
  const selectedDrives = useMemo(() => {
    return driveStorage
      .filter(
        (drive) =>
          drive.scanner_name === selectedCode &&
          drive.drive.trim().toUpperCase() !== "C:"
      )
      .sort((a, b) => a.drive.localeCompare(b.drive));
  }, [driveStorage, selectedCode]);

  // Perhitungan total kapasitas seluruh drive selain C:.
  const selectedStorage: StorageSummary = useMemo(() => {
    const result = selectedDrives.reduce(
      (total, drive) => {
        total.total += Number(drive.total_gb || 0);
        total.used += Number(drive.used_gb || 0);
        total.free += Number(drive.free_gb || 0);
        return total;
      },
      { total: 0, used: 0, free: 0 }
    );

    return {
      ...result,
      percent:
        result.total > 0
          ? (result.used / result.total) * 100
          : 0,
    };
  }, [selectedDrives]);

  const monthDays = selectedDays.filter(
    (day) => dateKey(day.backup_date).slice(0, 7) === selectedMonth
  );

  const backupDateSet = new Set(
    monthDays.map((day) => dateKey(day.backup_date))
  );

  const firstDay = new Date(`${selectedMonth}-01T00:00:00`).getDay();

  const daysInMonth = new Date(
    Number(selectedMonth.slice(0, 4)),
    Number(selectedMonth.slice(5, 7)),
    0
  ).getDate();

  const calendarCells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const visibleDays = selectedDate
    ? selectedDays.filter((day) => dateKey(day.backup_date) === selectedDate)
    : selectedDays;

  const selectedHistory = selected
    ? allRuns.filter((run) => run.scanner_name === selected.code).slice(0, 10)
    : [];

  const selectedAlerts = selected
    ? alerts.filter((alert) => alert.scanner_code === selected.code)
    : [];

  const displayedAlerts = alerts.filter((alert) => {
    if (alertFilter === "BELUM SELESAI") return !alert.resolved_at;
    if (alertFilter === "SELESAI") return !!alert.resolved_at;
    return true;
  });

  // Ringkasan kondisi kapasitas seluruh UK.
  const storageByPc = useMemo(() => {
    return LOCATIONS.map((location) => {
      const drives = driveStorage.filter(
        (drive) =>
          drive.scanner_name === location.code &&
          drive.drive.trim().toUpperCase() !== "C:"
      );

      const total = drives.reduce(
        (sum, drive) => sum + Number(drive.total_gb || 0),
        0
      );

      const used = drives.reduce(
        (sum, drive) => sum + Number(drive.used_gb || 0),
        0
      );

      const free = drives.reduce(
        (sum, drive) => sum + Number(drive.free_gb || 0),
        0
      );

      const percent = total > 0 ? (used / total) * 100 : 0;

      return {
        ...location,
        drives,
        total,
        used,
        free,
        percent,
        status: total <= 0
          ? "BELUM TERDATA"
          : percent >= 90
          ? "KRITIS"
          : percent >= 80
          ? "HAMPIR HABIS"
          : "AMAN",
      };
    });
  }, [driveStorage]);

  const storageTotals = useMemo(() => ({
    safe: storageByPc.filter((item) => item.status === "AMAN").length,
    almostFull: storageByPc.filter(
      (item) => item.status === "HAMPIR HABIS"
    ).length,
    critical: storageByPc.filter(
      (item) => item.status === "KRITIS"
    ).length,
    unknown: storageByPc.filter(
      (item) => item.status === "BELUM TERDATA"
    ).length,
  }), [storageByPc]);

  function locationName(code: string) {
    return LOCATIONS.find((location) => location.code === code)?.name || code;
  }

  function renderAlertsTable(rows: AlertLog[]) {
    return (
      <div className="table-scroll">
        <table className="clean-table">
          <thead>
            <tr>
              <th>Lokasi UK</th>
              <th>Kode UK</th>
              <th>Tanggal Backup</th>
              <th>Terdeteksi</th>
              <th>Email</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((alert) => (
              <tr key={alert.id}>
                <td className="location-name">
                  {locationName(alert.scanner_code)}
                </td>
                <td>{alert.scanner_code}</td>
                <td>{formatDay(alert.backup_date)}</td>
                <td>{formatDate(alert.detected_at)}</td>
                <td>
                  {alert.email_sent_at ? (
                    <span className="email-status sent">
                      <Mail size={13} /> Terkirim
                    </span>
                  ) : (
                    <span className="email-status waiting">
                      <Clock3 size={13} /> Menunggu
                    </span>
                  )}
                </td>
                <td>
                  {alert.resolved_at ? (
                    <span className="alert-status resolved">
                      <CheckCircle2 size={13} /> Selesai
                    </span>
                  ) : (
                    <span className="alert-status unresolved">
                      <CircleAlert size={13} /> Belum selesai
                    </span>
                  )}
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-cell">
                  Tidak ada data peringatan pada kategori ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  if (!session) {
    return (
      <main className="center">
        <form className="login" onSubmit={handleLogin}>
          <div className="brand">
            <div className="cloudmark"><Camera size={22} /></div>
            <div>
              <div>CCTV Backup Monitor</div>
              <small style={{ color: colors.muted, fontWeight: 400 }}>
                BO KAPAS KRAMPUNG
              </small>
            </div>
          </div>

          <h2 style={{ marginTop: 30 }}>Masuk Dashboard</h2>
          <p>
            Silakan login sebagai administrator untuk melihat monitoring backup CCTV.
          </p>

          <label className="field-label">Username</label>
          <input
            className="login-input"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Masukkan username"
            autoComplete="username"
            required
          />

          <label className="field-label">Password</label>
          <input
            className="login-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan password"
            autoComplete="current-password"
            required
          />

          {error && <div className="error">{error}</div>}

          <button className="primary-button" type="submit">
            Masuk sebagai Admin
          </button>

          <div className="login-footer">CCTV Backup Monitor V4 Cloud</div>
        </form>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="cloudmark"><Camera size={21} /></div>
          <div>
            <div className="brand-title">CCTV Backup Monitor</div>
            <div className="brand-subtitle">BO KAPAS KRAMPUNG · MULTI UK</div>
          </div>
        </div>

        <div className="top-actions">
          <span className="connection"><span /> CONNECTED</span>
          <button className="icon-button" onClick={loadData} title="Refresh">
            <RefreshCw size={17} className={loading ? "spin" : ""} />
          </button>
          <button className="icon-button" onClick={handleLogout} title="Keluar">
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <section className="page-content">
        {selected ? (
          <>
            <button
              className="back-button"
              onClick={() => {
                setSelectedCode(null);
                setSelectedDate("");
              }}
            >
              <ArrowLeft size={16} /> Kembali ke Monitoring
            </button>

            <div className="page-heading">
              <div>
                <div className="eyebrow">DETAIL LOKASI UK</div>
                <h1>{selected.name}</h1>
                <p>Kode UK: {selected.code}</p>
              </div>
              <span
                className="status-pill"
                style={statusStyle(selected.status)}
              >
                {selected.status}
              </span>
            </div>

            <div className="detail-stats">
              <div className="detail-stat">
                <Folder size={18} />
                <div>
                  <strong>{selected.days.length}</strong>
                  <small>Folder tanggal</small>
                </div>
              </div>
              <div className="detail-stat">
                <File size={18} />
                <div>
                  <strong>
                    {selected.days.reduce(
                      (sum, day) => sum + (day.total_files || 0),
                      0
                    ).toLocaleString("id-ID")}
                  </strong>
                  <small>Total file</small>
                </div>
              </div>
              <div className="detail-stat">
                <Clock3 size={18} />
                <div>
                  <strong className="small-value">
                    {formatDate(selected.run?.scanned_at)}
                  </strong>
                  <small>Scan terakhir</small>
                </div>
              </div>
            </div>

            {/* KALENDER BACKUP */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2><CalendarDays size={18} /> Kalender Backup</h2>
                  <p>Tanggal hijau menandakan folder backup tersedia.</p>
                </div>
                <input
                  className="month-input"
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => {
                    setSelectedMonth(e.target.value);
                    setSelectedDate("");
                  }}
                />
              </div>

              <div className="calendar">
                {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day) => (
                  <div className="calendar-weekday" key={day}>
                    {day}
                  </div>
                ))}

                {calendarCells.map((day, index) => {
                  if (!day) return <div key={`blank-${index}`} />;

                  const key = `${selectedMonth}-${String(day).padStart(2, "0")}`;
                  const hasBackup = backupDateSet.has(key);

                  return (
                    <button
                      key={key}
                      className={[
                        "calendar-day",
                        hasBackup ? "has-backup" : "",
                        selectedDate === key ? "chosen" : "",
                      ].join(" ")}
                      onClick={() =>
                        setSelectedDate(selectedDate === key ? "" : key)
                      }
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="calendar-legend">
                <span><i /> Backup tersedia</span>
                <span><i className="legend-empty" /> Tidak ada backup</span>
              </div>
            </section>

            {/* KAPASITAS PENYIMPANAN */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>
                    <HardDrive size={18} /> Kapasitas Penyimpanan
                  </h2>
                  <p>
                    Ringkasan total dan detail kapasitas drive selain C:.
                  </p>
                </div>

                {selectedDrives.length > 0 && (
                  <span className="count-badge">
                    {selectedDrives.length} drive
                  </span>
                )}
              </div>

              {/* RINGKASAN TOTAL */}
              {selectedStorage.total > 0 ? (
                <div className="storage-total">
                  <div className="storage-total-heading">
                    <strong>{formatGB(selectedStorage.total)}</strong>
                    <span
                      style={{
                        color: storageStatus(selectedStorage.percent).color,
                      }}
                    >
                      {selectedStorage.percent.toFixed(2)}% terpakai
                    </span>
                  </div>

                  <div className="storage-total-track">
                    <div
                      className="storage-total-fill"
                      style={{
                        width: `${Math.min(100, Math.max(0, selectedStorage.percent))}%`,
                        background: storageStatus(selectedStorage.percent).color,
                      }}
                    />
                  </div>

                  <div className="storage-total-info">
                    <div>
                      <span>Total Kapasitas</span>
                      <strong>{formatGB(selectedStorage.total)}</strong>
                    </div>

                    <div>
                      <span>Terpakai</span>
                      <strong>{formatGB(selectedStorage.used)}</strong>
                    </div>

                    <div>
                      <span>Tersisa</span>
                      <strong>{formatGB(selectedStorage.free)}</strong>
                    </div>

                    <div>
                      <span>Status</span>
                      <strong
                        style={{
                          color: storageStatus(selectedStorage.percent).color,
                        }}
                      >
                        {storageStatus(selectedStorage.percent).label}
                      </strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="empty-cell">
                  Belum ada data kapasitas penyimpanan.
                </div>
              )}

              {/* DETAIL SETIAP DRIVE */}
              {selectedDrives.length > 0 && (
                <div style={{ marginTop: 22 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 700,
                      color: "#263449",
                      marginBottom: 12,
                    }}
                  >
                    Detail Kapasitas Setiap Drive
                  </div>

                  <div className="storage-detail-grid">
                    {selectedDrives.map((drive) => {
                      const percent = Math.min(
                        100,
                        Math.max(0, Number(drive.used_percent || 0))
                      );
                      const status = storageStatus(percent);

                      return (
                        <div
                          className="storage-drive-card"
                          key={`${drive.scanner_name}-${drive.drive}`}
                        >
                          <div className="storage-drive-header">
                            <div>
                              <div className="storage-drive-name">
                                <HardDrive size={17} />
                                Drive {drive.drive}
                              </div>
                              <small>{drive.scanner_name}</small>
                            </div>

                            <span
                              style={{
                                color: status.color,
                                background: status.background,
                                padding: "5px 9px",
                                borderRadius: 20,
                                fontSize: 10,
                                fontWeight: 700,
                              }}
                            >
                              {status.label}
                            </span>
                          </div>

                          <div className="storage-progress-track">
                            <div
                              className="storage-progress-fill"
                              style={{
                                width: `${percent}%`,
                                background: status.color,
                              }}
                            />
                          </div>

                          <div className="storage-progress-value">
                            <strong>
                              {percent.toFixed(2)}% terpakai
                            </strong>
                            <span>
                              {formatGB(Number(drive.free_gb || 0))} tersisa
                            </span>
                          </div>

                          <div className="storage-drive-info">
                            <div>
                              <small>Total kapasitas</small>
                              <strong>
                                {formatGB(Number(drive.total_gb || 0))}
                              </strong>
                            </div>

                            <div>
                              <small>Terpakai</small>
                              <strong>
                                {formatGB(Number(drive.used_gb || 0))}
                              </strong>
                            </div>

                            <div>
                              <small>Tersisa</small>
                              <strong>
                                {formatGB(Number(drive.free_gb || 0))}
                              </strong>
                            </div>

                            <div>
                              <small>Persentase</small>
                              <strong style={{ color: status.color }}>
                                {percent.toFixed(2)}%
                              </strong>
                            </div>
                          </div>

                          <div className="storage-updated">
                            Update: {formatDate(drive.scanned_at)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="table-footer">
                AMAN: di bawah 80% · HAMPIR HABIS: 80–89,99% ·
                KRITIS: 90% atau lebih. Drive C: tidak dihitung.
              </div>
            </section>

            {/* DATA BACKUP */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>Data Backup</h2>
                  <p>
                    {selectedDate
                      ? `Data tanggal ${selectedDate}`
                      : "Daftar folder tanggal yang berhasil dipindai"}
                  </p>
                </div>
                {selectedDate && (
                  <button
                    className="text-button"
                    onClick={() => setSelectedDate("")}
                  >
                    Semua tanggal
                  </button>
                )}
              </div>

              <div className="table-scroll">
                <table className="clean-table">
                  <thead>
                    <tr>
                      <th>Tanggal Backup</th>
                      <th>Folder</th>
                      <th>Jumlah Isi</th>
                      <th>Jumlah File</th>
                      <th>File Terakhir</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDays.map((day, index) => (
                      <tr key={day.id || `${day.backup_date}-${index}`}>
                        <td>{dateKey(day.backup_date)}</td>
                        <td>{day.folder_name || dateKey(day.backup_date)}</td>
                        <td>{day.direct_entries ?? 0}</td>
                        <td>
                          {(day.total_files || 0).toLocaleString("id-ID")}
                        </td>
                        <td>{formatDate(day.latest_file_modified_at)}</td>
                      </tr>
                    ))}

                    {visibleDays.length === 0 && (
                      <tr>
                        <td colSpan={5} className="empty-cell">
                          Tidak ada data backup pada tanggal ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* PERINGATAN BACKUP LOKASI */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2><Bell size={17} /> Peringatan Backup Lokasi Ini</h2>
                  <p>
                    Riwayat peringatan bulan {currentMonth.monthName} untuk {selected.name}.
                  </p>
                </div>
              </div>
              {renderAlertsTable(selectedAlerts)}
            </section>

            {/* RIWAYAT SCAN */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>Riwayat Scan</h2>
                  <p>10 aktivitas scan terakhir dari lokasi ini.</p>
                </div>
              </div>

              <div className="history-list">
                {selectedHistory.map((run) => (
                  <div className="history-row" key={run.id}>
                    <div className="history-icon">
                      <RefreshCw size={15} />
                    </div>
                    <div>
                      <strong>Scan berhasil dikirim</strong>
                      <small>{formatDate(run.scanned_at)}</small>
                    </div>
                    <span className="history-code">{selected.code}</span>
                  </div>
                ))}

                {selectedHistory.length === 0 && (
                  <div className="empty-cell">Belum ada riwayat scan.</div>
                )}
              </div>
            </section>
          </>
        ) : (
          <>
            {/* DASHBOARD UTAMA */}
            <div className="page-heading main-heading">
              <div>
                <div className="eyebrow">
                  MONITORING CENTER · BO KAPAS KRAMPUNG
                </div>
                <h1>Monitoring Backup CCTV</h1>
                <p>Pemantauan 13 PC CCTV dari seluruh lokasi UK.</p>
              </div>
              <div className="updated-label">
                <ShieldCheck size={17} /> Data Cloud
              </div>
            </div>

            {/* SUMMARY */}
            <div className="summary-grid">
              <div className="summary-card">
                <span className="summary-label">Online</span>
                <strong className="green-number">{totals.online}</strong>
                <small>Dari 13 PC CCTV</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">Terlambat</span>
                <strong className="amber-number">{totals.late}</strong>
                <small>Scan lebih dari 60 menit</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">Offline</span>
                <strong className="red-number">{totals.offline}</strong>
                <small>Scan lebih dari 90 menit</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">Belum scan</span>
                <strong>{totals.notScanned}</strong>
                <small>Belum mengirim data</small>
              </div>

              <div className="summary-card alert-summary">
                <span className="summary-label">Backup terlewat</span>
                <strong className="red-number">{activeAlerts.length}</strong>
                <small>Peringatan belum selesai bulan ini</small>
              </div>
            </div>

            {/* RINGKASAN KAPASITAS SELURUH UK */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>
                    <HardDrive size={18} /> Kondisi Penyimpanan CCTV
                  </h2>
                  <p>
                    Monitoring kapasitas drive selain C: pada 13 lokasi UK.
                  </p>
                </div>
              </div>

              <div className="storage-overview-grid">
                <div className="storage-overview-card safe">
                  <div className="storage-overview-top">
                    <HardDrive size={16} /> Aman
                  </div>
                  <strong>{storageTotals.safe}</strong>
                  <small>Penggunaan di bawah 80%</small>
                </div>

                <div className="storage-overview-card warning">
                  <div className="storage-overview-top">
                    <AlertTriangle size={16} /> Hampir Habis
                  </div>
                  <strong>{storageTotals.almostFull}</strong>
                  <small>Penggunaan 80–89,99%</small>
                </div>

                <div className="storage-overview-card critical">
                  <div className="storage-overview-top">
                    <CircleAlert size={16} /> Kritis
                  </div>
                  <strong>{storageTotals.critical}</strong>
                  <small>Penggunaan 90% atau lebih</small>
                </div>

                <div className="storage-overview-card unknown">
                  <div className="storage-overview-top">
                    <WifiOff size={16} /> Belum Terdata
                  </div>
                  <strong>{storageTotals.unknown}</strong>
                  <small>Belum ada data kapasitas</small>
                </div>
              </div>

              <div className="storage-warning-list">
                <strong>Lokasi yang perlu diperhatikan</strong>

                {storageByPc
                  .filter(
                    (item) =>
                      item.status === "KRITIS" ||
                      item.status === "HAMPIR HABIS"
                  )
                  .sort((a, b) => b.percent - a.percent)
                  .map((item) => {
                    const status = storageStatus(item.percent);

                    return (
                      <div className="storage-warning-row" key={item.code}>
                        <div>
                          <strong>{item.name}</strong>
                          <small>
                            {item.code} · {formatGB(item.free)} tersisa
                          </small>
                        </div>

                        <div className="storage-warning-value">
                          <strong>{item.percent.toFixed(2)}%</strong>
                          <span
                            style={{
                              color: status.color,
                              background: status.background,
                            }}
                          >
                            {status.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                {storageByPc.every(
                  (item) =>
                    item.status !== "KRITIS" &&
                    item.status !== "HAMPIR HABIS"
                ) && (
                  <div className="empty-cell">
                    Tidak ada lokasi dengan kapasitas hampir penuh atau kritis.
                  </div>
                )}
              </div>
            </section>

            {/* MONITORING 13 UK */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>Monitoring 13 UK</h2>
                  <p>Status koneksi dan backup setiap PC CCTV.</p>
                </div>

                <div className="table-tools">
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama atau kode UK..."
                    />
                  </div>

                  <button className="refresh-button" onClick={loadData}>
                    <RefreshCw size={15} /> Refresh
                  </button>
                </div>
              </div>

              <div className="table-scroll">
                <table className="clean-table main-table">
                  <thead>
                    <tr>
                      <th>Lokasi UK</th>
                      <th>Kode UK</th>
                      <th>Status</th>
                      <th>Folder</th>
                      <th>Total File</th>
                      <th>Scan Terakhir</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDevices.map((device) => (
                      <tr
                        key={device.code}
                        className="clickable-row"
                        onClick={() => setSelectedCode(device.code)}
                      >
                        <td className="location-name">{device.name}</td>
                        <td>{device.code}</td>
                        <td>
                          <span
                            className="status-pill"
                            style={statusStyle(device.status)}
                          >
                            {device.status}
                          </span>
                        </td>
                        <td>{device.days.length}</td>
                        <td>
                          {device.days.reduce(
                            (sum, day) => sum + (day.total_files || 0),
                            0
                          ).toLocaleString("id-ID")}
                        </td>
                        <td>{formatDate(device.run?.scanned_at)}</td>
                        <td>
                          <ChevronLeft size={16} className="row-arrow" />
                        </td>
                      </tr>
                    ))}

                    {filteredDevices.length === 0 && (
                      <tr>
                        <td colSpan={7} className="empty-cell">
                          Lokasi UK tidak ditemukan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="table-footer">
                Menampilkan {filteredDevices.length} dari {devices.length} lokasi UK
                {loading && <span> · Memuat data...</span>}
              </div>
            </section>

            {/* PERINGATAN BACKUP */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2><AlertTriangle size={18} /> Peringatan Backup Terlewat</h2>
                  <p>
                    Peringatan otomatis untuk bulan {currentMonth.monthName}.
                  </p>
                </div>
                <span className="count-badge">
                  {activeAlerts.length} aktif
                </span>
              </div>

              <div className="alert-summary-row">
                <div className="alert-mini">
                  <div className="alert-mini-icon red">
                    <CircleAlert size={17} />
                  </div>
                  <div>
                    <strong>{activeAlerts.length}</strong>
                    <small>Belum selesai</small>
                  </div>
                </div>

                <div className="alert-mini">
                  <div className="alert-mini-icon green">
                    <CheckCircle2 size={17} />
                  </div>
                  <div>
                    <strong>{resolvedAlerts.length}</strong>
                    <small>Selesai</small>
                  </div>
                </div>

                <div className="alert-mini">
                  <div className="alert-mini-icon blue">
                    <Mail size={17} />
                  </div>
                  <div>
                    <strong>{sentAlerts.length}</strong>
                    <small>Email terkirim</small>
                  </div>
                </div>
              </div>

              <div className="alert-tabs">
                {(["BELUM SELESAI", "SELESAI", "SEMUA"] as AlertFilter[]).map((filter) => (
                  <button
                    key={filter}
                    className={
                      alertFilter === filter
                        ? "alert-tab active"
                        : "alert-tab"
                    }
                    onClick={() => setAlertFilter(filter)}
                  >
                    {filter === "BELUM SELESAI"
                      ? "Belum selesai"
                      : filter === "SELESAI"
                      ? "Selesai"
                      : "Semua"}

                    {filter === "BELUM SELESAI" && (
                      <span>{activeAlerts.length}</span>
                    )}
                  </button>
                ))}
              </div>

              {renderAlertsTable(displayedAlerts)}

              <div className="table-footer">
                Menampilkan {displayedAlerts.length} peringatan bulan {currentMonth.monthName}.
                Data diperbarui saat tombol Refresh ditekan.
              </div>
            </section>

            {/* STATUS SCANNER */}
            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2><WifiOff size={18} /> Status Scanner</h2>
                  <p>
                    Scanner offline dan belum pernah mengirim data dipisahkan dari alert backup.
                  </p>
                </div>
              </div>

              <div className="scanner-status-grid">
                <div className="scanner-status-card">
                  <div className="scanner-status-icon red">
                    <WifiOff size={19} />
                  </div>
                  <div>
                    <strong>{totals.offline}</strong>
                    <small>Scanner offline</small>
                  </div>
                </div>

                <div className="scanner-status-card">
                  <div className="scanner-status-icon gray">
                    <Camera size={19} />
                  </div>
                  <div>
                    <strong>{totals.notScanned}</strong>
                    <small>Belum pernah scan</small>
                  </div>
                </div>

                <div className="scanner-status-card">
                  <div className="scanner-status-icon amber">
                    <Clock3 size={19} />
                  </div>
                  <div>
                    <strong>{totals.late}</strong>
                    <small>Scan terlambat</small>
                  </div>
                </div>
              </div>
            </section>

            {/* NOTIFIKASI */}
            <section className="content-panel notification-info">
              <div className="notification-info-icon">
                <Mail size={20} />
              </div>
              <div>
                <strong>Notifikasi email otomatis</strong>
                <p>
                  Pemeriksaan dijadwalkan setiap hari pukul 08.00 WIB.
                  Email dikirim untuk peringatan baru dan tidak dikirim ulang
                  selama peringatan yang sama belum selesai.
                </p>
              </div>
            </section>

            {error && <div className="error">{error}</div>}

            <footer className="page-footer">
              CCTV Backup Monitor V4 Cloud · BO KAPAS KRAMPUNG
            </footer>
          </>
        )}
      </section>
    </main>
  );
}

export default App;


import { useEffect, useMemo, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  Camera, RefreshCw, LogOut, Search,
  ChevronLeft, CalendarDays, Folder, File,
  Clock3, ArrowLeft, ShieldCheck
} from "lucide-react";
import "./App.css";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_ANON_KEY as string
);

// Username admin yang ditampilkan pada halaman login.
// Email tetap digunakan secara internal untuk autentikasi Supabase.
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

const colors = {
  ink: "#172033",
  muted: "#718096",
  line: "#e8edf3",
  blue: "#2563eb",
  green: "#15803d",
  amber: "#b45309",
  red: "#dc2626",
};

function getStatus(run: Run | null): Device["status"] {
  if (!run?.scanned_at) return "BELUM SCAN";

  const minutes =
    (Date.now() - new Date(run.scanned_at).getTime()) / 60000;

  if (minutes <= 60 && minutes >= -5) return "ONLINE";
  if (minutes <= 90) return "TERLAMBAT";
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
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusStyle(status: Device["status"]) {
  if (status === "ONLINE") {
    return { color: colors.green, background: "#eaf7ef" };
  }

  if (status === "TERLAMBAT") {
    return { color: colors.amber, background: "#fff7e6" };
  }

  if (status === "OFFLINE") {
    return { color: colors.red, background: "#fff0f0" };
  }

  return { color: "#64748b", background: "#f1f5f9" };
}

function App() {
  const [session, setSession] = useState<Session | null>(null);

  // Login menggunakan username admin, bukan email.
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const [devices, setDevices] = useState<Device[]>([]);
  const [allRuns, setAllRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const [selectedDate, setSelectedDate] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const { data: runs, error: runError } = await supabase
        .from("scan_runs")
        .select("id, scanner_name, root_path, scanned_at")
        .order("scanned_at", { ascending: false })
        .limit(500);

      if (runError) throw runError;

      const runList = (runs || []) as Run[];
      setAllRuns(runList);

      const latestByCode = new Map<string, Run>();

      runList.forEach((run) => {
        if (!latestByCode.has(run.scanner_name)) {
          latestByCode.set(run.scanner_name, run);
        }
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
          .order("backup_date", { ascending: false });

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

  // Login username admin dipetakan ke email Supabase.
  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (username.trim().toLowerCase() !== ADMIN_USERNAME) {
      setError("Username tidak dikenal.");
      return;
    }

    if (!ADMIN_EMAIL) {
      setError(
        "Email admin belum dikonfigurasi pada file .env.local."
      );
      return;
    }

    if (!password) {
      setError("Password wajib diisi.");
      return;
    }

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email: ADMIN_EMAIL,
        password,
      });

    if (loginError) {
      setError("Username atau password salah.");
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSelectedCode(null);
    setUsername("");
    setPassword("");
  }

  const totals = useMemo(
    () => ({
      online: devices.filter((d) => d.status === "ONLINE").length,
      late: devices.filter((d) => d.status === "TERLAMBAT").length,
      offline: devices.filter((d) => d.status === "OFFLINE").length,
      notScanned: devices.filter((d) => d.status === "BELUM SCAN").length,
    }),
    [devices]
  );

  const filteredDevices = devices.filter((device) =>
    `${device.name} ${device.code}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const selected = devices.find(
    (device) => device.code === selectedCode
  );

  const selectedDays = selected?.days || [];

  const monthDays = selectedDays.filter(
    (day) => dateKey(day.backup_date).slice(0, 7) === selectedMonth
  );

  const backupDateSet = new Set(
    monthDays.map((day) => dateKey(day.backup_date))
  );

  const firstDay = new Date(
    `${selectedMonth}-01T00:00:00`
  ).getDay();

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
    ? selectedDays.filter(
        (day) => dateKey(day.backup_date) === selectedDate
      )
    : selectedDays;

  const selectedHistory = selected
    ? allRuns
        .filter((run) => run.scanner_name === selected.code)
        .slice(0, 10)
    : [];

  // HALAMAN LOGIN
  if (!session) {
    return (
      <main className="center">
        <form className="login" onSubmit={handleLogin}>
          <div className="brand">
            <div className="cloudmark">
              <Camera size={22} />
            </div>

            <div>
              <div>CCTV Backup Monitor</div>
              <small
                style={{
                  color: colors.muted,
                  fontWeight: 400,
                }}
              >
                RO 12 SURABAYA
              </small>
            </div>
          </div>

          <h2 style={{ marginTop: 30 }}>
            Masuk Dashboard
          </h2>

          <p
            style={{
              color: colors.muted,
              fontSize: 13,
            }}
          >
            Silakan login sebagai administrator untuk
            melihat monitoring backup CCTV.
          </p>

          <label className="field-label">
            Username
          </label>

          <input
            className="login-input"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Masukkan username"
            autoComplete="username"
            required
          />

          <label className="field-label">
            Password
          </label>

          <input
            className="login-input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Masukkan password"
            autoComplete="current-password"
            required
          />

          {error && (
            <div className="error">
              {error}
            </div>
          )}

          <button
            className="primary-button"
            type="submit"
          >
            Masuk sebagai Admin
          </button>

          <div
            style={{
              textAlign: "center",
              marginTop: 18,
              color: colors.muted,
              fontSize: 11,
            }}
          >
            CCTV Backup Monitor V4 Cloud
          </div>
        </form>
      </main>
    );
  }

  // DASHBOARD
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="cloudmark">
            <Camera size={21} />
          </div>

          <div>
            <div className="brand-title">
              CCTV Backup Monitor
            </div>

            <div className="brand-subtitle">
              RO 12 SURABAYA · MULTI UK
            </div>
          </div>
        </div>

        <div className="top-actions">
          <span className="connection">
            <span /> CONNECTED
          </span>

          <button
            className="icon-button"
            onClick={loadData}
            title="Refresh"
          >
            <RefreshCw
              size={17}
              className={loading ? "spin" : ""}
            />
          </button>

          <button
            className="icon-button"
            onClick={handleLogout}
            title="Keluar"
          >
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
              <ArrowLeft size={16} />
              Kembali ke Monitoring
            </button>

            <div className="page-heading">
              <div>
                <div className="eyebrow">
                  DETAIL LOKASI UK
                </div>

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
                      (sum, day) =>
                        sum + (day.total_files || 0),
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

            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>
                    <CalendarDays size={18} />
                    Kalender Backup
                  </h2>

                  <p>
                    Tanggal berwarna hijau menandakan folder
                    backup tersedia.
                  </p>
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
                {[
                  "Min",
                  "Sen",
                  "Sel",
                  "Rab",
                  "Kam",
                  "Jum",
                  "Sab",
                ].map((day) => (
                  <div
                    className="calendar-weekday"
                    key={day}
                  >
                    {day}
                  </div>
                ))}

                {calendarCells.map((day, index) => {
                  if (!day) {
                    return <div key={`blank-${index}`} />;
                  }

                  const key =
                    `${selectedMonth}-${String(day).padStart(2, "0")}`;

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
                        setSelectedDate(
                          selectedDate === key ? "" : key
                        )
                      }
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              <div className="calendar-legend">
                <span>
                  <i /> Backup tersedia
                </span>

                <span>
                  <i className="legend-empty" />
                  Tidak ada backup
                </span>
              </div>
            </section>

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
                      <tr
                        key={
                          day.id ||
                          `${day.backup_date}-${index}`
                        }
                      >
                        <td>{dateKey(day.backup_date)}</td>

                        <td>
                          {day.folder_name ||
                            dateKey(day.backup_date)}
                        </td>

                        <td>{day.direct_entries ?? 0}</td>

                        <td>
                          {(day.total_files || 0)
                            .toLocaleString("id-ID")}
                        </td>

                        <td>
                          {formatDate(
                            day.latest_file_modified_at
                          )}
                        </td>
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

            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>Riwayat Scan</h2>
                  <p>
                    10 aktivitas scan terakhir dari lokasi ini.
                  </p>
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
                      <small>
                        {formatDate(run.scanned_at)}
                      </small>
                    </div>

                    <span className="history-code">
                      {selected.code}
                    </span>
                  </div>
                ))}

                {selectedHistory.length === 0 && (
                  <div className="empty-cell">
                    Belum ada riwayat scan.
                  </div>
                )}
              </div>
            </section>
          </>
        ) : (
          <>
            <div className="page-heading main-heading">
              <div>
                <div className="eyebrow">
                  MONITORING CENTER · RO 12 SURABAYA
                </div>

                <h1>Monitoring Backup CCTV</h1>

                <p>
                  Pemantauan 13 PC CCTV dari seluruh lokasi UK.
                </p>
              </div>

              <div className="updated-label">
                <ShieldCheck size={17} />
                Data Cloud
              </div>
            </div>

            <div className="summary-grid">
              <div className="summary-card">
                <span className="summary-label">Online</span>
                <strong className="green-number">
                  {totals.online}
                </strong>
                <small>Dari 13 PC CCTV</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">Terlambat</span>
                <strong>{totals.late}</strong>
                <small>Scan lebih dari 60 menit</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">Offline</span>
                <strong className="red-number">
                  {totals.offline}
                </strong>
                <small>Scan lebih dari 90 menit</small>
              </div>

              <div className="summary-card">
                <span className="summary-label">
                  Belum scan
                </span>
                <strong>{totals.notScanned}</strong>
                <small>Belum mengirim data</small>
              </div>
            </div>

            <section className="content-panel">
              <div className="section-title">
                <div>
                  <h2>Monitoring 13 UK</h2>
                  <p>
                    Status koneksi dan backup setiap PC CCTV.
                  </p>
                </div>

                <div className="table-tools">
                  <div className="search-box">
                    <Search size={16} />

                    <input
                      value={search}
                      onChange={(e) =>
                        setSearch(e.target.value)
                      }
                      placeholder="Cari nama atau kode UK..."
                    />
                  </div>

                  <button
                    className="refresh-button"
                    onClick={loadData}
                  >
                    <RefreshCw size={15} />
                    Refresh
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
                        onClick={() =>
                          setSelectedCode(device.code)
                        }
                      >
                        <td className="location-name">
                          {device.name}
                        </td>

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
                            (sum, day) =>
                              sum + (day.total_files || 0),
                            0
                          ).toLocaleString("id-ID")}
                        </td>

                        <td>
                          {formatDate(device.run?.scanned_at)}
                        </td>

                        <td>
                          <ChevronLeft
                            size={16}
                            className="row-arrow"
                          />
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
                Menampilkan {filteredDevices.length} dari{" "}
                {devices.length} lokasi UK

                {loading && (
                  <span> · Memuat data...</span>
                )}
              </div>
            </section>

            {error && <div className="error">{error}</div>}

            <footer className="page-footer">
              CCTV Backup Monitor V4 Cloud · RO 12 Surabaya
            </footer>
          </>
        )}
      </section>
    </main>
  );
}

export default App;

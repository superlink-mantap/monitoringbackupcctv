
import { useEffect, useState, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  Camera, Cloud, Folder, RefreshCw, ShieldCheck,
  LogOut, Search, Activity, Monitor, Clock
} from "lucide-react";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const supabase = url && key ? createClient(url, key) : null;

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
  root_path: string;
  scanned_at: string;
  status?: string;
  scanner_name: string;
};

type Day = {
  id: string;
  scan_run_id: string;
  backup_date: string;
  folder_name: string;
  direct_entries: number;
  direct_folders: number;
  total_files: number;
  latest_file_modified_at: string | null;
  folder_path: string;
};

type Device = {
  code: string;
  name: string;
  run: Run | null;
  days: Day[];
};

function getStatus(run: Run | null) {
  if (!run) return "Belum Scan";

  const minutes =
    (Date.now() - new Date(run.scanned_at).getTime()) / 60000;

  if (minutes <= 60 && minutes >= -5) return "Online";
  if (minutes <= 90) return "Terlambat";
  return "Offline";
}

function statusColor(status: string) {
  if (status === "Online") return "#16a34a";
  if (status === "Terlambat") return "#d97706";
  if (status === "Offline") return "#dc2626";
  return "#64748b";
}

function formatDate(value?: string | null) {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID");
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [devices, setDevices] = useState<Device[]>(
    LOCATIONS.map(item => ({
      ...item,
      run: null,
      days: [],
    }))
  );

  const [runs, setRuns] = useState<Run[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedCode, setSelectedCode] = useState("0394");

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data } = supabase.auth.onAuthStateChange(
      (_event, newSession) => setSession(newSession)
    );

    return () => data.subscription.unsubscribe();
  }, []);

  async function login(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;

    setBusy(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) setError(error.message);
    setBusy(false);
  }

  async function load() {
    if (!supabase || !session) return;

    setBusy(true);
    setError("");

    try {
      // Ambil riwayat scan terbaru
      const { data: runData, error: runError } = await supabase
        .from("scan_runs")
        .select("*")
        .order("scanned_at", { ascending: false })
        .limit(500);

      if (runError) throw runError;

      const runList = (runData || []) as Run[];
      setRuns(runList);

      // Cari scan terbaru untuk setiap kode UK
      const latestMap = new Map<string, Run>();

      for (const run of runList) {
        const code = String(run.scanner_name || "").trim();

        if (
          LOCATIONS.some(location => location.code === code) &&
          !latestMap.has(code)
        ) {
          latestMap.set(code, run);
        }
      }

      const latestRuns = LOCATIONS
        .map(location => latestMap.get(location.code))
        .filter((run): run is Run => Boolean(run));

      const runIds = latestRuns.map(run => run.id);

      let dayList: Day[] = [];

      // Ambil detail folder dari scan terbaru masing-masing UK
      if (runIds.length > 0) {
        const { data: dayData, error: dayError } = await supabase
          .from("backup_dates")
          .select("*")
          .in("scan_run_id", runIds)
          .order("backup_date", { ascending: false });

        if (dayError) throw dayError;

        dayList = (dayData || []) as Day[];
      }

      const updatedDevices = LOCATIONS.map(location => {
        const run = latestMap.get(location.code) || null;

        const days = run
          ? dayList.filter(day => day.scan_run_id === run.id)
          : [];

        return {
          ...location,
          run,
          days,
        };
      });

      setDevices(updatedDevices);

    } catch (err: any) {
      setError(err.message || "Gagal memuat data");
    }

    setBusy(false);
  }

  useEffect(() => {
    if (session) load();
  }, [session]);

  if (!url || !key) {
    return (
      <main className="center">
        <section className="login">
          <Camera />
          <h1>Konfigurasi belum lengkap</h1>
          <p>Periksa konfigurasi Supabase pada file environment.</p>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="center">
        <form className="login" onSubmit={login}>
          <div className="brand">
            <Camera />
            <span>CCTV BACKUP MONITOR</span>
          </div>

          <h1>Masuk Dashboard</h1>
          <p>Akses khusus pengguna yang diizinkan.</p>

          <label>Email</label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />

          <button disabled={busy}>
            {busy ? "Memproses..." : "Masuk"}
          </button>

          {error && <p className="error">{error}</p>}

          <small>
            <ShieldCheck size={14} /> Private dashboard
          </small>
        </form>
      </main>
    );
  }

  const onlineCount = devices.filter(
    d => getStatus(d.run) === "Online"
  ).length;

  const lateCount = devices.filter(
    d => getStatus(d.run) === "Terlambat"
  ).length;

  const offlineCount = devices.filter(
    d => getStatus(d.run) === "Offline"
  ).length;

  const notScannedCount = devices.filter(
    d => getStatus(d.run) === "Belum Scan"
  ).length;

  const selected = devices.find(
    d => d.code === selectedCode
  ) || devices[0];

  const folderCount = devices.reduce(
    (sum, d) => sum + d.days.length, 0
  );

  const totalEntries = devices.reduce(
    (sum, d) => sum + d.days.reduce(
      (sub, day) => sub + (Number(day.direct_entries) || 0), 0
    ), 0
  );

  const totalFiles = devices.reduce(
    (sum, d) => sum + d.days.reduce(
      (sub, day) => sub + (Number(day.total_files) || 0), 0
    ), 0
  );

  const filtered = selected.days.filter(d =>
    String(d.backup_date).includes(query) ||
    (d.folder_path || "").toLowerCase().includes(query.toLowerCase())
  );

  return (
    <main className="shell">

      <header>
        <div className="brand">
          <Camera />
          <span>
            CCTV BACKUP MONITOR
            <small>V4 CLOUD · MULTI UK</small>
          </span>
        </div>

        <div className="actions">
          <span className="online"><i /> Cloud</span>

          <button className="ghost" onClick={load} disabled={busy}>
            <RefreshCw size={16} />
            {busy ? "Memuat..." : "Refresh"}
          </button>

          <button
            className="ghost"
            onClick={() => supabase?.auth.signOut()}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <section className="welcome">
        <div>
          <p className="eyebrow">MONITORING CENTER · RO 12 SURABAYA</p>
          <h1>Monitoring Backup CCTV</h1>
          <p>Pemantauan 13 PC CCTV dari seluruh lokasi UK.</p>
        </div>

        <div className="cloudmark">
          <Cloud size={30} />
          <b>CONNECTED</b>
        </div>
      </section>

      {error && <p className="error">{error}</p>}

      <section className="stats">
        <article>
          <span>Online</span>
          <b style={{ color: "#16a34a" }}>{onlineCount}</b>
          <small>Dari 13 PC CCTV</small>
        </article>

        <article>
          <span>Terlambat</span>
          <b style={{ color: "#d97706" }}>{lateCount}</b>
          <small>Scan lebih dari 60 menit</small>
        </article>

        <article>
          <span>Offline</span>
          <b style={{ color: "#dc2626" }}>{offlineCount}</b>
          <small>Scan lebih dari 90 menit</small>
        </article>

        <article>
          <span>Belum scan</span>
          <b>{notScannedCount}</b>
          <small>Belum mengirim data</small>
        </article>
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2><Monitor size={19} /> Monitoring 13 UK</h2>
            <p>Status koneksi dan backup setiap PC CCTV.</p>
          </div>
          <small>{onlineCount} dari 13 PC online</small>
        </div>

        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: 14,
          padding: "8px 0"
        }}>
          {devices.map(device => {
            const status = getStatus(device.run);
            const color = statusColor(status);
            const selectedCard = selectedCode === device.code;

            const files = device.days.reduce(
              (sum, day) => sum + (Number(day.total_files) || 0), 0
            );

            return (
              <button
                key={device.code}
                onClick={() => {
                  setSelectedCode(device.code);
                  setQuery("");
                }}
                style={{
                  textAlign: "left",
                  padding: 16,
                  borderRadius: 12,
                  border: selectedCard
                    ? "2px solid #2563eb"
                    : "1px solid #e2e8f0",
                  background: selectedCard ? "#eff6ff" : "#ffffff",
                  color: "#172033",
                  cursor: "pointer",
                  minHeight: 145
                }}
              >
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8
                }}>
                  <Monitor size={22} color="#2563eb" />
                  <span style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color,
                    background: `${color}18`,
                    padding: "5px 8px",
                    borderRadius: 20
                  }}>
                    {status.toUpperCase()}
                  </span>
                </div>

                <div style={{
                  fontWeight: 700,
                  fontSize: 14,
                  marginTop: 12
                }}>
                  {device.name}
                </div>

                <div style={{
                  color: "#64748b",
                  fontSize: 12,
                  marginTop: 3
                }}>
                  Kode UK: {device.code}
                </div>

                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: 13,
                  fontSize: 12
                }}>
                  <span>Folder: <b>{device.days.length}</b></span>
                  <span>File: <b>{files.toLocaleString("id-ID")}</b></span>
                </div>

                <div style={{
                  fontSize: 10,
                  color: "#64748b",
                  marginTop: 9
                }}>
                  Scan: {device.run ? formatDate(device.run.scanned_at) : "Belum pernah"}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="stats">
        <article>
          <span>Total folder tanggal</span>
          <b>{folderCount.toLocaleString("id-ID")}</b>
          <small>Gabungan 13 UK</small>
        </article>

        <article>
          <span>Jumlah isi folder</span>
          <b>{totalEntries.toLocaleString("id-ID")}</b>
          <small>Isi langsung folder tanggal</small>
        </article>

        <article>
          <span>Total file backup</span>
          <b>{totalFiles.toLocaleString("id-ID")}</b>
          <small>Termasuk subfolder</small>
        </article>

        <article>
          <span>Lokasi dipilih</span>
          <b className="time">{selected.name}</b>
          <small>Kode UK: {selected.code}</small>
        </article>
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2><Activity size={19} /> Detail Backup CCTV</h2>
            <p>
              {selected.name} · Kode UK {selected.code}
            </p>
          </div>

          <div className="search">
            <Search size={16} />
            <input
              placeholder="Cari tanggal atau lokasi..."
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div style={{
          display: "flex",
          gap: 18,
          flexWrap: "wrap",
          marginBottom: 16,
          fontSize: 13
        }}>
          <span><Clock size={14} /> Scan terakhir: {
            formatDate(selected.run?.scanned_at)
          }</span>
          <span>Root: {selected.run?.root_path || "-"}</span>
        </div>

        <div className="tablewrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Jumlah isi</th>
                <th>Subfolder</th>
                <th>Total file</th>
                <th>Status</th>
                <th>Modifikasi terakhir</th>
                <th>Lokasi</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(d => (
                <tr key={d.id}>
                  <td><b>{d.backup_date}</b></td>
                  <td>{d.direct_entries ?? 0}</td>
                  <td>{d.direct_folders ?? 0}</td>
                  <td>{d.total_files ?? 0}</td>
                  <td>
                    {Number(d.direct_entries) === 0
                      ? "Belum Ada Data"
                      : "Tersedia"}
                  </td>
                  <td>{formatDate(d.latest_file_modified_at)}</td>
                  <td className="path">{d.folder_path}</td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={7} className="empty">
                    {selected.run
                      ? "Belum ada folder tanggal pada hasil scan ini."
                      : "PC ini belum mengirim data scan."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <div className="panelhead">
          <div>
            <h2><Folder size={19} /> Riwayat Scan</h2>
            <p>20 pemindaian terakhir dari seluruh PC CCTV.</p>
          </div>
        </div>

        <div className="runs">
          {runs.slice(0, 20).map(r => {
            const location = LOCATIONS.find(
              item => item.code === r.scanner_name
            );

            return (
              <div className="run" key={r.id}>
                <div>
                  <b>{formatDate(r.scanned_at)}</b>
                  <small>{r.root_path}</small>
                </div>
                <span>
                  {location?.name || r.scanner_name}
                  {" ("}{r.scanner_name}{")"}
                </span>
                <em>{r.status || "success"}</em>
              </div>
            );
          })}

          {!runs.length && (
            <p className="empty">Belum ada riwayat scan.</p>
          )}
        </div>
      </section>

      <footer>
        CCTV Backup Monitor V4 Cloud · 13 UK · Interval scan 30 menit
      </footer>

    </main>
  );
}

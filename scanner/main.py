import os, sys, json, time, re, logging
from pathlib import Path
from datetime import datetime
import requests

APP_DIR = Path(os.getenv("APPDATA", str(Path.home()))) / "CCTVBackupMonitor"
APP_DIR.mkdir(parents=True, exist_ok=True)
CONFIG = APP_DIR / "config.json"
LOG = APP_DIR / "scanner.log"

logging.basicConfig(filename=LOG, level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(message)s")

def load_config():
    if not CONFIG.exists():
        sample = Path(__file__).with_name("config.example.json")
        CONFIG.write_text(sample.read_text(encoding="utf-8"), encoding="utf-8")
        print(f"Config dibuat: {CONFIG}. Isi konfigurasi lalu jalankan ulang.")
        input("Tekan Enter untuk keluar...")
        sys.exit(0)
    return json.loads(CONFIG.read_text(encoding="utf-8"))

def valid_date(name):
    if not re.fullmatch(r"\d{8}", name):
        return None
    try:
        return datetime.strptime(name, "%Y%m%d").date().isoformat()
    except ValueError:
        return None

def scan(root):
    root = Path(root)
    if not root.exists() or not root.is_dir():
        raise RuntimeError(f"Folder root tidak ditemukan: {root}")
    rows = []
    for folder in sorted(root.iterdir(), key=lambda p: p.name):
        if not folder.is_dir():
            continue
        date_value = valid_date(folder.name)
        if not date_value:
            continue
        try:
            direct = list(folder.iterdir())
            direct_folders = sum(1 for p in direct if p.is_dir())
            recursive_files = 0
            latest = None
            for base, dirs, names in os.walk(folder):
                for name in names:
                    fp = Path(base) / name
                    try:
                        st = fp.stat()
                        recursive_files += 1
                        stamp = datetime.fromtimestamp(st.st_mtime).astimezone().isoformat(timespec="seconds")
                        if latest is None or stamp > latest:
                            latest = stamp
                    except (OSError, PermissionError):
                        continue
            rows.append({
                "backup_date": date_value, "folder_name": folder.name,
                "folder_path": str(folder), "direct_entries": len(direct),
                "direct_folders": direct_folders, "recursive_files": recursive_files,
                "latest_file_modified_at": latest
            })
        except (OSError, PermissionError) as e:
            logging.warning("Tidak dapat membaca %s: %s", folder, e)
    return rows

def send(cfg, folders, started):
    payload = {"scanner_name": cfg.get("scanner_name", "CCTV Windows Scanner"),
               "root_path": cfg["root_folder"], "started_at": started,
               "folders": folders}
    response = requests.post(cfg["ingest_url"], json=payload,
        headers={"x-scanner-token": cfg["scanner_token"]}, timeout=90)
    response.raise_for_status()
    return response.json()

def main():
    cfg = load_config()
    interval = max(5, int(cfg.get("interval_minutes", 30))) * 60
    logging.info("Scanner mulai. Root=%s interval=%s", cfg["root_folder"], interval//60)
    while True:
        started = datetime.now().astimezone().isoformat(timespec="seconds")
        try:
            rows = scan(cfg["root_folder"])
            result = send(cfg, rows, started)
            logging.info("Scan sukses: %s tanggal; response=%s", len(rows), result)
        except Exception:
            logging.exception("Scan gagal")
        time.sleep(interval)

if __name__ == "__main__":
    main()

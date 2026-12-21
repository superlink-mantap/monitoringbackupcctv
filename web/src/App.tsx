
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
  {selectedStorage && selectedStorage.total > 0 ? (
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
        {selectedDrives
          .slice()
          .sort((a, b) =>
            a.drive.localeCompare(b.drive)
          )
          .map((drive) => {
            const percent = Number(drive.used_percent || 0);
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

                    <small>
                      {drive.scanner_name}
                    </small>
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
                      width: `${Math.min(100, Math.max(0, percent))}%`,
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
</section>

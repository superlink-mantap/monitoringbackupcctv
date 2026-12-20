import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-scanner-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const expected = Deno.env.get("SCANNER_TOKEN");
  const supplied = req.headers.get("x-scanner-token");
  if (!expected || supplied !== expected) {
    return new Response(JSON.stringify({ error: "Unauthorized scanner" }), {
      status: 401, headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    if (!body.root_path || !Array.isArray(body.folders)) {
      return new Response(JSON.stringify({ error: "Invalid payload" }), {
        status: 400, headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const totalEntries = body.folders.reduce((n: number, f: any) => n + Number(f.direct_entries || 0), 0);
    const totalFiles = body.folders.reduce((n: number, f: any) => n + Number(f.recursive_files || 0), 0);

    const { data: run, error: runError } = await supabase.from("scan_runs").insert({
      scanner_name: body.scanner_name || "CCTV Windows Scanner",
      root_path: body.root_path,
      started_at: body.started_at || new Date().toISOString(),
      completed_at: new Date().toISOString(),
      date_folder_count: body.folders.length,
      total_entries: totalEntries,
      total_files: totalFiles,
      status: "success",
    }).select().single();

    if (runError) throw runError;

    const rows = body.folders.map((f: any) => ({
      scan_run_id: run.id,
      backup_date: f.backup_date,
      folder_name: f.folder_name,
      folder_path: f.folder_path,
      direct_entries: f.direct_entries,
      direct_folders: f.direct_folders,
      recursive_files: f.recursive_files,
      latest_file_modified_at: f.latest_file_modified_at || null,
    }));

    if (rows.length) {
      const { error } = await supabase.from("backup_dates").insert(rows);
      if (error) throw error;
    }

    // Optional Google Sheets snapshot sync. Credentials remain server-side.
    let sheets = "not_configured";
    const saRaw = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
    const spreadsheetId = Deno.env.get("GOOGLE_SPREADSHEET_ID");
    if (saRaw && spreadsheetId) {
      try {
        await syncGoogleSheet(JSON.parse(saRaw), spreadsheetId,
          Deno.env.get("GOOGLE_WORKSHEET") || "Monitoring", body);
        sheets = "synced";
      } catch (e) {
        console.error("Google Sheets sync failed", e);
        sheets = "failed";
      }
    }

    return new Response(JSON.stringify({ ok: true, scan_run_id: run.id, google_sheets: sheets }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "Could not save scan" }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});

async function syncGoogleSheet(sa: any, spreadsheetId: string, worksheet: string, body: any) {
  const enc = (s: string) => btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  const unsigned = `${enc(JSON.stringify(header))}.${enc(JSON.stringify(claim))}`;
  const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\n/g, "");
  const binary = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", binary, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const jwt = `${unsigned}.${enc(String.fromCharCode(...new Uint8Array(signature)))}`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok) throw new Error("Google token request failed");

  const values = [
    ["Tanggal", "Jumlah Isi", "Jumlah Folder", "Total File", "File Terakhir Diubah", "Lokasi Folder"],
    ...body.folders.map((f: any) => [f.backup_date, f.direct_entries, f.direct_folders,
      f.recursive_files, f.latest_file_modified_at || "", f.folder_path]),
  ];
  const range = `${worksheet}!A:F`;
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`;
  const clearRes = await fetch(`${base}:clear`, {
    method: "POST", headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!clearRes.ok) throw new Error("Google Sheets clear failed");
  const updateRes = await fetch(`${base}?valueInputOption=RAW`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${tokenData.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ values }),
  });
  if (!updateRes.ok) throw new Error("Google Sheets update failed");
}

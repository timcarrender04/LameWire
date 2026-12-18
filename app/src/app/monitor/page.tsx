"use client";

import { useCallback, useEffect, useState } from "react";
import { useFavorites } from "@/context/FavoritesContext";

type TopDownloadItem = {
  fileId: string;
  title: string;
  category: string;
  salesCount: number;
  revenueCents: number;
};

type LiveStoreStats = {
  filesSoldToday: number;
  revenueTodayCents: number;
  topDownloads: Array<TopDownloadItem>;
  updatedAt: string;
};

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/+$/, "");
const POLL_INTERVAL_MS = 3000;

function formatUsd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function MonitorPage() {
  const { user, isAdmin, signInAsAdmin, signInAsDemoUser, signOut } = useFavorites();
  const [stats, setStats] = useState<LiveStoreStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    if (!user) {
      setStats(null);
      setError("401 Unauthorized — Sign in as an admin to access Network Monitor.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`${API_URL}/monitor/stats`, {
        headers: { "x-user-id": user.id },
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        const body = await res.json().catch(() => ({}));
        setStats(null);
        setError(
          `${res.status} Access Denied — ${body.error ?? "Only admins can view live store stats."}`,
        );
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError(`Telemetry error (${res.status})`);
        setLoading(false);
        return;
      }
      const data: LiveStoreStats = await res.json();
      setStats(data);
      setError(null);
    } catch {
      setError("Connection refused — unable to reach LameWire telemetry node on port 3001.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setLoading(true);
    void fetchStats();
    const timer = window.setInterval(() => {
      void fetchStats();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [fetchStats]);

  return (
    <main className="store">
      <p className="store-kicker">Network Telemetry · Live Poll (3s)</p>
      <h1>Monitor</h1>
      <p className="store-lead">
        Real-time P2P storefront node stats: files sold today, revenue, and top 5 downloads.
      </p>

      {/* Session / Role Switcher for QA */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem",
          alignItems: "center",
          padding: "0.65rem 0.85rem",
          marginBottom: "1.25rem",
          border: "1px solid currentColor",
          borderRadius: "0.35rem",
          fontFamily: "monospace",
          fontSize: "0.85rem",
        }}
      >
        <span>
          NODE USER: <strong>{user ? `${user.email} (${user.id})` : "GUEST"}</strong> · ROLE:{" "}
          <strong>{isAdmin ? "ADMIN" : "NON-ADMIN"}</strong>
        </span>
        <span style={{ flex: 1 }} />
        <button type="button" onClick={signInAsDemoUser} style={{ padding: "0.25rem 0.5rem" }}>
          Switch to Member
        </button>
        <button type="button" onClick={signInAsAdmin} style={{ padding: "0.25rem 0.5rem" }}>
          Switch to Admin
        </button>
        {user && (
          <button type="button" onClick={signOut} style={{ padding: "0.25rem 0.5rem" }}>
            Sign Out
          </button>
        )}
      </div>

      {!isAdmin || error ? (
        <section
          role="alert"
          style={{
            padding: "1.25rem",
            border: "2px solid #fb7185",
            background: "rgba(244, 63, 94, 0.12)",
            borderRadius: "0.4rem",
            fontFamily: "monospace",
          }}
        >
          <p style={{ fontWeight: 700, marginBottom: "0.4rem" }}>[ACCESS DENIED // ADMIN ONLY]</p>
          <p>{error ?? "403 Forbidden — Only administrators can view live store telemetry."}</p>
        </section>
      ) : loading && !stats ? (
        <p style={{ fontFamily: "monospace" }}>Connecting to LameWire telemetry stream…</p>
      ) : stats ? (
        <div style={{ display: "grid", gap: "1.25rem", fontFamily: "monospace" }}>
          {/* KPI Readouts */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
              gap: "1rem",
            }}
          >
            <div
              style={{
                padding: "1rem",
                border: "1px solid currentColor",
                borderRadius: "0.35rem",
                background: "rgba(16, 185, 129, 0.08)",
              }}
            >
              <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>FILES SOLD TODAY</div>
              <div style={{ fontSize: "2rem", fontWeight: 700, marginTop: "0.25rem" }}>
                {stats.filesSoldToday}
              </div>
            </div>

            <div
              style={{
                padding: "1rem",
                border: "1px solid currentColor",
                borderRadius: "0.35rem",
                background: "rgba(16, 185, 129, 0.08)",
              }}
            >
              <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>REVENUE TODAY</div>
              <div style={{ fontSize: "2rem", fontWeight: 700, marginTop: "0.25rem" }}>
                {formatUsd(stats.revenueTodayCents)}
              </div>
            </div>

            <div
              style={{
                padding: "1rem",
                border: "1px solid currentColor",
                borderRadius: "0.35rem",
              }}
            >
              <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>LAST SYNC (AUTO-POLL 3S)</div>
              <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: "0.55rem" }}>
                {new Date(stats.updatedAt).toLocaleTimeString()}
              </div>
            </div>
          </div>

          {/* Top 5 Downloads Table */}
          <div
            style={{
              border: "1px solid currentColor",
              borderRadius: "0.35rem",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "0.65rem 1rem",
                borderBottom: "1px solid currentColor",
                fontWeight: 700,
              }}
            >
              TOP 5 DOWNLOADS (ALL-TIME PAID)
            </div>
            {stats.topDownloads.length === 0 ? (
              <p style={{ padding: "1rem" }}>No paid downloads recorded yet.</p>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid currentColor", fontSize: "0.8rem" }}>
                    <th style={{ padding: "0.6rem 1rem" }}>#</th>
                    <th style={{ padding: "0.6rem 1rem" }}>FILE</th>
                    <th style={{ padding: "0.6rem 1rem" }}>CATEGORY</th>
                    <th style={{ padding: "0.6rem 1rem" }}>SOLD</th>
                    <th style={{ padding: "0.6rem 1rem" }}>REVENUE</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topDownloads.map((item, idx) => (
                    <tr key={item.fileId} style={{ borderBottom: "1px solid rgba(128,128,128,0.25)" }}>
                      <td style={{ padding: "0.6rem 1rem" }}>{idx + 1}</td>
                      <td style={{ padding: "0.6rem 1rem", fontWeight: 600 }}>{item.title}</td>
                      <td style={{ padding: "0.6rem 1rem" }}>{item.category}</td>
                      <td style={{ padding: "0.6rem 1rem" }}>{item.salesCount}</td>
                      <td style={{ padding: "0.6rem 1rem" }}>{formatUsd(item.revenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : null}
    </main>
  );
}

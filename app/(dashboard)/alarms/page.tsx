"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Info, CheckCircle2, Trash2 } from "lucide-react";
import { supabase } from "@/app/lib/db";
import { getSessionAction } from "@/app/login/action";

interface AlarmLog {
  id: number;
  type: "critical" | "warning" | "resolved";
  title: string;
  description: string;
  resolved: boolean;
  created_at: string;
}

export default function AlarmsPage() {
  const [alarms, setAlarms] = useState<AlarmLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState<number>(0);
  const [userRole, setUserRole] = useState<string>("");

  const timeAgo = (dateString: string) => {
    if (!now) {
      return new Date(dateString).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      });
    }

    const diffSeconds = Math.max(
      0,
      Math.floor((now - new Date(dateString).getTime()) / 1000),
    );
    if (diffSeconds < 60) return "Baru saja";
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes} menit yang lalu`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} jam yang lalu`;
    return new Date(dateString).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  useEffect(() => {
    getSessionAction().then((session) => setUserRole(session.role));

    const initialTick = setTimeout(() => {
      setNow(Date.now());
    }, 0);

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 30000);

    const fetchAlarms = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("alarm_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (!error && data) {
        setAlarms(data as AlarmLog[]);
      }
      setLoading(false);
    };

    fetchAlarms();

    const channel = supabase
      .channel(`realtime-alarm-logs-${Date.now()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alarm_logs" },
        () => {
          fetchAlarms();
        },
      )
      .subscribe();

    return () => {
      clearTimeout(initialTick);
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  // Fungsi tombol Acknowledge: menghapus record dari tabel alarm_logs Supabase
  const handleAcknowledge = async (id: number) => {
    const { error } = await supabase.from("alarm_logs").delete().eq("id", id);

    if (!error) {
      setAlarms((prev) => prev.filter((item) => item.id !== id));
    } else {
      alert(`Gagal menghapus alarm: ${error.message}`);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-800">System Alarms Log</h1>
          <p className="text-xs text-gray-400 mt-0.5">
            Pemberitahuan anomali ambang batas sistem daya
          </p>
        </div>

        <div className="space-y-4">
          {loading ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              Memuat riwayat alarm...
            </p>
          ) : alarms.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              Sistem normal. Belum ada anomali ambang batas yang tercatat.
            </p>
          ) : (
            alarms.map((alarm) => {
              const isActive = !alarm.resolved;
              const isCritical = isActive && alarm.type === "critical";
              const isWarning = isActive && alarm.type === "warning";

              const cardStyle = isCritical
                ? "bg-red-50/70 border-red-200"
                : isWarning
                  ? "bg-amber-50/70 border-amber-200"
                  : "bg-emerald-50/70 border-emerald-200";

              return (
                <div
                  key={alarm.id}
                  className={`flex items-start justify-between p-4 rounded-xl border transition ${cardStyle}`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="mt-0.5">
                      {isCritical && (
                        <AlertTriangle className="w-5 h-5 text-red-500" />
                      )}
                      {isWarning && <Info className="w-5 h-5 text-amber-500" />}
                      {!isActive && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-sm font-bold text-gray-800">
                          {alarm.title}
                        </h3>
                        {isActive && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                              isCritical
                                ? "bg-red-100 text-red-600"
                                : "bg-amber-100 text-amber-700"
                            }`}
                          >
                            AKTIF
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        {alarm.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0 ml-4">
                    <span className="text-[11px] text-gray-400">
                      {timeAgo(alarm.created_at)}
                    </span>

                    {/* Tombol Acknowledge muncul pada semua alarm aktif (resolved = false) */}
                    {isActive && userRole !== "manager" && (
                      <button
                        type="button"
                        onClick={() => handleAcknowledge(alarm.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 bg-white hover:bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg shadow-2xs transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Acknowledge
                      </button>
                    )}

                    {isActive && userRole === "manager" && (
                      <span className="inline-flex items-center text-2xl font-medium text-slate-400 bg-slate-100 px-2.5 py-1 rounded-md">
                        View Only
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

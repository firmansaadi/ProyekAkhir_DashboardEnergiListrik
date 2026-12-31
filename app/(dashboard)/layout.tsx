"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  Database,
  Activity,
  Bell,
  LogOut,
  ChevronLeft,
  PanelsTopLeft,
  Sun,
  Clock10Icon,
  AlertTriangle,
  Info,
  X,
  Volume2,
} from "lucide-react";
import { logoutAction, getSessionAction } from "../login/action";
import { supabase } from "../lib/db";

interface IncomingAlarm {
  id: number;
  type: "critical" | "warning" | "resolved";
  title: string;
  description: string;
  resolved: boolean;
  created_at: string;
}

const menuItems = [
  { label: "Overview", href: "/overview", icon: LayoutGrid },
  { label: "Energy", href: "/energy", icon: Database },
  { label: "Power", href: "/power", icon: Activity },
  { label: "Alarms", href: "/alarms", icon: Bell },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  // State Pop-Up dan Beep sound
  const [popupAlarm, setPopupAlarm] = useState<IncomingAlarm | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(soundEnabled);

  // State indikator koneksi, cuaca, jam, dan sidebar
  const [dbStatus, setDbStatus] = useState<
    "CONNECTING" | "CONNECTED" | "DISCONNECTED"
  >("CONNECTING");
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [weather, setWeather] = useState({ temp: "--", wind: "--" });
  const [dateTime, setDateTime] = useState<string>("");
  const [isCollapsed, setIsCollapsed] = useState(true);
  const [userSession, setUserSession] = useState({ username: "" });

  useEffect(() => {
    getSessionAction().then((data) => {
      setUserSession(data);
    });
  }, []);

  // Sinkronkan state soundEnabled ke ref agar terbaca terbaru di dalam useEffect utama
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    const uid = Date.now();
    let heartbeatInterval: NodeJS.Timeout | null = null;

    // Fungsi bunyi alarm berada di dalam useEffect agar bebas peringatan missing dependency
    const playAlarmSound = (severity: "critical" | "warning" | "resolved") => {
      if (!soundEnabledRef.current || typeof window === "undefined") return;
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        const beeps = severity === "critical" ? 3 : 1;

        for (let i = 0; i < beeps; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = severity === "critical" ? "square" : "sine";
          osc.frequency.setValueAtTime(
            severity === "critical" ? 880 : 620,
            ctx.currentTime + i * 0.22,
          );

          gain.gain.setValueAtTime(0.15, ctx.currentTime + i * 0.22);
          gain.gain.exponentialRampToValueAtTime(
            0.001,
            ctx.currentTime + i * 0.22 + 0.16,
          );

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(ctx.currentTime + i * 0.22);
          osc.stop(ctx.currentTime + i * 0.22 + 0.16);
        }
      } catch {
        // Browser memblokir audio jika halaman belum pernah diklik
      }
    };

    const sendHeartBeat = async () => {
      if (document.visibilityState === "visible") {
        const { error } = await supabase.rpc("update_web_heartbeat");
        if (error) console.error("Heartbeat RPC Error", error);
      }
    };

    const startHeartBeat = () => {
      sendHeartBeat();
      if (!heartbeatInterval) {
        heartbeatInterval = setInterval(sendHeartBeat, 4000);
      }
    };

    const stopHeartBeat = () => {
      if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        startHeartBeat();
      } else {
        stopHeartBeat();
      }
    };

    if (document.visibilityState === "visible") {
      startHeartBeat();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    // 1. Ukur kecepatan awal (Read Query) saat dashboard pertama dibuka
    const measureInitialRead = async () => {
      const start = performance.now();
      const { error } = await supabase
        .from("power_readings")
        .select("id")
        .limit(1);
      const end = performance.now();
      if (!error) {
        setLatencyMs(Math.round(end - start));
      }
    };
    measureInitialRead();

    // 2. Pantau status koneksi & ukur End-to-End Latency setiap kali Node-RED mengirim data
    const headerChannel = supabase
      .channel(`header-telemetry-monitor-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "power_readings" },
        (payload) => {
          const newData = payload.new as { created_at?: string };
          if (newData?.created_at) {
            const sentTime = new Date(newData.created_at).getTime();
            const receivedTime = Date.now();
            const delay = Math.max(1, receivedTime - sentTime);
            setLatencyMs(delay);
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setDbStatus("CONNECTED");
        } else if (
          status === "CLOSED" ||
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT"
        ) {
          setDbStatus("DISCONNECTED");
        } else {
          setDbStatus("CONNECTING");
        }
      });

    // 3. Ambil data suhu & angin lokal (Tenggilis Mejoyo, Surabaya)
    const fetchWeather = async () => {
      try {
        const res = await fetch(
          "https://api.open-meteo.com/v1/forecast?latitude=-7.3192&longitude=112.7617&current=temperature_2m,wind_speed_10m&timezone=Asia%2FJakarta",
        );
        const data = await res.json();
        if (data?.current) {
          setWeather({
            temp: Number(data.current.temperature_2m).toFixed(1),
            wind: Number(data.current.wind_speed_10m).toFixed(1),
          });
        }
      } catch (err) {
        console.error("Weather fetch error:", err);
      }
    };

    fetchWeather();
    const weatherInterval = setInterval(fetchWeather, 10 * 60 * 1000);

    // 4. Ambil dan update jam setiap 1 detik di dalam useEffect
    const updateClock = () => {
      const now = new Date();
      const formatted = now.toLocaleString("id-ID", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      setDateTime(formatted);
    };

    updateClock();
    const clockInterval = setInterval(updateClock, 1000);

    // 5. Subscribe Realtime untuk Pop-Up & Suara Alarm Global
    const alarmChannel = supabase
      .channel(`global-alarm-popup-${uid}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alarm_logs" },
        (payload) => {
          const newAlarm = payload.new as IncomingAlarm;
          if (
            !newAlarm.resolved &&
            (newAlarm.type === "critical" || newAlarm.type === "warning")
          ) {
            setPopupAlarm(newAlarm);
            playAlarmSound(newAlarm.type);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(headerChannel);
      supabase.removeChannel(alarmChannel);
      clearInterval(weatherInterval);
      clearInterval(clockInterval);
      stopHeartBeat();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const isPopupCritical = popupAlarm?.type === "critical";

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-dashboard-bg">
      {/* 1. SIDEBAR (Kiri) */}
      <aside
        className={`bg-sidebar-bg flex flex-col text-white shadow-xl transition-all duration-300 ${
          isCollapsed ? "w-20" : "w-64"
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 border-b border-blue-400/30 flex items-center justify-between overflow-hidden">
          <div className="flex items-center space-x-2 min-w-max">
            {!isCollapsed && (
              <span className="font-black text-xl tracking-tight bg-white text-sidebar-bg px-2 py-0.5 rounded">
                IoT
              </span>
            )}
            {!isCollapsed && (
              <span className="font-semibold text-lg tracking-wide">
                Dashboard
              </span>
            )}
          </div>

          {/* Tombol Panah Pemicu Minimize */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1 rounded hover:bg-white/10 transition cursor-pointer text-white focus:outline-none"
            aria-label="Minimize Sidebar"
          >
            {isCollapsed ? (
              <PanelsTopLeft className="h-6 w-10" />
            ) : (
              <ChevronLeft className="h-6 w-10" />
            )}
          </button>
        </div>

        {/* Menu Navigasi */}
        <nav className="flex-1 p-4 space-y-1 overflow-hidden">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={isCollapsed ? item.label : undefined}
                className={`flex items-center space-x-3 px-4 py-3 rounded-xl font-medium transition duration-150 ${
                  isActive
                    ? "bg-white/20 shadow-inner font-bold"
                    : "hover:bg-white/10 opacity-90 hover:opacity-100"
                }`}
              >
                <Icon className="h-5 w-5 flex-shrink-2" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {/* Tombol Logout */}
          <form action={logoutAction} className="w-full">
            <button
              type="submit"
              title={isCollapsed ? "Logout" : undefined}
              className="w-full flex items-center space-x-3 px-4 py-3 rounded-xl font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition duration-150 cursor-pointer"
            >
              <LogOut className="h-5 w-5 flex-shrink-2" />
              {!isCollapsed && <span>Logout</span>}
            </button>
          </form>
        </nav>

        {/* Footer Sidebar */}
        <div className="p-4 border-t border-blue-400/20 text-xs text-center opacity-70 font-light tracking-wide truncate">
          {isCollapsed ? "EMS" : "Energy Monitoring System"}
        </div>
      </aside>

      {/* 2. MAIN CONTENT CONTAINER (Kanan) */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Status Bar */}
        <header className="min-h-14 bg-sidebar-bg text-white px-3 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 shadow-md z-10">
          <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm font-semibold">
            <div className="flex items-center space-x-2 bg-black/20 px-2.5 sm:px-3 py-1 rounded-full">
              <span
                className={`h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full shrink-0 ${
                  dbStatus === "CONNECTED"
                    ? "bg-emerald-400 animate-pulse"
                    : dbStatus === "CONNECTING"
                      ? "bg-amber-400 animate-bounce"
                      : "bg-red-500"
                }`}
              />
              <span>
                {dbStatus === "CONNECTED"
                  ? "Connected"
                  : dbStatus === "CONNECTING"
                    ? "Connecting..."
                    : "Disconnected"}
              </span>

              {dbStatus === "CONNECTED" && (
                <>
                  <span className="opacity-40"> | </span>
                  <span className="flex items-center space-x-1 text-emerald-300 tabular-nums">
                    <Activity className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                    <span>{latencyMs}</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <span className="opacity-90 text-xs">#1</span>
              <span className="uppercase tracking-wider text-[10px] sm:text-xs bg-white/15 px-2 py-0.5 rounded">
                WORKSHOP
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 text-xs ml-auto">
            <div className="hidden md:flex items-center space-x-1.5 opacity-90">
              <Clock10Icon className="h-3.5 w-3.5 text-sky-300" />
              <span>{dateTime} WIB</span>
            </div>

            <div className="flex items-center gap-2 opacity-90 text-[11px] sm:text-xs">
              <span className="flex items-center gap-1">
                <Sun className="h-3.5 w-3.5 text-yellow-300" />
                <span>{weather.temp}°C</span>
              </span>
              <span className="hidden sm:inline">⚡ {weather.wind}m/s</span>
            </div>

            {/* Lencana Nama Pengguna Aktif */}
            <div className="flex items-center gap-2 pl-2 pr-2 sm:pr-3 py-1 rounded-xl bg-slate-100 border border-slate-200 shadow-xs">
              <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#436ca9] flex items-center justify-center text-white text-xs font-bold uppercase shrink-0">
                {userSession.username ? userSession.username.charAt(0) : "U"}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-800 capitalize">
                  {userSession.username || "Memuat..."}
                </p>
              </div>
            </div>

          </div>
        </header>

        {/* Halaman Konten Dinamis */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-6">{children}</main>
      </div>

      {/*3. Pop Up Alarm */}
      {popupAlarm && (
        <div className="fixed bottom-5 right-5 z-50 w-96 max-w-[calc(100vw-2rem)] animate-bounce">
          <div
            className={`rounded-2xl border p-4 shadow-xl backdrop-blur-md ${
              isPopupCritical
                ? "bg-red-50/95 border-red-300 text-red-950"
                : "bg-amber-50/95 border-amber-300 text-amber-950"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    isPopupCritical
                      ? "bg-red-100 text-red-600"
                      : "bg-amber-100 text-amber-600"
                  }`}
                >
                  {isPopupCritical ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <Info className="w-5 h-5" />
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                        isPopupCritical
                          ? "bg-red-600 text-white"
                          : "bg-amber-500 text-white"
                      }`}
                    >
                      {isPopupCritical ? "CRITICAL ALARM" : "WARNING"}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold mt-1">{popupAlarm.title}</h4>
                  <p className="text-xs opacity-80 mt-0.5 leading-relaxed">
                    {popupAlarm.description}
                  </p>

                  <div className="flex items-center gap-3 mt-3">
                    <Link
                      href="/alarms"
                      onClick={() => setPopupAlarm(null)}
                      className={`text-xs font-semibold underline ${
                        isPopupCritical ? "text-red-700" : "text-amber-800"
                      }`}
                    >
                      Buka Log Alarm →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSoundEnabled(!soundEnabled)}
                      className="inline-flex items-center gap-1 text-[11px] opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      {soundEnabled ? "Suara Aktif" : "Suara Bisu"}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPopupAlarm(null)}
                className="p-1 rounded-lg opacity-60 hover:opacity-100 transition cursor-pointer"
                aria-label="Tutup notifikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

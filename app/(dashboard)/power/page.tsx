"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { supabase } from "@/app/lib/db";
import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { time } from "console";

interface PowerChartPoint {
  time: string;
  active: number;
  apparent: number;
  reactive: number;
}

export default function PowerPage() {
  const [chartData, setChartData] = useState<PowerChartPoint[]>([]);
  const [realtimeMetric, setRealtimeMetric] = useState({
    power_factor: 0,
    current: 0,
  });

  const formatTime = (isoString: string) => {
    const date = new Date(isoString);
    return date
      .toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
      .replace(/\./g, ":");
  };

  useEffect(() => {
    // Ambil 20 data riwayat terakhir dari tabel power_logs untuk mengisi grafik
    const fetchInitialChart = async () => {
      const { data: logs } = await supabase
        .from("power_logs")
        .select("active_power, apparent_power, reactive_power, created_at")
        .order("created_at", { ascending: false })
        .limit(20);

      if (logs && logs.length > 0) {
        const formatted = logs.reverse().map((item) => ({
          time: formatTime(item.created_at),
          active: Number(item.active_power),
          apparent: Number(item.apparent_power),
          reactive: Number(item.reactive_power),
        }));
        setChartData(formatted);
      }

      // Ambil nilai aktual terbaru dari power_readings untuk 2 kartu dibawah
      const { data: currentReading } = await supabase
        .from("power_readings")
        .select(
          "power_factor, current, active_power, apparent_power, reactive_power, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (currentReading) {
        setRealtimeMetric({
          power_factor: Number(currentReading.power_factor),
          current: Number(currentReading.current),
        });

        if (!logs || logs.length === 0) {
          setChartData([
            {
              time: formatTime(currentReading.created_at),
              active: Number(currentReading.active_power),
              apparent: Number(currentReading.apparent_power),
              reactive: Number(currentReading.reactive_power),
            },
          ]);
        }
      }
    };

    fetchInitialChart();

    // Subscribe Real-time ke power_readings agar grafik & kartu bawah bergerak
    const powerChannel = supabase
      .channel("realtime-power-analysis")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "power_readings" },
        (payload) => {
          const row = payload.new as {
            power_factor?: number;
            current?: number;
            active_power?: number;
            apparent_power?: number;
            reactive_power?: number;
            created_at?: string;
          };

          if (row) {
            setRealtimeMetric({
              power_factor: Number(row.power_factor ?? 0),
              current: Number(row.current ?? 0),
            });

            // Tambahkan titik terbaru ke ujung kanan grafik
            const newPoint: PowerChartPoint = {
              time: formatTime(row.created_at || new Date().toISOString()),
              active: Number(row.active_power ?? 0),
              apparent: Number(row.apparent_power ?? 0),
              reactive: Number(row.reactive_power ?? 0),
            };

            setChartData((prev) => [...prev.slice(-19), newPoint]);
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(powerChannel);
    };
  }, []);

  const isPfGood = realtimeMetric.power_factor >= 0.8;
  const isCurrentSafe = realtimeMetric.current <= 15; //Sesuaikan batas MCCB Utama

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-gray-800 tracking-tight">
          Power Quality Analysis
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Analisis beban dan kualitas pemakaian gelombang daya
        </p>
      </div>

      {/* Line Chart Container */}
      <div className="bg-white p-4 sm:p-6 rounded-xl border border-gray-100 shadow-sm">
        {/* Header Card + Legenda Responsif (Aman di Layar HP) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center space-x-2">
            <Zap className="h-5 w-5 text-amber-500 shrink-0" />
            <h3 className="text-xs sm:text-sm font-bold text-gray-400 uppercase tracking-wide">
              Gelombang Tren Daya test (Realtime)
            </h3>
          </div>

          {/* Legenda Custom: Otomatis turun baris jika layar HP sempit */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-gray-700">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#3b82f6] shrink-0" />
              <span>Active (W)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ef4444] shrink-0" />
              <span>Apparent (VA)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#10b981] shrink-0" />
              <span>Reactive (VAR)</span>
            </div>
          </div>
        </div>

        {/* Kontainer Grafik Wajib Memiliki Tinggi Eksplisit (h-64 / sm:h-80) */}
        <div className="h-64 sm:h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{ top: 10, right: 12, left: -12, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#f0f0f0"
              />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10, fill: "#9ca3af" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "10px",
                  border: "none",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  fontSize: "12px",
                }}
              />
              <Line
                type="monotone"
                dataKey="active"
                name="Active (W)"
                stroke="#3b82f6"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="apparent"
                name="Apparent (VA)"
                stroke="#ef4444"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="reactive"
                name="Reactive (VAR)"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Grid Informasi Tambahan */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white p-5 rounded-xl border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              STATUS POWER FACTOR AKTUAL
            </p>
            <div className="flex items-baseline space-x-2 mt-2 sm:mt-3">
              <strong className="text-3xl font-black text-gray-900 tabular-nums">
                {realtimeMetric.power_factor.toFixed(2)}
              </strong>
              <span className="text-sm font-bold text-gray-500">Cos φ</span>
            </div>
          </div>

          <span
            className={`self-start sm:self-center px-3.5 py-1.5 rounded-lg text-xs font-bold ${
              isPfGood
                ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                : "bg-amber-50 text-amber-600 border border-amber-200"
            }`}
          >
            {isPfGood ? "Efisien / Normal" : "Power Factor Rendah"}
          </span>
        </div>

        <div className="bg-white rounded-xl p-5 sm:p-6 shadow-sm border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              TOTAL BEBAN TERHUBUNG
            </p>
            <div className="flex items-baseline space-x-2 mt-2 sm:mt-3">
              <strong className="text-3xl font-black text-gray-900 tabular-nums">
                {realtimeMetric.current.toFixed(2)}
              </strong>
              <span className="text-sm font-bold text-gray-500">Ampere</span>
            </div>
          </div>

          <span
            className={`self-start sm:self-center px-3.5 py-1.5 rounded-lg text-xs font-bold ${
              isCurrentSafe
                ? "bg-blue-50 text-blue-600 border border-blue-200"
                : "bg-red-50 text-red-600 border border-red-200"
            }`}
          >
            {isCurrentSafe ? "Kapasitas Aman" : "Beban Tinggi / Overcurrent"}
          </span>
        </div>
      </div>
    </div>
  );
}


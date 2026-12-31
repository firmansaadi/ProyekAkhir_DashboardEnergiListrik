"use client";

import { supabase } from "@/app/lib/db";
import { useEffect, useState } from "react";

interface PhaseDetail {
  label: string;
  value: number;
}

interface MetricCard {
  label: string;
  value: number;
  unit: string;
  phases?: PhaseDetail[];
}

export default function OverviewPage() {
  // 1. State untuk menampung data terbaru dari Supabase (termasuk detail 3 fasa)
  const [latest, setLatest] = useState({
    active_power: 0,
    reactive_power: 0,
    apparent_power: 0,
    active_energy: 0,
    voltage: 0,
    voltage_a: 0,
    voltage_b: 0,
    voltage_c: 0,
    voltage_ab: 0,
    voltage_bc: 0,
    voltage_ac: 0,
    current: 0,
    current_a: 0,
    current_b: 0,
    current_c: 0,
    reactive_energy: 0,
    power_factor: 0,
  });

  const [activeAlarm, setActiveAlarm] = useState<string | null>(null);

  useEffect(() => {
    // 2. Ambil 1 data terakhir saat halaman pertama kali dibuka
    const fetchInitialData = async () => {
      const { data } = await supabase
        .from("power_readings")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (data) {
        setLatest((prev) => ({ ...prev, ...data }));
      }

      const { data: alarmData } = await supabase
        .from("alarm_logs")
        .select("title, description")
        .eq("resolved", false)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      if (alarmData) {
        setActiveAlarm(`${alarmData.title}: ${alarmData.description}`);
      } else {
        setActiveAlarm(null);
      }
    };

    fetchInitialData();

    const uid = Date.now();

    // Dengarkan semua perubahan data (INSERT dari Node-RED & UPDATE manual)
    const powerChannel = supabase
      .channel(`realtime-overview-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "power_readings" },
        (payload) => {
          if (payload.new) {
            setLatest((prev) => ({
              ...prev,
              ...(payload.new as Partial<typeof latest>),
            }));
          }
        },
      )
      .subscribe((status) => {
        console.log("Status Realtime Power:", status);
      });

    const alarmChannel = supabase
      .channel(`realtime-banner-alarm-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "alarm_logs" },
        () => {
          fetchInitialData();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(powerChannel);
      supabase.removeChannel(alarmChannel);
    };
  }, []);

  // Hitung rata-rata tegangan Line-to-Line (380V)
  const avgLineVoltage =
    (Number(latest.voltage_ab || 0) +
      Number(latest.voltage_bc || 0) +
      Number(latest.voltage_ac || 0)) /
    3;

  // 4. Daftar card metrik: Baris pertama khusus parameter 3-fasa (Ampere, Volt L-N, Volt L-L)
  const metrics: MetricCard[] = [
    // --- BARIS 1 ---
    {
      label: "Ampere Meter",
      value: latest.current,
      unit: "Ampere",
      phases: [
        { label: "A", value: latest.current_a },
        { label: "B", value: latest.current_b },
        { label: "C", value: latest.current_c },
      ],
    },
    {
      label: "Volt Meter (L-N)",
      value: latest.voltage,
      unit: "Volt",
      phases: [
        { label: "A", value: latest.voltage_a },
        { label: "B", value: latest.voltage_b },
        { label: "C", value: latest.voltage_c },
      ],
    },
    {
      label: "Volt Meter (L-L)",
      value: avgLineVoltage,
      unit: "Volt",
      phases: [
        { label: "AB", value: latest.voltage_ab },
        { label: "BC", value: latest.voltage_bc },
        { label: "AC", value: latest.voltage_ac },
      ],
    },

    // --- BARIS 2 ---
    { label: "Active Power", value: latest.active_power, unit: "Watt" },
    { label: "Reactive Power", value: latest.reactive_power, unit: "VAR" },
    { label: "Apparent Power", value: latest.apparent_power, unit: "VA" },

    // --- BARIS 3 ---
    { label: "Active Energy", value: latest.active_energy, unit: "kWh" },
    { label: "Reactive Energy", value: latest.reactive_energy, unit: "kVARh" },
    { label: "Power Factor", value: latest.power_factor, unit: "Cos φ" },
  ];

  return (
    <div className="space-y-6 transition-all duration-300">
      {/* Page Title & Alarm Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full">
        <h2 className="text-xl font-bold text-gray-800 tracking-tight flex-shrink-2">
          Realtime
        </h2>

        {/* Warning/Alarm Banner */}
        <div
          className={`flex items-center space-x-2 text-white font-semibold text-sm px-4 py-2 rounded-lg shadow-sm flex-1 w-full min-w-0 transition-all duration-300 ${
            activeAlarm ? "bg-amber-500" : "bg-emerald-600"
          }`}
        >
          <span className="h-2 w-2 rounded-full bg-white animate-ping flex-shrink-2" />
          <span className="truncate block w-full">
            {activeAlarm || "System Normal - Tidak ada anomali daya aktif"}
          </span>
        </div>
      </div>

      {/* Grid Metrics System (9 Cards -> simetris 3x3 di layar besar) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 flex flex-col justify-between hover:shadow-md transition duration-200"
          >
            {/* Judul Metrik */}
            <p className="text-sm font-bold text-gray-600 tracking-wide uppercase">
              {metric.label}
            </p>

            {/* Angka Utama (Diperbesar menjadi text-4xl & lebih tegas) */}
            <div className="flex items-baseline space-x-2 mt-3">
              <strong className="font-digital text-6xl font-black text-gray-950 tracking-wider">
                {Number(metric.value || 0).toFixed(2)}
              </strong>
              <span className="text-base font-bold text-gray-600 uppercase">
                {metric.unit}
              </span>
            </div>

            {/* Rincian Per Fasa (A-B-C / AB-BC-AC) — Diperbesar & dipertebal */}
            {metric.phases && (
              <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-gray-200">
                {metric.phases.map((phase) => (
                  <div
                    key={phase.label}
                    className="bg-slate-100 border border-slate-200/80 rounded-lg px-2 py-2 text-center"
                  >
                    <span className="block text-xs font-extrabold text-slate-600 uppercase mb-0.5">
                      {phase.label}
                    </span>
                    <span className="font-digital block text-3xl font-black text-gray-950 tracking-wide">
                      {Number(phase.value || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

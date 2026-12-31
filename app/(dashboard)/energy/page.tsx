"use client";

import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Calendar, Download } from "lucide-react";
import { supabase } from "@/app/lib/db";
import ExcelJS from "exceljs";
import { getSessionAction } from "@/app/login/action";

interface PowerLogRow {
  id: number;
  device_id: string;
  active_energy: number;
  reactive_energy: number;
  created_at: string;
}

interface DailyBarData {
  dateLabel: string;
  kwh: number;
}

// Tarif Dasar listrik PLN per kWH
const TARIF_PER_KWH = 1444.7;

export default function EnergyPage() {
  const [logs, setLogs] = useState<PowerLogRow[]>([]);
  const [dailyChart, setDailyChart] = useState<DailyBarData[]>([]);
  const [filterDays, setFilterDays] = useState<number>(7);
  const [loading, setLoading] = useState<boolean>(true);
  const [userRole, setUserRole] = useState<string>("");

  // Format angka ke rupiah
  const formatRupiah = (kwh: number) => {
    const cost = Math.round(kwh * TARIF_PER_KWH);
    return `Rp ${cost.toLocaleString("id-ID")}`;
  };

  // Format waktu tabel (YYYY-MM-DD HH:mm:ss)
  const formatDateTime = (isoString: string) => {
    const d = new Date(isoString);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  useEffect(() => {
    getSessionAction().then((session) => setUserRole(session.role));

    const fetchEnergyLogs = async () => {
      setLoading(true);
      const startDate = new Date();

      if (filterDays === 1) {
        startDate.setHours(0, 0, 0, 0);
      } else {
        startDate.setDate(startDate.getDate() - filterDays);
        startDate.setHours(0, 0, 0, 0);
      }

      const { data, error } = await supabase
        .from("power_logs")
        .select("id, device_id, active_energy, reactive_energy, created_at")
        .gte("created_at", startDate.toISOString())
        .order("created_at", { ascending: false })
        .limit(200);

      if (!error && data) {
        const typedData = data as PowerLogRow[];
        setLogs(typedData);

        const chronological = [...typedData].reverse();

        if (filterDays === 1) {
          // KHUSUS HARI INI: Tampilkan per waktu pencatatan (HH:mm) atau dikelompokkan per jam (HH:00)
          const groupedByHour: Record<string, number> = {};

          chronological.forEach((row) => {
            const d = new Date(row.created_at);
            const pad = (n: number) => String(n).padStart(2, "0");
            // Gunakan format jam:menit (HH:mm) agar setiap log 5 menit terlihat trennya
            const timeLabel = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
            groupedByHour[timeLabel] = Number(row.active_energy || 0);
          });

          const chartFormatted: DailyBarData[] = Object.entries(
            groupedByHour,
          ).map(([dateLabel, val]) => ({
            dateLabel,
            kwh: Number(val.toFixed(3)),
          }));

          setDailyChart(chartFormatted);
        } else {
          // FILTER 7 HARI / 30 HARI: Kelompokkan per tanggal (dd MMM)
          const groupedByDate: Record<string, { min: number; max: number }> =
            {};

          chronological.forEach((row) => {
            const dateObj = new Date(row.created_at);
            const label = dateObj.toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
            });

            const val = Number(row.active_energy || 0);
            if (!groupedByDate[label]) {
              groupedByDate[label] = { min: val, max: val };
            } else {
              groupedByDate[label].max = Math.max(
                groupedByDate[label].max,
                val,
              );
            }
          });

          const chartFormatted: DailyBarData[] = Object.entries(
            groupedByDate,
          ).map(([dateLabel, range]) => {
            const diff = range.max - range.min;
            return {
              dateLabel,
              kwh: Number((diff > 0 ? diff : range.max).toFixed(3)),
            };
          });

          setDailyChart(chartFormatted);
        }
      }
      setLoading(false);
    };

    fetchEnergyLogs();

    // Subscribe Realtime jika ada record baru masuk dari Node-Red ke power_logs
    const energyChannel = supabase
      .channel("realtime-energy-logs")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "power_logs" },
        () => {
          fetchEnergyLogs();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(energyChannel);
    };
  }, [filterDays]);

  // Fungsi Export CSV
  const handleExportExcel = async () => {
    if (logs.length === 0) return;

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Laporan Energi");
    // const delimiter = ";";

    worksheet.columns = [
      { header: "ID", key: "id", width: 18 },
      { header: "Device ID", key: "device_id", width: 18 },
      { header: "Waktu Pencatatan", key: "waktu", width: 24 },
      { header: "Energi Aktif (kWh)", key: "active", width: 22 },
      { header: "Energi Reaktif (kVARh)", key: "reactive", width: 24 },
      { header: "Estimasi Biaya (Rp)", key: "biaya", width: 22 },
    ];

    logs.forEach((row) => {
      worksheet.addRow({
        id: row.id,
        device_id: row.device_id,
        waktu: formatDateTime(row.created_at),
        active: Number(Number(row.active_energy).toFixed(3)),
        reactive: Number(Number(row.reactive_energy).toFixed(3)),
        biaya: Math.round(Number(row.active_energy) * TARIF_PER_KWH),
      });
    });

    // 3. Styling Header (Tebal, Center Align, dan Warna Latar)
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4D72B0" },
    };
    headerRow.height = 24;

    // 4. Center Align seluruh sel & Auto-fit lebar kolom berdasarkan isi terpanjang
    worksheet.columns.forEach((column) => {
      let maxLength = column.header ? column.header.toString().length : 10;

      column.eachCell?.({ includeEmpty: true }, (cell, rowNumber) => {
        // Rata tengah vertikal dan horizontal untuk semua sel
        cell.alignment = { vertical: "middle", horizontal: "center" };

        // Format angka desimal dan ribuan pada baris data
        if (rowNumber > 1) {
          if (column.key === "active" || column.key === "reactive") {
            cell.numFmt = "0.000";
          } else if (column.key === "biaya") {
            cell.numFmt = "#,##0";
          }
        }

        // Hitung panjang karakter terpanjang di kolom ini
        const cellValue = cell.value ? cell.value.toString() : "";
        if (cellValue.length > maxLength) {
          maxLength = cellValue.length;
        }
      });

      // Set lebar kolom otomatis + margin 5 spasi
      column.width = maxLength + 5;
    });

    // 5. Unduh sebagai file .xlsx asli
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `energy_report_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-800 tracking-tight">
            Energy Consumption
          </h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Akumulasi penggunaan energi listrik berkala
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-3">
          <div className="relative flex items-center bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-xs">
            <Calendar className="h-4 w-4 text-gray-500 mr-2" />
            <select
              value={filterDays}
              onChange={(e) => setFilterDays(Number(e.target.value))}
              className="text-xs font-semibold text-gray-700 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value={1}> Hari Ini</option>
              <option value={7}> 7 Hari Terakhir</option>
              <option value={30}> 30 Hari Terakhir</option>
            </select>
          </div>

          {userRole !== "teknisi" && (
            <button
              onClick={handleExportExcel}
              disabled={logs.length === 0}
              className="flex items-center space-x-2 bg-sidebar-bg text-white px-3 py-2 rounded-lg text-sm font-medium hover:bg-opacity-90 shadow-sm transition"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Bar Chart Container */}
      <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wide mb-4">
          {filterDays === 1
            ? "Grafik Konsumsi Hari Ini (kWh)"
            : "Grafik Konsumsi Harian (kWh)"}
        </h3>

        <div className="h-70 w-full">
          {dailyChart.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-gray-400">
              Belum ada data record di tabel power_logs.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyChart}
                margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hf1f5f9"
                />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, "auto"]}
                />
                <Tooltip
                  cursor={{ fill: "#f8fafc" }}
                  formatter={(value) => [`${value ?? 0} kWh`, "Konsumsi"]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #e2e8f0",
                    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="kwh"
                  fill="#4d72b0"
                  radius={[6, 6, 0, 0]}
                  barSize={60}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Historical Data Table */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
            LOG RIWAYAT AKUMULASI
          </p>
          <span className="text-[11px] text-gray-400">
            Tarif acuan: Rp {TARIF_PER_KWH.toLocaleString("id-ID")} / kWh
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm text-gray-600">
            <thead className="bg-gray-50 text-gray-400 font-bold uppercase text-xs tracking-wider border-b border-gray-100">
              <tr>
                <th className="p-4">Waktu Pencatatan</th>
                <th className="p-4">Energi Aktif</th>
                <th className="p-4">Energi Reaktif</th>
                <th className="p-4">Estimasi Biaya</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {loading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-6 text-center text-gray-400 text-xs"
                  >
                    Memuat data riwayat energi...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="py-6 text-center text-gray-400 text-xs"
                  >
                    Belum ada catatan logger. Pastikan flow Node-RED ke tabel
                    power_logs aktif.
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row.id} className="hover:bg-gray-50/70 transition">
                    <td className="py-3.5 px-4 text-gray-600 font-medium tabular-nums">
                      {formatDateTime(row.created_at)}
                    </td>
                    <td className="py-3.5 px-4 font-bold text #4d72b0 tabular-nums">
                      {Number(row.active_energy).toFixed(3)} kWh
                    </td>
                    <td className="py-3.5 px-4 text-gray-500 font-medium tabular-nums">
                      {Number(row.reactive_energy).toFixed(3)} kVARh
                    </td>
                    <td className="py-3.5 px-4 font-bold text-emerald-600 tabular-nums">
                      {formatRupiah(Number(row.active_energy))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

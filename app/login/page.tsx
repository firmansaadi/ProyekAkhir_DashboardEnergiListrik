"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { loginAction } from "./action";
import { Lock, User, AlertCircle, Loader2, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [isEditable, setIsEditable] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const formData = new FormData();
    formData.append("username", username);
    formData.append("password", password);

    const result = await loginAction(formData);

    if (result?.error) {
      setErrorMsg(result.error);
      setLoading(false);
      return;
    }

    setUsername("");
    setPassword("");
    setLoading(false);

    router.replace("/overview");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-[#436ca9] via-[#36588c] to-[#233b61] text-gray-800 px-4 relative overflow-hidden">
      {/* Aksen cahaya lembut di latar belakang biru */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-[#1b2e4d]/50 rounded-full blur-3xl pointer-events-none" />

      {/* Kartu Login dengan aksen abu-abu lembut */}
      <div className="w-full max-w-md bg-gray-50/95 backdrop-blur-md border border-white/25 rounded-2xl p-8 shadow-2xl shadow-[#16253d]/50 relative z-10">
        {/* Header & Identitas Sistem */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-28 h-24 rounded-full bg-white border-2 border-[#436ca9]/20 flex items-center justify-center overflow-hidden mb-3 shadow-md">
            <Image
              src="/Logo_MiTS.png"
              alt="Logo PT. Mekatrika Integra Solusindo"
              width={92}
              height={92}
              className="object-contain scale-105 mix-blend-multiply"
              priority
            />
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[#436ca9] bg-[#436ca9]/10 border border-[#436ca9]/20 px-3 py-1 rounded-full mb-2">
            Energy Monitoring System
          </span>
          <h1 className="text-xl font-bold text-gray-900 tracking-tight">
            PT Mekatrika Integra Solusindo
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Masuk menggunakan akun operasional workshop
          </p>
        </div>

        {/* Notifikasi Error */}
        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2.5 text-xs text-red-700">
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Form Login */}
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                readOnly={!isEditable}
                onFocus={() => setIsEditable(true)}
                autoComplete="off"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                className="w-full pl-10 pr-4 py-2.5 bg-gray-200/70 border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-[#436ca9] focus:ring-2 focus:ring-[#436ca9]/25 transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                readOnly={!isEditable}
                onFocus={() => setIsEditable(true)}
                autoComplete="off"
                spellCheck={false}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                style={{ WebkitTextSecurity: "disc" } as React.CSSProperties}
                className="w-full pl-10 pr-4 py-2.5 bg-gray-200/70 border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:bg-white focus:outline-none focus:border-[#436ca9] focus:ring-2 focus:ring-[#436ca9]/25 transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 bg-[#436ca9] hover:bg-[#36588c] disabled:opacity-60 text-white font-semibold text-sm rounded-xl shadow-md shadow-[#436ca9]/35 transition flex items-center justify-center gap-2 mt-2 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              "Login"
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-6 pt-5 border-t border-gray-200 flex items-center justify-center gap-2 text-[11px] text-gray-500">
          <ShieldCheck className="w-3.5 h-3.5 text-[#436ca9]" />
          <span>Workshop Energy Information System</span>
        </div>
      </div>
    </div>
  );
}

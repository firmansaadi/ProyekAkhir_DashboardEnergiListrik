"use server";

import { supabase } from "../lib/db";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export async function loginAction(formData: FormData) {
  const username = (formData.get("username") as string)?.trim();
  const password = (formData.get("password") as string)?.trim();

  if (!username || !password) {
    return { error: "Username dan password wajib diisi!" };
  }

  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("id, username, password, role")
      .eq("username", username)
      .single();

    if (error || !user) {
      return { error: "Username tidak ditemukan!" };
    }

    if (user.password !== password) {
      return { error: "Password salah!" };
    }

    const cookieStore = await cookies();
    cookieStore.set("session_user", user.username, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 8, // Aktif 8 jam (1 shift kerja)
      path: "/",
    });

    cookieStore.set("user_role", user.role, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 8,
      path: "/",
    });

    return { success: true, role: user.role };
  } catch (err) {
    console.error("Database Error:", err);
    return { error: "Gagal terhubung ke database Supabase!" };
  }
}

export async function getSessionAction() {
  const cookieStore = await cookies();
  const username = cookieStore.get("session_user")?.value || "User";
  const role = cookieStore.get("user_role")?.value || "Operator";
  return { username, role };
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.delete("session_user");
  cookieStore.delete("user_role");
  redirect("/login");
}

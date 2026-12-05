
"use client";

import { useState, type FormEvent } from "react";

import { LanguageSwitcher } from "@/shared/i18n/presentation/language-switcher";
import { useI18n } from "@/shared/i18n/provider/locale-provider";

import { useAuth } from "./provider";

type Mode = "signIn" | "signUp" | "recover";

export function LoginScreen() {
    const { m } = useI18n();
    const { signIn, signUp, recover } = useAuth();
    const [mode, setMode] = useState<Mode>("signIn");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    const t = (key: string) =>
        (m.auth as unknown as Record<string, string>)[key] ?? m.auth.error;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setMessage(null);

        try {
            const result =
                mode === "signIn"
                    ? await signIn(email, password)
                    : mode === "signUp"
                      ? await signUp(email, password)
                      : await recover(email);

            if (result) setMessage(t(result));
            else if (mode === "recover") setMessage(t("recoverSent"));
        } finally {
            setBusy(false);
        }
    };

    const inputClass =
        "mt-1 w-full rounded-xl border border-[#b45309]/30 bg-[#fbf1df] px-3 py-2.5 text-sm text-[#2b1a10] outline-none placeholder:text-[#3b2a1c]/45 focus:ring-2 focus:ring-[#b45309]/50";

    return (
        <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f6e7cc] px-6 text-[#2b1a10]">
            <div className="w-full max-w-sm rounded-3xl border border-[#b45309]/25 bg-[#fbf1df]/95 p-6 shadow-xl">
                <div className="flex justify-end">
                    <LanguageSwitcher />
                </div>

                <h1 className="mt-2 text-2xl font-semibold">
                    {mode === "signUp"
                        ? m.auth.signUp
                        : mode === "recover"
                          ? m.auth.forgot
                          : m.auth.title}
                </h1>

                <p className="mt-1 text-xs text-[#3b2a1c]/70">
                    {m.auth.subtitle}
                </p>

                <form onSubmit={submit} className="mt-6 space-y-4">
                    <div>
                        <label htmlFor="auth-email" className="text-xs font-semibold">
                            {m.auth.email}
                        </label>
                        <input
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            className={inputClass}
                        />
                    </div>

                    {mode !== "recover" && (
                        <div>
                            <label htmlFor="auth-password" className="text-xs font-semibold">
                                {m.auth.password}
                            </label>
                            <input
                                id="auth-password"
                                type="password"
                                required
                                minLength={6}
                                autoComplete={
                                    mode === "signIn"
                                        ? "current-password"
                                        : "new-password"
                                }
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                className={inputClass}
                            />
                        </div>
                    )}

                    {message && (
                        <p
                            role="status"
                            className="rounded-xl bg-[#f2dfbe] px-3 py-2 text-xs"
                        >
                            {message}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-[#b45309] px-4 py-3 text-sm font-semibold text-[#fff7e8] disabled:opacity-60"
                    >
                        {busy
                            ? "…"
                            : mode === "signIn"
                              ? m.auth.signIn
                              : mode === "signUp"
                                ? m.auth.signUp
                                : m.auth.recover}
                    </button>
                </form>

                <div className="mt-5 space-y-2 text-center text-xs">
                    <button
                        type="button"
                        onClick={() => {
                            setMode(mode === "signIn" ? "signUp" : "signIn");
                            setMessage(null);
                        }}
                        className="block w-full font-medium text-[#b45309] underline"
                    >
                        {mode === "signIn" ? m.auth.toSignUp : m.auth.toSignIn}
                    </button>

                    {mode !== "recover" && (
                        <button
                            type="button"
                            onClick={() => {
                                setMode("recover");
                                setMessage(null);
                            }}
                            className="block w-full text-[#3b2a1c]/70 underline"
                        >
                            {m.auth.forgot}
                        </button>
                    )}
                </div>
            </div>
        </main>
    );
}

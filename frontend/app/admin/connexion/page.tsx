'use client';

import { adminDestination } from '@/lib/admin-destination';
import { adminFetch } from '@/lib/admin-api';
import YemmaLogo from '@/components/YemmaLogo';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react';
import Link from 'next/link';

export default function AdminLoginPage() {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [showForgotNote, setShowForgotNote] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submitting = useRef(false);
  const [sessionMessage, setSessionMessage] = useState('');
  useEffect(() => {
    const reason = new URLSearchParams(window.location.search).get('reason');
    if (reason === 'expired') setSessionMessage('Votre session a expiré. Reconnectez-vous.');
    if (reason === 'required') setSessionMessage('Connectez-vous pour accéder à cette page.');
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await adminFetch(`/api/v1/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        try {
          localStorage.removeItem('yemma_admin_token');
        } catch {
          /* Legacy token cleanup is best effort. */
        }
        window.location.replace(adminDestination(new URLSearchParams(window.location.search).get('next')));
      } else if (res.status === 401) {
        setErrorMsg('Identifiants administrateur incorrects.');
      } else if (res.status === 429) {
        const seconds = Number(res.headers.get('Retry-After'));
        setErrorMsg(
          seconds > 0
            ? `Trop de tentatives. Réessayez dans ${Math.ceil(seconds / 60)} min.`
            : 'Trop de tentatives. Réessayez dans quelques instants.',
        );
      } else if (res.status === 403) {
        setErrorMsg('La vérification de sécurité de la connexion a échoué.');
      } else if (res.status === 422) {
        setErrorMsg('Vérifiez les champs de connexion.');
      } else {
        setErrorMsg('Le service de connexion est temporairement indisponible.');
      }
    } catch {
      setErrorMsg('Impossible de joindre le service de connexion. Réessayez.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-[44fr_56fr] bg-[#FAF7F2]">
      {/* Panneau gauche — Identité Maison Yemma */}
      <section
        aria-label="Présentation Maison Yemma"
        className="relative hidden lg:flex flex-col items-center justify-between overflow-hidden bg-[#123328] px-10 py-10 text-white"
      >
        {/* Motif géométrique discret */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="yemma-stars" width="72" height="72" patternUnits="userSpaceOnUse">
              <path
                d="M36 10 L42 26 L58 20 L48 34 L62 44 L44 46 L46 62 L36 50 L26 62 L28 46 L10 44 L24 34 L14 20 L30 26 Z"
                fill="none"
                stroke="#C2934B"
                strokeWidth="1"
              />
              <rect
                x="33"
                y="65"
                width="6"
                height="6"
                transform="rotate(45 36 68)"
                fill="none"
                stroke="#C2934B"
                strokeWidth="0.9"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#yemma-stars)" />
        </svg>

        {/* En-tête localisation */}
        <div className="relative z-10 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.28em] text-[#C2934B]/85">
          <span aria-hidden="true" className="h-px w-8 bg-[#C2934B]/50" />
          <span>Tunis · Tunisie</span>
          <span aria-hidden="true" className="h-px w-8 bg-[#C2934B]/50" />
        </div>

        {/* Arche ivoire centrale avec logo officiel */}
        <div className="relative z-10 my-auto w-full max-w-[330px] py-6">
          <div className="relative overflow-hidden rounded-t-[165px] rounded-b-2xl border-2 border-[#C2934B]/80 bg-[#FAF7F2] px-7 pb-10 pt-14 shadow-2xl">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1.5 rounded-t-[158px] rounded-b-xl border border-[#C2934B]/30"
            />
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-2.5 w-2.5 rotate-45 bg-[#C2934B]"
            />
            <YemmaLogo variant="original" className="relative z-10 mx-auto h-auto w-full max-w-[235px]" />
          </div>
        </div>

        {/* Slogan bas */}
        <div className="relative z-10 max-w-sm space-y-2.5 pb-2 text-center">
          <h2 className="font-serif text-[2rem] font-medium leading-[1.15] tracking-tight text-white">
            Le goût du Maroc,
            <span className="block">à Tunis.</span>
          </h2>
          <p className="text-sm font-light text-white/75">
            Une cuisine marocaine authentique, à partager.
          </p>
        </div>
      </section>

      {/* Panneau droit — Formulaire de connexion */}
      <section className="flex min-h-screen flex-col justify-between bg-[#FAF7F2] px-6 py-8 sm:px-12 lg:px-16">
        {/* En-tête mobile */}
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/" className="lg:hidden" aria-label="YEMMA — Accueil">
            <YemmaLogo variant="original" className="h-12 w-auto" />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#5A635C] transition hover:text-[#123328] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Retour au site</span>
          </Link>
        </div>

        {/* Formulaire centré */}
        <div className="mx-auto my-auto w-full max-w-[390px] py-10">
          <div className="mb-8">
            <h1 className="font-serif text-4xl font-medium tracking-tight text-[#123328] sm:text-[42px]">
              Connexion
            </h1>
            <p className="mt-2 text-sm text-[#667068]">
              Connectez-vous à votre compte Yemma.
            </p>
          </div>

          <div
            role="status"
            className={
              sessionMessage
                ? 'mb-5 rounded-xl border border-[#C2934B]/40 bg-white px-4 py-3 text-xs font-medium text-[#123328]'
                : 'sr-only'
            }
          >
            {sessionMessage}
          </div>

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-xs font-semibold text-[#1F2421]">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C948E]"
                />
                <input
                  id="admin-email"
                  name="username"
                  autoComplete="username"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[#E2DCD0] bg-white pl-10 pr-4 text-sm text-[#1F2421] placeholder:text-[#9CA39E] focus:border-[#123328] focus:outline-none focus:ring-2 focus:ring-[#123328]/15"
                  placeholder="nom@exemple.fr"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-[#1F2421]">
                  Mot de passe
                </label>
                <button
                  type="button"
                  onClick={() => setShowForgotNote((prev) => !prev)}
                  className="text-xs font-medium text-[#123328] underline underline-offset-4 hover:text-[#B84A27] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <div className="relative">
                <Lock
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C948E]"
                />
                <input
                  id="admin-password"
                  name="password"
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-xl border border-[#E2DCD0] bg-white pl-10 pr-12 text-sm text-[#1F2421] placeholder:text-[#9CA39E] focus:border-[#123328] focus:outline-none focus:ring-2 focus:ring-[#123328]/15"
                  placeholder="Saisissez votre mot de passe"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-[#667068] hover:text-[#123328] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B]"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {showForgotNote && (
                <p className="rounded-lg border border-[#E2DCD0] bg-white px-3 py-2 text-xs text-[#5A635C]">
                  Pour réinitialiser votre accès administrateur, contactez la direction ou
                  l’administrateur système.
                </p>
              )}
            </div>

            <div
              role="alert"
              className={
                errorMsg
                  ? 'break-words rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700'
                  : 'sr-only'
              }
            >
              {errorMsg}
            </div>

            <button
              type="submit"
              disabled={loading}
              aria-busy={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#123328] px-6 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#194435] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C2934B] focus-visible:ring-offset-2"
            >
              <span>{loading ? 'Connexion en cours…' : 'Se connecter'}</span>
              {loading ? (
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <ArrowRight aria-hidden="true" className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>

        {/* Pied de page */}
        <footer className="text-center text-xs text-[#7B837C]">
          © 2026 Yemma
        </footer>
      </section>
    </main>
  );
}

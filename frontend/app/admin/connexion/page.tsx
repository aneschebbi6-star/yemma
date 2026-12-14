'use client';

import { adminDestination } from '@/lib/admin-destination';
import { adminFetch } from '@/lib/admin-api';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, ArrowRight, ArrowLeft, LoaderCircle, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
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
        try { localStorage.removeItem('yemma_admin_token'); } catch { /* Legacy token cleanup is best effort. */ }
        router.replace(adminDestination(new URLSearchParams(window.location.search).get('next')));
      } else if (res.status === 401) {
        setErrorMsg('Identifiants administrateur incorrects.');
      } else if (res.status === 429) {
        const seconds = Number(res.headers.get('Retry-After'));
        setErrorMsg(seconds > 0
          ? `Trop de tentatives. Réessayez dans ${Math.ceil(seconds / 60)} min.`
          : 'Trop de tentatives. Réessayez dans quelques instants.');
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
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-b from-yemma-green-dark via-yemma-green to-yemma-green-dark px-4 py-6 relative">
      {/* Moroccan subtle pattern */}
      <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />

      <div className="relative max-w-md w-full bg-white rounded-3xl shadow-luxury-hover p-5 sm:p-10 border border-yemma-gold/40 space-y-6">
        {/* Official Logo Header */}
        <div className="text-center space-y-2">
          <div className="bg-[#FAF7EF] p-4 rounded-2xl border border-yemma-gold/30 shadow-sm inline-block">
            <img
              src="/images/logo/logo-main.png"
              alt="YEMMA Logo"
              className="h-20 w-auto object-contain mx-auto"
            />
          </div>
          <h1 className="text-2xl font-bold text-yemma-green pt-2">
            Console d’Administration
          </h1>
          <p className="text-xs text-yemma-dark/60 font-light">
            Gestion sécurisée du menu, des commandes et des demandes de devis.
          </p>
        </div>

        <div role="status" className={sessionMessage ? 'rounded-xl bg-[#FAF7EF] p-3 text-sm text-yemma-dark' : 'sr-only'}>
          {sessionMessage}
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="admin-email" className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              Identifiant (E-mail)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-yemma-dark/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-email"
                name="username"
                autoComplete="username"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-base sm:text-sm"
                placeholder="vous@exemple.tn"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="admin-password" className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              Mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-yemma-dark/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-password"
                name="password"
                autoComplete="current-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-14 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-base sm:text-sm"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-yemma-dark/70 hover:text-yemma-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-yemma-green"
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div role="alert" className={errorMsg ? 'break-words rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700' : 'sr-only'}>
          {errorMsg}
        </div>

          <button
            type="submit"
            disabled={loading}
            aria-busy={loading}
            className="w-full py-3.5 px-6 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-yemma-green"
          >
            <span>{loading ? 'Connexion en cours…' : 'Se connecter'}</span>
            {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" /> : <ArrowRight aria-hidden="true" className="size-4" />}
          </button>
        </form>

        <div className="pt-2 text-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm text-yemma-dark/75 hover:text-yemma-green focus-visible:outline focus-visible:outline-2 focus-visible:outline-yemma-green"
          >
            <ArrowLeft aria-hidden="true" className="size-4" /> Retourner au site public
          </Link>
        </div>
      </div>
    </main>
  );
}

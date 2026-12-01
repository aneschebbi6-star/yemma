'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string>('admin@yemma.tn');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch(`${apiUrl}/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('yemma_admin_token', data.access_token);
        router.push('/admin/dashboard');
      } else {
        const err = await res.json();
        setErrorMsg(err.detail || 'Identifiants administrateur incorrects.');
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur. Vérifiez que l’API est démarrée.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-yemma-green-dark via-yemma-green to-yemma-green-dark px-4 relative overflow-hidden">
      {/* Moroccan subtle pattern */}
      <div className="absolute inset-0 bg-moroccan-pattern-dark opacity-15 pointer-events-none" />

      <div className="relative max-w-md w-full bg-white rounded-3xl shadow-luxury-hover p-8 sm:p-10 border border-yemma-gold/40 space-y-6">
        {/* Official Logo Header */}
        <div className="text-center space-y-2">
          <div className="bg-[#FAF7EF] p-4 rounded-2xl border border-yemma-gold/30 shadow-sm inline-block">
            <img
              src="/images/logo/logo-main.png"
              alt="YEMMA Logo"
              className="h-20 w-auto object-contain mx-auto"
            />
          </div>
          <h1 className="text-lg font-bold text-yemma-green pt-2">
            Console d’Administration
          </h1>
          <p className="text-xs text-yemma-dark/60 font-light">
            Gestion sécurisée du menu, des commandes et des demandes de devis.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              Identifiant (E-mail)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-yemma-dark/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                placeholder="admin@yemma.tn"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold uppercase tracking-wider text-yemma-dark">
              Mot de passe
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-yemma-dark/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-3 rounded-xl border border-yemma-ivory-dark focus:border-yemma-gold focus:ring-2 focus:ring-yemma-gold/20 focus:outline-none text-xs sm:text-sm"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-yemma-dark/40 hover:text-yemma-dark p-1"
                aria-label="Afficher le mot de passe"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="text-xs text-red-700 bg-red-50 p-3 rounded-xl border border-red-200">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-6 rounded-full bg-gradient-to-r from-yemma-gold-light via-yemma-gold to-yemma-gold-dark text-yemma-dark font-bold text-xs uppercase tracking-widest shadow-luxury-gold hover:scale-102 active:scale-98 transition-all flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            <span>{loading ? 'Authentification...' : 'Accéder au Dashboard'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-2 text-center">
          <Link
            href="/"
            className="text-xs text-yemma-dark/60 hover:text-yemma-gold transition-colors font-light"
          >
            ← Retourner au site public
          </Link>
        </div>
      </div>
    </div>
  );
}

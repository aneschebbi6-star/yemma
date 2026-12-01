'use client';

import React from 'react';
import { MessageCircle } from 'lucide-react';

export default function WhatsAppButton() {
  const phoneNumber = '21693080722';
  const message = encodeURIComponent(
    'Bonjour YEMMA, je souhaite avoir des informations sur votre carte et vos formules traiteur.'
  );

  return (
    <aside aria-label="Assistance WhatsApp">
      <a
        href={`https://wa.me/${phoneNumber}?text=${message}`}
        target="_blank"
        rel="noopener noreferrer"
        className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 bg-[#25D366] hover:bg-[#1EBE5D] text-white px-4 py-3 rounded-full shadow-luxury-hover hover:scale-105 active:scale-95 transition-all duration-300 group border-2 border-white/30"
        aria-label="Contacter le traiteur sur WhatsApp"
      >
        <span className="relative flex h-3 w-3">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
          <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
        </span>
        <MessageCircle className="w-5 h-5 fill-current" />
        <span className="text-xs font-semibold tracking-wide hidden sm:inline-block pr-1">
          WhatsApp Direct
        </span>
      </a>
    </aside>
  );
}

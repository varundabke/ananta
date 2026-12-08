"use client";

import React from "react";

export function AnantaLogo({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Ananta infinity-wave logo"
    >
      <defs>
        <linearGradient
          id="ananta-wave-grad"
          x1="4"
          y1="20"
          x2="36"
          y2="20"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10"
        fill="#1E293B"
        stroke="url(#ananta-wave-grad)"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      {/* Infinity wave primary stroke */}
      <path
        d="M11.5 20C11.5 16.4 14.3 14 17.1 14C20.4 14 21.6 26 24.9 26C27.7 26 30.5 23.6 30.5 20C30.5 16.4 27.7 14 24.9 14C21.6 14 20.4 26 17.1 26C14.3 26 11.5 23.6 11.5 20Z"
        stroke="url(#ananta-wave-grad)"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle AI signal pulse node */}
      <circle cx="30.5" cy="20" r="2.2" fill="#06B6D4" />
    </svg>
  );
}

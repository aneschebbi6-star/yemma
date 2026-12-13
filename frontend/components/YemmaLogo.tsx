import React from 'react';

interface YemmaLogoProps extends React.SVGProps<SVGSVGElement> {
  className?: string;
  variant?: 'light' | 'original' | 'gold';
}

/**
 * Official YEMMA Vector Logo
 * Rendered from pristine SVG with authentic Moroccan arch, terracotta rosace,
 * and high-contrast typography calibrated for both dark and light surfaces.
 */
export default function YemmaLogo({
  className = 'h-12 w-auto',
  variant = 'light',
  ...props
}: YemmaLogoProps) {
  // Use the site's primary colors on both dark and light surfaces.
  const isLight = variant === 'light';
  const isGold = variant === 'gold';

  const textColor = isLight
    ? '#FAF7F2'
    : isGold
    ? '#C2934B'
    : '#123328';

  const sloganColor = isLight
    ? '#E8C88A'
    : isGold
    ? '#C2934B'
    : '#123328';

  const centerDiamondColor = isLight
    ? '#123328'
    : isGold
    ? '#C2934B'
    : '#123328';

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="255 118 670 560"
      width="670"
      height="560"
      className={className}
      fill="none"
      role="img"
      aria-label="YEMMA — Cuisine Marocaine Authentique"
      {...props}
    >
      {/* Arche marocaine dorée */}
      <g stroke="#C2934B" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M326 356 H412 V319
          C412 278 441 252 484 248
          C480 214 510 196 543 176
          Q578 155 590 132
          Q602 155 637 176
          C670 196 700 214 696 248
          C739 252 768 278 768 319
          V356 H854" />
      </g>

      {/* Rosace terracotta */}
      <g transform="translate(590 278)" fill="#B84A27">
        <path d="M0-68 L22-34 0-7 -22-34Z" />
        <path d="M0 68 L22 34 0 7 -22 34Z" />
        <path d="M-68 0 L-34-22 -7 0 -34 22Z" />
        <path d="M68 0 L34-22 7 0 34 22Z" />
        <path d="M-47-47 L-14-39 -18-12 -44-18Z" />
        <path d="M47-47 L14-39 18-12 44-18Z" />
        <path d="M-47 47 L-14 39 -18 12 -44 18Z" />
        <path d="M47 47 L14 39 18 12 44 18Z" />
      </g>

      {/* Détails dorés et centre */}
      <path d="M590 173 L605 188 590 203 575 188Z" fill="#C2934B" />
      <path d="M590 254 L614 278 590 302 566 278Z" fill={centerDiamondColor} />

      {/* Nom YEMMA */}
      <text
        x="590"
        y="548"
        textAnchor="middle"
        fontFamily="Didot, 'Times New Roman', Georgia, serif"
        fontSize="190"
        fontWeight="bold"
        textLength="610"
        lengthAdjust="spacingAndGlyphs"
        fill={textColor}
      >
        YEMMA
      </text>

      {/* Lignes dorées */}
      <g stroke="#C2934B" strokeWidth="4" fill="none">
        <path d="M270 601 H553 M627 601 H910" />
      </g>

      {/* Losange doré central sur ligne */}
      <path d="M590 582 L609 601 590 620 571 601Z" fill="#C2934B" />

      {/* Slogan */}
      <text
        x="590"
        y="658"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize="32"
        letterSpacing="3"
        textLength="615"
        lengthAdjust="spacingAndGlyphs"
        fill={sloganColor}
      >
        CUISINE MAROCAINE AUTHENTIQUE
      </text>
    </svg>
  );
}

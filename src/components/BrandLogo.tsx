interface BrandLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ variant = 'dark', size = 'md' }: BrandLogoProps) {
  const dims = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';
  const wordmarkColor = variant === 'light' ? 'text-white' : 'text-[#0B1F3A]';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${dims} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill="#0B1F3A" />
        <path
          d="M11.5 28L17.2 12H20.3L26 28H22.8L21.5 24H16L14.7 28H11.5ZM16.8 21.3H20.7L18.75 15.2L16.8 21.3Z"
          fill="#FFFFFF"
        />
        <path
          d="M25.5 12H32.5V14.8H28.4V18.5H31.8V21.2H28.4V25.2H32.7V28H25.5V12Z"
          fill="#22C55E"
        />
      </svg>
      <span className={`font-display font-bold tracking-tight ${textSize} ${wordmarkColor}`}>
        ALI EARNS
      </span>
    </span>
  );
}

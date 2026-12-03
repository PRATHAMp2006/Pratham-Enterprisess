export default function AnimatedLogo() {
  return (
    <div className="relative flex flex-col items-center justify-center select-none animate-in fade-in duration-700">
      {/* Main Lotus Emblem - Completely seamless with background, no circular disc or container */}
      <div className="relative animate-float-slow">
        <div className="flex items-center justify-center">
          <img
            src="/lotus-transparent.png"
            alt="Pratham Enterprises Lotus Emblem"
            className="h-14 sm:h-16 w-auto object-contain filter drop-shadow-[0_0_12px_rgba(6,182,212,0.65)] brightness-105 animate-pulse-glow"
          />
        </div>
      </div>

      {/* Brand Title: PRATHAM ENTERPRISES */}
      <h1 className="mt-2 text-base sm:text-lg font-medium tracking-[0.34em] text-cyan-50 drop-shadow-[0_0_10px_rgba(6,182,212,0.5)] uppercase text-center">
        Pratham Enterprises
      </h1>

      {/* Tagline: HAVE FAITH IN US */}
      <p className="mt-0.5 text-[9px] sm:text-[10px] font-light tracking-[0.42em] text-cyan-200/80 uppercase text-center">
        Have Faith in Us
      </p>
    </div>
  );
}

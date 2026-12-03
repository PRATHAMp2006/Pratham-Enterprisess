import { useEffect, useRef } from 'react';

export default function AnimatedBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    // Subtle, slow-moving floating micro-particles
    interface Particle {
      x: number;
      y: number;
      radius: number;
      speedY: number;
      speedX: number;
      alpha: number;
      alphaSpeed: number;
    }

    const particleCount = Math.min(26, Math.floor(width / 48));
    const particles: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 1.6 + 0.5,
        speedY: -(Math.random() * 0.28 + 0.1),
        speedX: (Math.random() - 0.5) * 0.18,
        alpha: Math.random() * 0.45 + 0.18,
        alphaSpeed: (Math.random() - 0.5) * 0.005,
      });
    }

    let t = 0;

    const render = () => {
      t += 0.008;
      ctx.clearRect(0, 0, width, height);

      // 1. Ambient lighting behind login card (centered radial cyan bloom)
      const centerX = width / 2;
      const centerY = height * 0.48;
      const cardGlow = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 320);
      cardGlow.addColorStop(0, 'rgba(6, 182, 212, 0.07)');
      cardGlow.addColorStop(0.5, 'rgba(14, 116, 144, 0.035)');
      cardGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cardGlow;
      ctx.fillRect(centerX - 350, centerY - 350, 700, 700);

      // 2. Continuous Organic Wave Ribbons (Flowing curves from left to right)
      const ribbons = [
        {
          baseYRatio: 0.74,
          thickness: 75,
          amplitude1: 42,
          amplitude2: 24,
          freq1: 0.0018,
          freq2: 0.0035,
          speed: 1.1,
          phase: 0,
          colorStops: ['rgba(6, 182, 212, 0.02)', 'rgba(6, 182, 212, 0.13)', 'rgba(20, 184, 166, 0.02)'],
          crestColor: 'rgba(103, 232, 249, 0.32)',
        },
        {
          baseYRatio: 0.81,
          thickness: 90,
          amplitude1: 52,
          amplitude2: 28,
          freq1: 0.0014,
          freq2: 0.0028,
          speed: 1.4,
          phase: 2.1,
          colorStops: ['rgba(20, 184, 166, 0.02)', 'rgba(20, 184, 166, 0.12)', 'rgba(6, 182, 212, 0.02)'],
          crestColor: 'rgba(94, 234, 212, 0.28)',
        },
        {
          baseYRatio: 0.87,
          thickness: 105,
          amplitude1: 38,
          amplitude2: 20,
          freq1: 0.0021,
          freq2: 0.0042,
          speed: 0.9,
          phase: 4.2,
          colorStops: ['rgba(14, 116, 144, 0.03)', 'rgba(56, 189, 248, 0.11)', 'rgba(6, 182, 212, 0.02)'],
          crestColor: 'rgba(125, 211, 252, 0.24)',
        },
        {
          baseYRatio: 0.93,
          thickness: 110,
          amplitude1: 30,
          amplitude2: 18,
          freq1: 0.0025,
          freq2: 0.005,
          speed: 1.6,
          phase: 1.2,
          colorStops: ['rgba(8, 145, 178, 0.02)', 'rgba(14, 116, 144, 0.14)', 'rgba(2, 44, 34, 0.02)'],
          crestColor: 'rgba(45, 212, 191, 0.22)',
        },
      ];

      ribbons.forEach((r, idx) => {
        const baseY = height * r.baseYRatio;
        const waveProgress = t * r.speed;

        // Draw curved flowing ribbon body
        ctx.beginPath();
        // Top edge
        for (let x = 0; x <= width; x += 10) {
          const y =
            baseY +
            Math.sin(x * r.freq1 - waveProgress + r.phase) * r.amplitude1 +
            Math.cos(x * r.freq2 - waveProgress * 0.7 + r.phase) * r.amplitude2;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        // Bottom edge backwards
        for (let x = width; x >= 0; x -= 10) {
          const y =
            baseY +
            r.thickness +
            Math.sin(x * r.freq1 - waveProgress + r.phase + 0.3) * (r.amplitude1 * 0.9) +
            Math.cos(x * r.freq2 - waveProgress * 0.7 + r.phase) * (r.amplitude2 * 0.85);
          ctx.lineTo(x, y);
        }
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, baseY - r.amplitude1, width, baseY + r.thickness);
        grad.addColorStop(0, r.colorStops[0]);
        grad.addColorStop(0.5, r.colorStops[1]);
        grad.addColorStop(1, r.colorStops[2]);
        ctx.fillStyle = grad;
        ctx.fill();

        // Glowing soft crest line along top curve
        ctx.beginPath();
        for (let x = 0; x <= width; x += 10) {
          const y =
            baseY +
            Math.sin(x * r.freq1 - waveProgress + r.phase) * r.amplitude1 +
            Math.cos(x * r.freq2 - waveProgress * 0.7 + r.phase) * r.amplitude2;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = r.crestColor;
        ctx.lineWidth = 1.3;
        ctx.shadowBlur = 9;
        ctx.shadowColor = '#06b6d4';
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Occasional soft light sweep moving along wave
        const sweepX = ((t * 85 * (idx + 1)) % (width + 400)) - 200;
        if (sweepX >= -60 && sweepX <= width + 60) {
          const sweepY =
            baseY +
            Math.sin(sweepX * r.freq1 - waveProgress + r.phase) * r.amplitude1 +
            Math.cos(sweepX * r.freq2 - waveProgress * 0.7 + r.phase) * r.amplitude2;

          const sweepPulse = ctx.createRadialGradient(sweepX, sweepY, 0, sweepX, sweepY, 80);
          sweepPulse.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
          sweepPulse.addColorStop(0.25, 'rgba(103, 232, 249, 0.3)');
          sweepPulse.addColorStop(1, 'rgba(6, 182, 212, 0)');
          ctx.fillStyle = sweepPulse;
          ctx.beginPath();
          ctx.arc(sweepX, sweepY, 80, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // 3. Subtle floating particles
      particles.forEach((p) => {
        p.y += p.speedY;
        p.x += p.speedX;
        p.alpha += p.alphaSpeed;

        if (p.alpha <= 0.12 || p.alpha >= 0.65) {
          p.alphaSpeed = -p.alphaSpeed;
        }

        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(103, 232, 249, ${p.alpha})`;
        ctx.shadowBlur = 5;
        ctx.shadowColor = '#22d3ee';
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
      {/* Deep Navy/Teal Luxury Gradient Base */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#020b14] via-[#041525] to-[#010912]" />

      {/* Atmospheric Ambient Radial Glows */}
      <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[650px] h-[650px] bg-cyan-500/[0.08] rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-100px] -left-32 w-[550px] h-[550px] bg-teal-500/[0.07] rounded-full blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-80px] -right-32 w-[550px] h-[550px] bg-cyan-600/[0.06] rounded-full blur-[130px] pointer-events-none" />

      {/* Dynamic Animated Canvas Waves and Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}

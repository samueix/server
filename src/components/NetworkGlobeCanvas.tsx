import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  glowPhase: number;
  baseGlow: number;
}

export const NetworkGlobeCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const pointer = {
      x: width * 0.55,
      y: height * 0.45,
      active: false,
      lastMoveAt: 0,
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const isCompact = width < 640;
    const particleCount = isCompact ? 48 : width < 1024 ? 75 : 105;

    const particles: Particle[] = Array.from({ length: particleCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.38,
      vy: (Math.random() - 0.5) * 0.38,
      r: 1.2 + Math.random() * 1.5,
      glowPhase: Math.random() * Math.PI * 2,
      baseGlow: Math.random() < 0.2 ? 0.3 + Math.random() * 0.45 : 0,
    }));

    const drawNode = (
      x: number,
      y: number,
      radius: number,
      highlight: number
    ) => {
      if (highlight > 0.08) {
        const haloR = radius * (3.2 + highlight * 3.8);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, haloR);
        grad.addColorStop(0, `rgba(243, 244, 246, ${0.55 * highlight})`);
        grad.addColorStop(0.45, `rgba(156, 163, 175, ${0.22 * highlight})`);
        grad.addColorStop(1, 'rgba(156, 163, 175, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(x, y, radius + highlight * 0.8, 0, Math.PI * 2);
      const mix = Math.min(1, highlight);
      // Cool silver-gray (#9CA3AF -> #F3F4F6) for crisp contrast against #0B0C0E
      const r = Math.round(156 * (1 - mix) + 243 * mix);
      const g = Math.round(163 * (1 - mix) + 244 * mix);
      const b = Math.round(175 * (1 - mix) + 246 * mix);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.42 + mix * 0.53})`;
      ctx.fill();
    };

    let frameId = 0;
    let time = 0;

    const renderFrame = () => {
      time += 0.016;
      ctx.clearRect(0, 0, width, height);

      // Subtle monochrome ambient illumination matching Dark Glassmorphism
      const ambGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      ambGrad.addColorStop(0, 'rgba(209, 213, 219, 0.04)');
      ambGrad.addColorStop(0.5, 'rgba(156, 163, 175, 0.02)');
      ambGrad.addColorStop(1, 'rgba(11, 12, 14, 0)');
      ctx.fillStyle = ambGrad;
      ctx.fillRect(0, 0, width, height);

      const now = performance.now();
      const pointerRecentlyActive = pointer.active && now - pointer.lastMoveAt < 8000;
      const focusX = pointerRecentlyActive
        ? pointer.x
        : width * (0.5 + Math.cos(time * 0.35) * 0.22);
      const focusY = pointerRecentlyActive
        ? pointer.y
        : height * (0.5 + Math.sin(time * 0.27) * 0.18);
      const focusRadius = width < 640 ? 150 : 210;
      const focusStrength = pointerRecentlyActive ? 1 : 0.45;

      // Update particle positions
      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;

          if (p.x < -24) p.x = width + 24;
          if (p.x > width + 24) p.x = -24;
          if (p.y < -24) p.y = height + 24;
          if (p.y > height + 24) p.y = -24;

          if (pointerRecentlyActive) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const d = Math.hypot(dx, dy);
            if (d > 1 && d < focusRadius * 0.85) {
              const force = (1 - d / (focusRadius * 0.85)) * 0.12;
              p.x += (dx / d) * force;
              p.y += (dy / d) * force;
            }
          }
        }
      }

      const highlightValues = particles.map((p) => {
        const pulse =
          p.baseGlow > 0
            ? p.baseGlow * (0.55 + 0.45 * Math.sin(time * 2 + p.glowPhase))
            : 0;
        const d = Math.hypot(p.x - focusX, p.y - focusY);
        const prox = d < focusRadius ? Math.pow(1 - d / focusRadius, 1.25) * focusStrength : 0;
        return Math.min(1, Math.max(pulse, prox));
      });

      // Draw gray/silver constellation links between nearby particles
      const maxLinkDist = width < 640 ? 115 : 150;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > maxLinkDist) continue;

          const distFactor = 1 - dist / maxLinkDist;
          const pairGlow = Math.max(highlightValues[i], highlightValues[j]);

          if (pairGlow > 0.18) {
            ctx.strokeStyle = `rgba(229, 231, 235, ${distFactor * (0.14 + pairGlow * 0.34)})`;
            ctx.lineWidth = 0.75 + pairGlow * 0.55;
          } else {
            ctx.strokeStyle = `rgba(156, 163, 175, ${distFactor * 0.2})`;
            ctx.lineWidth = 0.65;
          }

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Draw silver web lines from active cursor to nearby particles
      if (pointerRecentlyActive) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y);
          if (dist < focusRadius) {
            const k = Math.pow(1 - dist / focusRadius, 1.15);
            ctx.beginPath();
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(p.x, p.y);
            ctx.strokeStyle = `rgba(229, 231, 235, ${k * 0.45})`;
            ctx.lineWidth = 0.75 + k * 0.6;
            ctx.stroke();
          }
        }
      }

      // Draw particles on top
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        drawNode(p.x, p.y, p.r, highlightValues[i]);
      }

      if (!prefersReducedMotion) {
        frameId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      pointer.lastMoveAt = performance.now();
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);

    renderFrame();

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
};

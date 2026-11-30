// Omlijnd H-motief uit de Hoevenaars-styleguide ("afgesneden door canvas", verloop Arctic → Supernova).
// Puur decoratief; staat achter de inhoud en is voor schermlezers verborgen.
export function BrandOutline({ className }: { className?: string }) {
  return (
    <svg viewBox="620 440 190 170" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="brand-outline" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#3db8fc" />
          <stop offset="0.6" stopColor="#5914eb" />
          <stop offset="1" stopColor="#b538f2" />
        </linearGradient>
      </defs>
      <path d="M 647.5 579.2 L 628.5 603.4 L 680.7 603.4 L 699.4 532.9 L 706.2 532.9 L 712.9 507.1 L 706.7 507.1 L 718.3 465.1 L 690.6 465.1 L 659.5 579.2 Z M 647.5 579.2" stroke="url(#brand-outline)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <path d="M 721.1 506.9 L 713.8 532.7 L 722.4 532.8 L 709.0 580.1 L 737.0 580.1 L 768.4 468.4 L 782.5 468.4 L 801.4 444.4 L 747.4 444.4 L 729.7 506.9 Z M 721.1 506.9" stroke="url(#brand-outline)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

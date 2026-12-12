import { useState } from 'react';
import { Music, Theater, Mic2, Trophy } from 'lucide-react';

const IMAGE_PATHS: Record<string, string> = {
  hero: '/src/assets/images/hero_midnight_stage_1797055980984.jpg',
  theatre: '/src/assets/images/event_theatre_stage_1797055981180.jpg',
  concert: '/src/assets/images/event_symphony_concert_1797055981946.jpg',
  conference: '/src/assets/images/event_keynote_conference_1797055982730.jpg',
  sports: '/src/assets/images/event_arena_sports_1797055981215.jpg',
};

interface EventMediaProps {
  imageKey: string;
  alt: string;
  className?: string;
}

export function EventMedia({ imageKey, alt, className = '' }: EventMediaProps) {
  const [failed, setFailed] = useState(false);
  const src = IMAGE_PATHS[imageKey] ?? IMAGE_PATHS.theatre;

  const renderFallbackIcon = () => {
    switch (imageKey) {
      case 'concert':
        return <Music className="w-8 h-8 text-[#D4A853]/70" strokeWidth={1.5} />;
      case 'conference':
        return <Mic2 className="w-8 h-8 text-[#D4A853]/70" strokeWidth={1.5} />;
      case 'sports':
        return <Trophy className="w-8 h-8 text-[#D4A853]/70" strokeWidth={1.5} />;
      default:
        return <Theater className="w-8 h-8 text-[#D4A853]/70" strokeWidth={1.5} />;
    }
  };

  if (failed) {
    return (
      <div
        className={`relative flex items-center justify-center bg-gradient-to-br from-[#20202A] via-[#17171E] to-[#0E0E12] ${className}`}
        aria-label={alt}
      >
        <div className="flex flex-col items-center gap-2 text-center px-4">
          {renderFallbackIcon()}
          <span className="text-xs text-[#9CA3AF] max-w-[200px] truncate">{alt}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#17171E] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out"
      />
    </div>
  );
}

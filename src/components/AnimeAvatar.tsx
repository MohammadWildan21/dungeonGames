import { useState } from 'react';

const AVATAR_IMAGE_SRC = '/src/assets/images/anime_adventurer_avatar_1797478407371.jpg';

interface AnimeAvatarProps {
  size?: 'xs' | 'sm' | 'md' | 'xl';
  name?: string;
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'xl', string> = {
  xs: 'w-6 h-6 border',
  sm: 'w-8 h-8 border',
  md: 'w-12 h-12 border-2',
  xl: 'w-24 h-24 border-2',
};

export function AnimeAvatar({
  size = 'sm',
  name = 'Pengembara',
  className = '',
}: AnimeAvatarProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full overflow-hidden bg-slate-900 border-amber-400/80 shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      {imgError ? (
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full text-amber-300"
          aria-label={`Avatar anime ${name}`}
        >
          <rect width="64" height="64" fill="#0f172a" />
          <path
            d="M32 10 C20 10 14 20 14 34 L18 54 H46 L50 34 C50 20 44 10 32 10 Z"
            fill="#1e293b"
            stroke="#f59e0b"
            strokeWidth="2"
          />
          <circle cx="32" cy="30" r="10" fill="#fed7aa" />
          <circle cx="28" cy="29" r="1.8" fill="#1e293b" />
          <circle cx="36" cy="29" r="1.8" fill="#1e293b" />
        </svg>
      ) : (
        <img
          src={AVATAR_IMAGE_SRC}
          alt={`Avatar kepala anime ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-top"
        />
      )}
    </span>
  );
}

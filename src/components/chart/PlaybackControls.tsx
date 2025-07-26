// src/components/chart/PlaybackControls.tsx
import React from 'react';

interface PlaybackControlsProps {
  isPlaying: boolean;
  speed: number;
  onTogglePlayback: () => void;
  onChangeSpeed: (speed: number) => void;
}

const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  isPlaying,
  speed,
  onTogglePlayback,
  onChangeSpeed,
}) => {
  return (
    <div className="flex items-center gap-4 text-white">
      <button
        onClick={onTogglePlayback}
        className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-700 hover:bg-gray-600 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500"
      >
        {isPlaying ? (
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6" />
          </svg>
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
          </svg>
        )}
      </button>
      <div className="flex items-center space-x-2">
        <label htmlFor="speed-slider" className="text-sm font-medium">Velocidad</label>
        <input
          type="range"
          id="speed-slider"
          min="1"
          max="500"
          value={speed}
          onChange={(e) => onChangeSpeed(parseInt(e.target.value, 10))}
          className="w-32 h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer"
          style={{ direction: 'rtl' }}
        />
        <span className="text-sm w-14 text-center">{speed} ms</span>
      </div>
    </div>
  );
};

export default PlaybackControls;

// src/components/chart/PlaybackControls.tsx
import React from 'react';

interface PlaybackControlsProps {
  speed: number;
  onChangeSpeed: (speed: number) => void;
}

const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  speed,
  onChangeSpeed,
}) => {
  return (
    <div className="flex items-center gap-4 text-white">
      <div className="flex items-center space-x-2">
        <label htmlFor="speed-slider" className="text-sm font-medium">
          Velocidad
        </label>
        <input
          type="range"
          id="speed-slider"
          min="10"
          max="1000"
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
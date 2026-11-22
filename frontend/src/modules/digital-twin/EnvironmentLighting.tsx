import React from 'react';
import { Sky } from '@react-three/drei';

interface EnvironmentLightingProps {
  timeOfDay?: 'morning' | 'noon' | 'goldenHour';
  weatherCondition?: string;
  precipitationMm?: number;
}

export const EnvironmentLighting: React.FC<EnvironmentLightingProps> = ({
  timeOfDay = 'goldenHour',
  weatherCondition = 'Clear Sky',
  precipitationMm = 0,
}) => {
  const isRain =
    precipitationMm > 0.1 ||
    /rain|drizzle|shower|thunderstorm/i.test(weatherCondition);
  const isOvercast = /overcast|fog|cloud/i.test(weatherCondition);

  // Dynamic atmospheric lighting derived from actual weather API
  const sunConfig = React.useMemo(() => {
    if (isRain) {
      // Overcast rainy atmosphere: cool slate daylight with misty rain fog
      return {
        position: [20, 30, 15] as [number, number, number],
        sunLightColor: '#94a3b8',
        ambientColor: '#cbd5e1',
        skyGround: '#334155',
        sunIntensity: 0.8,
        ambientIntensity: 0.65,
        turbidity: 16,
        rayleigh: 0.4,
        fogColor: '#94a3b8',
        fogNear: 25,
        fogFar: 85,
      };
    }

    if (isOvercast) {
      // Diffuse cloudy day
      return {
        position: [15, 38, 10] as [number, number, number],
        sunLightColor: '#e2e8f0',
        ambientColor: '#f1f5f9',
        skyGround: '#475569',
        sunIntensity: 1.25,
        ambientIntensity: 0.7,
        turbidity: 10,
        rayleigh: 1.0,
        fogColor: '#cbd5e1',
        fogNear: 35,
        fogFar: 95,
      };
    }

    // Sunny agricultural conditions
    switch (timeOfDay) {
      case 'morning':
        return {
          position: [35, 25, -20] as [number, number, number],
          sunLightColor: '#ffedd5',
          ambientColor: '#e0f2fe',
          skyGround: '#60422c',
          sunIntensity: 1.6,
          ambientIntensity: 0.6,
          turbidity: 6,
          rayleigh: 2,
          fogColor: '#dbeafe',
          fogNear: 40,
          fogFar: 105,
        };
      case 'noon':
        return {
          position: [5, 45, 5] as [number, number, number],
          sunLightColor: '#ffffff',
          ambientColor: '#f8fafc',
          skyGround: '#523a28',
          sunIntensity: 2.0,
          ambientIntensity: 0.7,
          turbidity: 4,
          rayleigh: 1.5,
          fogColor: '#e0f2fe',
          fogNear: 45,
          fogFar: 110,
        };
      case 'goldenHour':
      default:
        return {
          position: [40, 28, 25] as [number, number, number],
          sunLightColor: '#fef3c7',
          ambientColor: '#dbeafe',
          skyGround: '#6b472e',
          sunIntensity: 1.75,
          ambientIntensity: 0.65,
          turbidity: 8,
          rayleigh: 3,
          fogColor: '#dbeafe',
          fogNear: 40,
          fogFar: 105,
        };
    }
  }, [timeOfDay, isRain, isOvercast]);

  return (
    <>
      {/* Physical Atmospheric Sky */}
      <Sky
        distance={450000}
        sunPosition={sunConfig.position}
        turbidity={sunConfig.turbidity}
        rayleigh={sunConfig.rayleigh}
        mieCoefficient={0.005}
        mieDirectionalG={0.8}
      />

      {/* Atmospheric Haze / Rain Fog */}
      <fog attach="fog" args={[sunConfig.fogColor, sunConfig.fogNear, sunConfig.fogFar]} />

      {/* Primary Directional Sunlight */}
      <directionalLight
        position={sunConfig.position}
        intensity={sunConfig.sunIntensity}
        color={sunConfig.sunLightColor}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={120}
        shadow-camera-left={-35}
        shadow-camera-right={35}
        shadow-camera-top={35}
        shadow-camera-bottom={-35}
        shadow-bias={-0.00015}
      />

      {/* Diffuse Environmental Ambient Light */}
      <ambientLight color={sunConfig.ambientColor} intensity={sunConfig.ambientIntensity} />

      {/* Earth Bounce Light (Sky Blue downwards, Warm Soil upwards) */}
      <hemisphereLight
        color="#e0f2fe"
        groundColor={sunConfig.skyGround}
        intensity={0.45}
      />
    </>
  );
};

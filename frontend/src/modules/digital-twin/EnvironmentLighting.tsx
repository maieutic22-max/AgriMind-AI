/**
 * AgriMind AI — Solar Position & Atmospheric Lighting Engine
 * Directly ported and enhanced from twin/AgriMind_Digital_Twin_V3.html
 * Computes astronomical solar elevation & azimuth based on actual farm GPS coordinates,
 * date, and local time. Renders 1400m atmospheric gradient sky dome, Spencer solar formulas,
 * visible sun and moon spheres, 900 star points, 30 drifting radial cloud sprites,
 * and multi-tier lighting (Live, Daylight Inspect, Enhanced Night, Custom Sim).
 */

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FarmWeatherResponse } from '../../types';
import { GlobalTextures } from './shaders/ProceduralTextures';

interface EnvironmentLightingProps {
  hour?: number; // 0 to 24 (local time in farm timezone)
  date?: string; // YYYY-MM-DD
  latitude?: number; // decimal degrees (e.g. 15.46 for Dharwad, Karnataka)
  longitude?: number;
  weather?: FarmWeatherResponse | null;
  graphicsQuality?: number; // 0=Low, 1=Medium, 2=High
  isEnhancedNight?: boolean;
  brightnessMultiplier?: number;
}

function smoothstep(min: number, max: number, value: number): number {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Atmospheric Sky Dome, Visible Celestial Bodies, Star Field, and Drifting Clouds
 */
const AtmosphericSky: React.FC<{
  solarDir: THREE.Vector3;
  sinElevation: number;
  cloudCover: number;
  windSpeed: number;
  isNight: boolean;
}> = ({ solarDir, sinElevation, cloudCover, windSpeed, isNight: _isNight }) => {
  const skyMeshRef = useRef<THREE.Mesh>(null);
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const moonMeshRef = useRef<THREE.Mesh>(null);
  const starsRef = useRef<THREE.Points>(null);
  const cloudsGroupRef = useRef<THREE.Group>(null);

  // 1400m Atmospheric Gradient Sky Shader
  const skyMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x021020) },
        bot: { value: new THREE.Color(0x051a30) },
        sd: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: `
        varying vec3 v;
        void main() {
          v = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 v;
        uniform vec3 top;
        uniform vec3 bot;
        uniform vec3 sd;
        void main() {
          float h = max(v.y, 0.0);
          vec3 c = mix(bot, top, pow(h, 0.5));
          float g = pow(max(dot(v, normalize(sd)), 0.0), 24.0);
          c += g * bot * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });
  }, []);

  // 900 Spherical Star Points
  const starGeometry = useMemo(() => {
    const coords: number[] = [];
    const count = 900;
    let seed = 1337;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const e = Math.acos(rng());
      const r = 1300;
      coords.push(r * Math.sin(e) * Math.cos(a), r * Math.cos(e), r * Math.sin(e) * Math.sin(a));
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    return geom;
  }, []);

  const starMaterial = useMemo(() => {
    return new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2,
      sizeAttenuation: false,
      transparent: true,
      fog: false,
      depthWrite: false,
      opacity: 0,
    });
  }, []);

  // 30 Drifting Radial Cloud Sprites
  const cloudData = useMemo(() => {
    const clouds: { x: number; y: number; z: number; sx: number; sy: number }[] = [];
    let seed = 404;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 30; i++) {
      clouds.push({
        x: lerp(-700, 700, rng()),
        y: lerp(130, 200, rng()),
        z: lerp(-700, 700, rng()),
        sx: lerp(180, 380, rng()),
        sy: lerp(60, 110, rng()),
      });
    }
    return clouds;
  }, []);

  const cloudMaterial = useMemo(() => {
    return new THREE.SpriteMaterial({
      map: GlobalTextures.cloud,
      transparent: true,
      fog: false,
      depthWrite: false,
      opacity: 0.5,
    });
  }, []);

  // Frame update: update sky dome position, celestial bodies, cloud drift, star visibility
  useFrame((state, delta) => {
    const camPos = state.camera.position;

    // Follow camera so horizon never moves
    if (skyMeshRef.current) {
      skyMeshRef.current.position.copy(camPos);
    }

    const se = sinElevation;
    const day = smoothstep(-0.12, 0.25, se);
    const night = 1.0 - day;
    const warm = Math.max(0, 1.0 - Math.abs(se - 0.05) / 0.3) * (1.0 - cloudCover * 0.5);

    // Dynamic horizon and zenith colors
    const top = new THREE.Color().setRGB(
      lerp(0.01, 0.22, day),
      lerp(0.015, 0.45, day),
      lerp(0.05, 0.85, day)
    );
    const hor = new THREE.Color().setRGB(
      lerp(0.02, 0.72, day),
      lerp(0.03, 0.83, day),
      lerp(0.07, 0.93, day)
    ).lerp(new THREE.Color(0xff8a40), warm * 0.75);

    const overcastGray = new THREE.Color().setRGB(0.62, 0.65, 0.68).multiplyScalar(lerp(0.04, 1.0, day));
    top.lerp(overcastGray, cloudCover * 0.7);
    hor.lerp(overcastGray, cloudCover * 0.55);

    skyMaterial.uniforms.top.value.copy(top);
    skyMaterial.uniforms.bot.value.copy(hor);
    skyMaterial.uniforms.sd.value.copy(solarDir);

    // Visible Sun Sphere
    if (sunMeshRef.current) {
      sunMeshRef.current.position.set(
        camPos.x + solarDir.x * 1250,
        camPos.y + solarDir.y * 1250,
        camPos.z + solarDir.z * 1250
      );
      sunMeshRef.current.visible = se > -0.06 && cloudCover < 0.9;
      const sunMat = sunMeshRef.current.material as THREE.MeshBasicMaterial;
      sunMat.color.set(0xff9a50).lerp(new THREE.Color(0xfff2cc), smoothstep(0, 0.3, se));
    }

    // Visible Moon Sphere
    if (moonMeshRef.current) {
      moonMeshRef.current.position.set(
        camPos.x - solarDir.x * 1250,
        camPos.y - solarDir.y * 1250,
        camPos.z - solarDir.z * 1250
      );
      moonMeshRef.current.visible = se < 0.08;
    }

    // Stars opacity
    starMaterial.opacity = night * (1.0 - cloudCover);

    // Drift clouds
    if (cloudsGroupRef.current) {
      const dt = Math.min(0.05, delta);
      cloudsGroupRef.current.children.forEach((child) => {
        child.position.x += dt * (2.0 + windSpeed * 6.0);
        if (child.position.x > 750) child.position.x = -750;
      });
      cloudMaterial.opacity = 0.35 + 0.5 * cloudCover;
      cloudMaterial.color
        .copy(overcastGray)
        .lerp(new THREE.Color(0xffffff), 1.0 - cloudCover * 0.7)
        .multiplyScalar(lerp(0.12, 1.0, day));
    }
  });

  return (
    <group>
      {/* 1400m Sky Dome */}
      <mesh ref={skyMeshRef} material={skyMaterial}>
        <sphereGeometry args={[1400, 24, 16]} />
      </mesh>

      {/* Visible Golden Sun Sphere */}
      <mesh ref={sunMeshRef}>
        <sphereGeometry args={[28, 16, 12]} />
        <meshBasicMaterial color={0xfff2cc} fog={false} />
      </mesh>

      {/* Visible Silver-Blue Moon Sphere */}
      <mesh ref={moonMeshRef}>
        <sphereGeometry args={[18, 16, 12]} />
        <meshBasicMaterial color={0xdde4ff} fog={false} />
      </mesh>

      {/* 900 Stars Field */}
      <points ref={starsRef} geometry={starGeometry} material={starMaterial} />

      {/* 30 Drifting Radial Cloud Sprites */}
      <group ref={cloudsGroupRef}>
        {cloudData.map((c, i) => (
          <sprite
            key={`cloud-${i}`}
            position={[c.x, c.y, c.z]}
            scale={[c.sx, c.sy, 1]}
            material={cloudMaterial}
            visible={i / 30 < cloudCover * 1.05}
          />
        ))}
      </group>
    </group>
  );
};

export const EnvironmentLighting: React.FC<EnvironmentLightingProps> = ({
  hour = 12,
  date,
  latitude = 15.46, // Default Dharwad / Maharashtra agricultural belt
  weather = null,
  graphicsQuality = 1,
  isEnhancedNight = false,
  brightnessMultiplier = 1.0,
}) => {
  // Astronomical Solar Position Engine (Spencer / NOAA Formulas)
  const solarState = useMemo(() => {
    const curDate = date ? new Date(date) : new Date();
    const dayOfYear = Math.floor(
      (curDate.getTime() - new Date(curDate.getFullYear(), 0, 0).getTime()) / (1000 * 3600 * 24)
    );

    // Solar declination in radians
    const declination =
      23.44 * Math.sin(((2 * Math.PI) * (284 + dayOfYear)) / 365) * (Math.PI / 180);

    // Latitude in radians
    const latRad = latitude * (Math.PI / 180);

    // Solar hour angle (-PI at 6 AM solar time, 0 at solar noon, PI at 6 PM)
    const hourAngle = (hour - 12.0) * (Math.PI / 12);

    // Sine of solar elevation
    const sinElevation =
      Math.sin(latRad) * Math.sin(declination) +
      Math.cos(latRad) * Math.cos(declination) * Math.cos(hourAngle);

    const cosElevation = Math.sqrt(Math.max(0, 1 - sinElevation * sinElevation));

    // Solar azimuth angle
    let azimuth = Math.acos(
      Math.min(
        1,
        Math.max(
          -1,
          (Math.sin(declination) - sinElevation * Math.sin(latRad)) /
            (cosElevation * Math.cos(latRad) + 1e-6)
        )
      )
    );
    if (hourAngle > 0) azimuth = 2 * Math.PI - azimuth;

    // Solar Direction Vector
    const sunDir = new THREE.Vector3(
      cosElevation * Math.sin(azimuth),
      sinElevation,
      -cosElevation * Math.cos(azimuth)
    );

    const isNight = sinElevation < -0.05;
    const isTwilight = sinElevation >= -0.05 && sinElevation < 0.15;
    const isGoldenHour = sinElevation >= 0.05 && sinElevation < 0.25;

    return {
      sinElevation,
      cosElevation,
      azimuth,
      sunDir,
      isNight,
      isTwilight,
      isGoldenHour,
    };
  }, [hour, date, latitude]);

  // Derive atmospheric conditions from weather
  const atmosphericState = useMemo(() => {
    let cloudCover = 0.1;
    let fogDensity = 0.0016;
    let windSpeed = 0.3;

    if (weather) {
      const cond = (weather.current.condition || '').toLowerCase();
      const rainMm = weather.current.precipitation_mm || 0;
      windSpeed = Math.min(2.0, (weather.current.wind_speed_kmh || 10) / 25);

      if (rainMm > 5.0 || cond.includes('thunderstorm') || cond.includes('heavy rain')) {
        cloudCover = 1.0;
        fogDensity = 0.006;
      } else if (rainMm > 0.1 || cond.includes('rain') || cond.includes('drizzle')) {
        cloudCover = 0.85;
        fogDensity = 0.0035;
      } else if (cond.includes('overcast') || cond.includes('cloud')) {
        cloudCover = 0.7;
        fogDensity = 0.0025;
      } else if (cond.includes('fog') || cond.includes('mist')) {
        cloudCover = 0.5;
        fogDensity = 0.012;
      }
    }

    const se = solarState.sinElevation;
    const dayFactor = Math.min(1, Math.max(0, (se + 0.05) / 0.3));

    // Sun Intensity
    const sunIntensity =
      Math.max(0, 3.2 * dayFactor * (1.0 - cloudCover * 0.75)) * brightnessMultiplier;

    // Sun Color Grading
    let sunColor = '#fff2dc';
    if (solarState.isGoldenHour || solarState.isTwilight) {
      sunColor = '#f97316';
    } else if (se < 0.45) {
      sunColor = '#fed7aa';
    }

    // Sky Color
    const skyColor = new THREE.Color(
      0.02 + 0.25 * dayFactor,
      0.03 + 0.45 * dayFactor,
      0.08 + 0.75 * dayFactor
    );
    if (cloudCover > 0.5) {
      skyColor.lerp(new THREE.Color('#64748b'), cloudCover * 0.6);
    }

    let finalFogColor = `#${skyColor.clone().multiplyScalar(0.9).getHexString()}`;
    let finalFogDensity = fogDensity;

    if (solarState.isNight) {
      finalFogColor = isEnhancedNight ? '#1e293b' : '#0f172a';
      finalFogDensity = isEnhancedNight ? 0.0006 : 0.0010;
    }

    // Moonlight
    let moonIntensity = 0;
    if (solarState.isNight) {
      const baseMoon = isEnhancedNight ? 1.75 : 0.95;
      moonIntensity = baseMoon * (1.0 - cloudCover * 0.45) * brightnessMultiplier;
    }

    // Ambient Fill Light
    let ambientIntensity = 0.18 * brightnessMultiplier;
    let ambientColor = '#ffffff';

    if (solarState.isNight) {
      ambientIntensity = (isEnhancedNight ? 0.75 : 0.42) * brightnessMultiplier;
      ambientColor = isEnhancedNight ? '#60a5fa' : '#38bdf8';
    }

    // Hemisphere Light
    const hemiSkyColor = solarState.isNight
      ? isEnhancedNight
        ? '#475569'
        : '#334155'
      : `#${skyColor.getHexString()}`;
    const hemiGroundColor = solarState.isNight
      ? isEnhancedNight
        ? '#382f2d'
        : '#262220'
      : '#4a3a22';
    const hemiIntensity = solarState.isNight
      ? (isEnhancedNight ? 0.70 : 0.45) * brightnessMultiplier
      : 0.75 * brightnessMultiplier;

    return {
      sunIntensity,
      sunColor,
      skyColor: skyColor.getHexString(),
      fogColor: finalFogColor,
      fogDensity: finalFogDensity,
      moonIntensity,
      ambientIntensity,
      ambientColor,
      hemiSkyColor,
      hemiGroundColor,
      hemiIntensity,
      cloudCover,
      windSpeed,
      sunPos: [
        solarState.sunDir.x * 120,
        Math.max(1, solarState.sunDir.y * 120),
        solarState.sunDir.z * 120,
      ] as [number, number, number],
      moonPos: [
        -solarState.sunDir.x * 120,
        Math.max(25, -solarState.sunDir.y * 120),
        -solarState.sunDir.z * 120,
      ] as [number, number, number],
    };
  }, [solarState, weather, isEnhancedNight, brightnessMultiplier]);

  const shadowMapSize = graphicsQuality === 2 ? 2048 : graphicsQuality === 1 ? 1024 : 512;

  return (
    <group>
      {/* 1. Atmospheric Fog */}
      <fogExp2 attach="fog" args={[atmosphericState.fogColor, atmosphericState.fogDensity]} />

      {/* 2. Soft Ambient Fill Light */}
      <ambientLight
        color={atmosphericState.ambientColor}
        intensity={atmosphericState.ambientIntensity}
      />

      {/* 3. Hemisphere Light */}
      <hemisphereLight
        args={[
          atmosphericState.hemiSkyColor,
          atmosphericState.hemiGroundColor,
          atmosphericState.hemiIntensity,
        ]}
      />

      {/* 4. Primary Directional Sunlight with Soft PCF Shadows */}
      {!solarState.isNight && (
        <directionalLight
          position={atmosphericState.sunPos}
          intensity={atmosphericState.sunIntensity}
          color={atmosphericState.sunColor}
          castShadow={graphicsQuality > 0}
          shadow-bias={-0.0005}
          shadow-normalBias={0.04}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-left={-85}
          shadow-camera-right={85}
          shadow-camera-top={85}
          shadow-camera-bottom={-85}
          shadow-camera-near={1}
          shadow-camera-far={320}
        />
      )}

      {/* 5. Directional Moonlight at Night with Soft Cast Shadows */}
      {solarState.isNight && (
        <directionalLight
          position={atmosphericState.moonPos}
          intensity={atmosphericState.moonIntensity}
          color="#b0d0ff"
          castShadow={graphicsQuality >= 1}
          shadow-bias={-0.0008}
          shadow-normalBias={0.05}
          shadow-mapSize-width={shadowMapSize}
          shadow-mapSize-height={shadowMapSize}
          shadow-camera-left={-85}
          shadow-camera-right={85}
          shadow-camera-top={85}
          shadow-camera-bottom={-85}
          shadow-camera-near={1}
          shadow-camera-far={320}
        />
      )}

      {/* 6. Atmospheric Sky Dome with Visible Sun, Moon, Stars & Drifting Clouds */}
      <AtmosphericSky
        solarDir={solarState.sunDir}
        sinElevation={solarState.sinElevation}
        cloudCover={atmosphericState.cloudCover}
        windSpeed={atmosphericState.windSpeed}
        isNight={solarState.isNight}
      />
    </group>
  );
};

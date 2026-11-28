/**
 * Location Detection and Administrative State Mapping Service
 * Module: Crop Yield Prediction (Member 2)
 * 
 * Provides:
 * 1. Browser Geolocation API integration with permission handling.
 * 2. Reverse geocoding (Nominatim API with robust fallback to backend weather service).
 * 3. Canonical Indian State normalization matching the 30 states supported by the XGBoost yield model.
 * 4. Explicit detection of unsupported territories or states with actionable user messages.
 */

import { cropApi } from './cropApi';

export interface LocationDetectionResult {
  success: boolean;
  latitude?: number;
  longitude?: number;
  rawState?: string;
  canonicalState?: string;
  district?: string;
  city?: string;
  isSupported: boolean;
  source: 'gps_nominatim' | 'gps_backend_fallback' | 'manual';
  message: string;
}

// 30 Indian states and union territories in the trained yield dataset
export const CANONICAL_YIELD_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
  "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
  "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Sikkim",
  "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

// Mapping for common synonyms, regional variations, or abbreviations
const STATE_SYNONYMS: Record<string, string> = {
  "orissa": "Odisha",
  "pondicherry": "Puducherry",
  "jammu & kashmir": "Jammu and Kashmir",
  "j&k": "Jammu and Kashmir",
  "up": "Uttar Pradesh",
  "mp": "Madhya Pradesh",
  "ap": "Andhra Pradesh",
  "wb": "West Bengal",
  "uk": "Uttarakhand",
  "uttaranchal": "Uttarakhand",
  "nct of delhi": "Delhi",
  "national capital territory of delhi": "Delhi",
  "delhi ncr": "Delhi",
  "telengana": "Telangana"
};

/**
 * Normalizes an administrative state name to one of the 30 canonical yield model states.
 * Returns null if the state is outside the supported training distribution.
 */
export function normalizeToCanonicalState(stateInput: string): string | null {
  if (!stateInput) return null;

  // Clean strings like "State of Karnataka", "Union Territory of Puducherry"
  let clean = stateInput
    .replace(/^State of\s+/i, '')
    .replace(/^Union Territory of\s+/i, '')
    .replace(/\s+State$/i, '')
    .trim();

  const lower = clean.toLowerCase();

  // 1. Direct canonical lookup
  const directMatch = CANONICAL_YIELD_STATES.find(s => s.toLowerCase() === lower);
  if (directMatch) return directMatch;

  // 2. Synonym lookup
  if (STATE_SYNONYMS[lower]) {
    return STATE_SYNONYMS[lower];
  }

  // 3. Substring match
  for (const [syn, canon] of Object.entries(STATE_SYNONYMS)) {
    if (lower.includes(syn) || syn.includes(lower)) {
      return canon;
    }
  }

  for (const canon of CANONICAL_YIELD_STATES) {
    if (lower.includes(canon.toLowerCase()) || canon.toLowerCase().includes(lower)) {
      return canon;
    }
  }

  return null;
}

/**
 * Detects device location via Geolocation API, reverse-geocodes to administrative state/district,
 * and maps to the yield model's canonical state space.
 */
export async function detectCurrentLocation(): Promise<LocationDetectionResult> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return {
      success: false,
      isSupported: false,
      source: 'manual',
      message: 'Geolocation is not supported by your browser. Please select your state manually.'
    };
  }

  return new Promise<LocationDetectionResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;

        try {
          // Attempt 1: OpenStreetMap Nominatim reverse geocoding with 4-second timeout
          let detectedState: string | null = null;
          let detectedDistrict: string | null = null;
          let detectedCity: string | null = null;
          let source: 'gps_nominatim' | 'gps_backend_fallback' = 'gps_nominatim';

          try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 3500);

            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&addressdetails=1`,
              {
                signal: controller.signal,
                headers: {
                  'Accept-Language': 'en',
                  'User-Agent': 'AgriMind-AI-Yield-Detection/1.0'
                }
              }
            );
            clearTimeout(timeoutId);

            if (res.ok) {
              const data = await res.json();
              if (data && data.address) {
                detectedState = data.address.state || data.address.province || data.address.region || null;
                detectedDistrict = data.address.state_district || data.address.county || data.address.district || null;
                detectedCity = data.address.city || data.address.town || data.address.village || null;
              }
            }
          } catch (e) {
            console.warn('Nominatim reverse geocode failed or timed out, falling back to backend resolver:', e);
          }

          // Attempt 2: Fallback to existing backend weather/location resolver (Euclidean distance to Indian profiles)
          if (!detectedState) {
            source = 'gps_backend_fallback';
            try {
              const weather = await cropApi.getWeatherPreview({ latitude: lat, longitude: lon });
              if (weather && weather.state) {
                detectedState = weather.state;
                detectedDistrict = weather.district;
              }
            } catch (backendErr) {
              console.warn('Backend location fallback also failed:', backendErr);
            }
          }

          if (!detectedState) {
            resolve({
              success: true,
              latitude: lat,
              longitude: lon,
              isSupported: false,
              source: 'manual',
              message: `GPS coordinates pinned (${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E), but administrative state could not be resolved automatically. Please select state manually.`
            });
            return;
          }

          // Normalize detected state
          const canonicalState = normalizeToCanonicalState(detectedState);

          if (canonicalState) {
            const locationLabel = detectedDistrict
              ? `${detectedDistrict}, ${canonicalState}`
              : detectedCity
              ? `${detectedCity}, ${canonicalState}`
              : canonicalState;

            resolve({
              success: true,
              latitude: lat,
              longitude: lon,
              rawState: detectedState,
              canonicalState,
              district: detectedDistrict || detectedCity || undefined,
              city: detectedCity || undefined,
              isSupported: true,
              source,
              message: `Detected location: ${locationLabel} (GPS: ${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E). State auto-populated.`
            });
          } else {
            // State is outside the 30 supported states
            resolve({
              success: true,
              latitude: lat,
              longitude: lon,
              rawState: detectedState,
              district: detectedDistrict || detectedCity || undefined,
              isSupported: false,
              source,
              message: `Detected region '${detectedState}' is outside the 30 Indian states supported by the historical yield model. Please select a supported state from the dropdown.`
            });
          }
        } catch (err: any) {
          resolve({
            success: false,
            isSupported: false,
            source: 'manual',
            message: `Location resolution error: ${err?.message || 'Failed to resolve location'}. Please select your state manually.`
          });
        }
      },
      (error) => {
        let msg = 'Unable to access your current location.';
        if (error.code === error.PERMISSION_DENIED) {
          msg = 'Location permission was denied. Please select your state manually from the dropdown.';
        } else if (error.code === error.TIMEOUT) {
          msg = 'Location lookup timed out. Please select your state manually.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          msg = 'GPS location is unavailable on this device. Please select your state manually.';
        }

        resolve({
          success: false,
          isSupported: false,
          source: 'manual',
          message: msg
        });
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 60000
      }
    );
  });
}

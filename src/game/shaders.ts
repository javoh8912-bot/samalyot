import * as THREE from 'three';

/** Physically inspired atmospheric sky dome with Rayleigh gradient, Mie sun glow, and subtle night stars. */
export function createSkyMaterial(
  topHex: string,
  horizonHex: string,
  sunDir: THREE.Vector3,
  sunHex: string,
  isNight: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(topHex) },
      uHorizonColor: { value: new THREE.Color(horizonHex) },
      uSunColor: { value: new THREE.Color(sunHex) },
      uSunDir: { value: sunDir.clone().normalize() },
      uNight: { value: isNight ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uNight;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        float grad = pow(h, 0.48);
        vec3 col = mix(uHorizonColor, uTopColor, grad);

        // Below-horizon soft bounce
        if (d.y < 0.0) {
          col = mix(uHorizonColor, uTopColor * 0.35, clamp(-d.y * 3.0, 0.0, 1.0));
        }

        // Mie scattering halo + crisp sun disk
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 8.0) * 0.28 * (1.0 - 0.55 * uNight);
        col += uSunColor * pow(sunAmt, 120.0) * 0.85;
        col += vec3(1.0, 0.98, 0.92) * smoothstep(0.9991, 0.9997, sunAmt) * (uNight > 0.5 ? 0.6 : 1.6);

        // Subtle horizon band haze
        float band = exp(-abs(d.y) * 14.0);
        col = mix(col, uHorizonColor * 1.08, band * 0.35);

        // Crisp starfield at night/volcanic stratosphere
        if (uNight > 0.3 && d.y > 0.05) {
          vec3 cell = floor(d * 340.0);
          float s = hash(cell);
          if (s > 0.9965) {
            float b = (s - 0.9965) / 0.0035;
            col += vec3(0.85, 0.92, 1.0) * b * smoothstep(0.05, 0.35, d.y) * uNight;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Animated multi-wave Gerstner ocean shader (also supports glowing volcanic magma mode). */
export function createOceanMaterial(
  deepHex: string,
  shallowHex: string,
  skyHorizonHex: string,
  sunDir: THREE.Vector3,
  sunHex: string,
  fogColorHex: string,
  fogNear: number,
  fogFar: number,
  isLava: boolean
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(deepHex) },
      uShallow: { value: new THREE.Color(shallowHex) },
      uSky: { value: new THREE.Color(skyHorizonHex) },
      uSunColor: { value: new THREE.Color(sunHex) },
      uSunDir: { value: sunDir.clone().normalize() },
      uFogColor: { value: new THREE.Color(fogColorHex) },
      uFogNear: { value: fogNear },
      uFogFar: { value: fogFar },
      uLava: { value: isLava ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uLava;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vDist;

      void main() {
        vec3 p = position;
        float speed = uLava > 0.5 ? 0.35 : 1.0;
        float t = uTime * speed;
        float w1 = sin(p.x * 0.008 + t * 1.15) * 1.9;
        float w2 = cos(p.z * 0.011 - t * 0.92 + p.x * 0.004) * 1.4;
        float w3 = sin((p.x - p.z) * 0.019 + t * 1.6) * 0.7;
        p.y += (w1 + w2 + w3) * (uLava > 0.5 ? 0.45 : 1.0);
        vWave = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uLava;
      varying vec3 vWorldPos;
      varying float vWave;
      varying float vDist;

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.045 + t * 1.6) * 0.45;
        h += cos(p.y * 0.052 - t * 1.35 + p.x * 0.02) * 0.38;
        h += sin((p.x + p.y) * 0.095 + t * 2.2) * 0.2;
        h += cos((p.x * 0.17 - p.y * 0.13) - t * 2.7) * 0.12;
        return h;
      }

      void main() {
        vec2 xz = vWorldPos.xz;
        float t = uTime * (uLava > 0.5 ? 0.3 : 1.0);
        float eps = 2.0;
        float hC = waveHeight(xz, t);
        float hX = waveHeight(xz + vec2(eps, 0.0), t);
        float hZ = waveHeight(xz + vec2(0.0, eps), t);
        vec3 N = normalize(vec3((hC - hX) * 0.9, 1.0, (hC - hZ) * 0.9));
        vec3 V = normalize(cameraPosition - vWorldPos);

        if (uLava > 0.5) {
          float crust = smoothstep(-0.35, 0.55, hC + sin(xz.x * 0.004) * cos(xz.y * 0.004) * 0.6);
          vec3 magma = mix(vec3(1.0, 0.52, 0.08), uDeep, crust);
          magma = mix(magma, vec3(0.12, 0.05, 0.04), smoothstep(0.55, 0.95, crust));
          float pulse = 0.85 + 0.15 * sin(uTime * 1.8 + xz.x * 0.01);
          vec3 col = magma * pulse;
          float fogF = smoothstep(uFogNear, uFogFar, vDist);
          col = mix(col, uFogColor, fogF);
          gl_FragColor = vec4(col, 1.0);
          return;
        }

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        fresnel = clamp(0.06 + fresnel * 0.85, 0.0, 1.0);

        // Subtle shallow turquoise variation near archipelago center
        float centerDist = length(xz - vec2(0.0, -1600.0));
        float lagoon = exp(-centerDist * centerDist / (2400.0 * 2400.0)) * 0.48;
        vec3 waterCol = mix(uDeep, uShallow, clamp(lagoon + (hC * 0.12 + 0.12), 0.0, 1.0));

        // Sky reflection
        vec3 col = mix(waterCol, uSky * 0.92, fresnel);

        // Sun specular glitter
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 180.0);
        float broadSpec = pow(max(dot(N, H), 0.0), 28.0) * 0.18;
        col += uSunColor * (spec * 1.6 + broadSpec);

        // Whitecap foam crests
        float foam = smoothstep(0.72, 1.05, hC + vWave * 0.09);
        col = mix(col, vec3(0.92, 0.96, 1.0), foam * 0.42);

        float fogF = smoothstep(uFogNear, uFogFar, vDist);
        col = mix(col, uFogColor, fogF);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

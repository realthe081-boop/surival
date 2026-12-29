import * as THREE from 'three';

export interface WaterUniforms {
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uSunColor: { value: THREE.Color };
  uSkyColor: { value: THREE.Color };
  uShallowColor: { value: THREE.Color };
  uDeepColor: { value: THREE.Color };
  uFogColor: { value: THREE.Color };
  uFogDensity: { value: number };
  uRain: { value: number };
  uFrozen: { value: number };
  uPlayerPos: { value: THREE.Vector3 };
  uPlayerRipple: { value: number };
}

/**
 * Photorealistic mirror-like bright crystal-blue water shader:
 * - Multi-octave animated flowing waves + river normal perturbation
 * - Fresnel sky/cloud mirror reflection
 * - Crisp sun specular glint trail
 * - Shallow turquoise -> deep sapphire color gradient
 * - Shoreline foam & animated rain / player entry ripples
 */
export function createCrystalWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.5).normalize() },
      uSunColor: { value: new THREE.Color('#fff5dc') },
      uSkyColor: { value: new THREE.Color('#80c8ff') },
      uShallowColor: { value: new THREE.Color('#25d0df') },
      uDeepColor: { value: new THREE.Color('#0a4d8c') },
      uFogColor: { value: new THREE.Color('#b6d9f2') },
      uFogDensity: { value: 0.0036 },
      uRain: { value: 0 },
      uFrozen: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3(0, 2.4, 0) },
      uPlayerRipple: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uFrozen;
      varying vec3 vWorldPos;
      varying float vWave;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float flow = worldPos.z * 0.22 - uTime * 1.15;
        float w1 = sin(worldPos.x * 0.34 + uTime * 1.4) * 0.075;
        float w2 = cos(flow + worldPos.x * 0.19) * 0.065;
        float w3 = sin((worldPos.x + worldPos.z) * 0.58 - uTime * 2.1) * 0.032;
        float wave = (w1 + w2 + w3) * (1.0 - uFrozen * 0.92);
        worldPos.y += wave;
        vWorldPos = worldPos.xyz;
        vWave = wave;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uRain;
      uniform float uFrozen;
      uniform vec3 uPlayerPos;
      uniform float uPlayerRipple;

      varying vec3 vWorldPos;
      varying float vWave;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += noise(p * 0.24 + vec2(0.0, -t * 0.55)) * 0.52;
        h += noise(p * 0.52 + vec2(t * 0.28, -t * 0.85)) * 0.28;
        h += noise(p * 1.18 + vec2(-t * 0.42, -t * 1.25)) * 0.14;
        // Rain rings
        if (uRain > 0.05) {
          vec2 cell = floor(p * 0.7);
          vec2 local = fract(p * 0.7) - 0.5;
          float phase = fract(t * 1.4 + hash(cell));
          float ring = smoothstep(0.06, 0.0, abs(length(local) - phase * 0.45));
          h += ring * uRain * 0.35 * (1.0 - phase);
        }
        return h;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.32;
        float h0 = waveHeight(p, uTime);
        float hx = waveHeight(p + vec2(eps, 0.0), uTime);
        float hz = waveHeight(p + vec2(0.0, eps), uTime);

        vec3 n = normalize(vec3((h0 - hx) * 1.6, 1.0, (h0 - hz) * 1.6));

        // Player entry ripple ring
        float pDist = length(p - uPlayerPos.xz);
        float pRing = 0.0;
        if (uPlayerRipple > 0.01 && pDist < 8.0) {
          float waveArg = pDist * 2.8 - uTime * 7.5;
          pRing = sin(waveArg) * exp(-pDist * 0.42) * uPlayerRipple;
          n = normalize(n + vec3((p.x - uPlayerPos.x) * pRing * 0.25, 0.0, (p.y - uPlayerPos.z) * pRing * 0.25));
        }

        // Flatten normal when frozen in winter
        n = normalize(mix(n, vec3(0.0, 1.0, 0.0), uFrozen * 0.85));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        // Flip normal if viewed from underwater looking up!
        bool underwaterView = viewDir.y < 0.0;
        vec3 evalN = underwaterView ? -n : n;

        float ndotv = clamp(dot(evalN, viewDir), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.0);
        fresnel = clamp(fresnel * 1.15 + 0.08, 0.0, 0.96);

        // Mirror-like sky + sun reflection
        vec3 reflDir = reflect(-viewDir, evalN);
        float skyGrad = clamp(reflDir.y * 1.4 + 0.15, 0.0, 1.0);
        vec3 skyRefl = mix(uFogColor, uSkyColor, skyGrad);
        // Subtle sunlit horizon sheen & animated cloud reflection
        float cloudRefl = smoothstep(0.56, 0.78, noise(reflDir.xz * 2.4 + vec2(uTime * 0.03, -uTime * 0.02)));
        skyRefl = mix(skyRefl, vec3(1.0, 0.99, 0.96), cloudRefl * 0.35 * skyGrad);

        // Deep vs shallow lake/river crystal coloring
        float lakeDist = length((p - vec2(30.0, 48.0)) * vec2(0.9, 0.95));
        float deepFactor = smoothstep(26.0, 8.0, lakeDist);
        vec3 waterCol = mix(uShallowColor, uDeepColor, deepFactor * 0.72 + (1.0 - ndotv) * 0.25);

        // Bright sun caustics sparkle in shallow water
        float caustic = pow(noise(p * 0.95 + vec2(uTime * 0.35, -uTime * 0.52)), 3.0);
        waterCol += vec3(0.32, 0.58, 0.65) * caustic * 0.45 * (1.0 - uFrozen);

        // Blend reflection mirror with crystal base
        vec3 col = mix(waterCol, skyRefl, fresnel * 0.78);

        // Dual sun specular glints (mirror sparkle!)
        vec3 halfDir = normalize(uSunDir + viewDir);
        float specSharp = pow(max(dot(evalN, halfDir), 0.0), 190.0);
        float specBroad = pow(max(dot(evalN, halfDir), 0.0), 28.0);
        col += uSunColor * (specSharp * 2.2 + specBroad * 0.32) * (1.0 - uRain * 0.5);

        // Flowing foam streaks near waterfall pool & player ripple
        float poolDist = length(p - vec2(24.0, -64.0));
        float poolFoam = smoothstep(13.0, 3.0, poolDist) * (0.45 + 0.55 * noise(p * 0.8 + vec2(0.0, -uTime * 1.6)));
        float crestFoam = smoothstep(0.085, 0.145, vWave) * 0.25;
        float rippleFoam = smoothstep(0.25, 0.85, abs(pRing)) * 0.55;
        float foam = clamp(poolFoam * 0.85 + crestFoam + rippleFoam, 0.0, 0.92);
        col = mix(col, vec3(0.94, 0.98, 1.0), foam * (1.0 - uFrozen * 0.6));

        // Winter ice sheen
        vec3 iceCol = mix(vec3(0.68, 0.86, 0.96), vec3(0.92, 0.96, 1.0), noise(p * 0.3));
        col = mix(col, iceCol, uFrozen * 0.78);

        // Underwater upward look Snell's window effect
        if (underwaterView) {
          col = mix(vec3(0.06, 0.42, 0.56), skyRefl * 1.2, smoothstep(0.35, 0.85, ndotv));
        }

        // Exponential distance fog matching horizon
        float camDist = length(cameraPosition - vWorldPos);
        float fogAmt = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
        col = mix(col, uFogColor, clamp(fogAmt, 0.0, 1.0));

        float alpha = mix(0.68, 0.93, fresnel);
        alpha = mix(alpha, 0.96, foam * 0.65);
        alpha = mix(alpha, 0.94, uFrozen * 0.7);
        if (underwaterView) alpha = 0.82;

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createWaterfallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color('#b6d9f2') },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFogColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float s1 = noise(vec2(vUv.x * 12.0, vUv.y * 5.0 + uTime * 3.8));
        float s2 = noise(vec2(vUv.x * 22.0 + 3.1, vUv.y * 8.0 + uTime * 5.4));
        float streaks = s1 * 0.6 + s2 * 0.4;
        float topFoam = smoothstep(0.84, 1.0, vUv.y);
        float botFoam = smoothstep(0.22, 0.0, vUv.y);
        float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

        vec3 waterCol = vec3(0.22, 0.68, 0.92);
        vec3 foamCol = vec3(0.95, 0.99, 1.0);
        float foamAmt = clamp(smoothstep(0.46, 0.78, streaks) * 0.85 + topFoam * 0.8 + botFoam * 0.9, 0.0, 1.0);
        vec3 col = mix(waterCol, foamCol, foamAmt);
        float alpha = (0.58 + foamAmt * 0.36) * edgeFade;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

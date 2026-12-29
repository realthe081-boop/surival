import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BuildPieceType,
  CropType,
  EmoteType,
  FarmPlotState,
  OutpostState,
  PlayerState,
  SeasonType,
  ServerToClientMsg,
  WeatherType,
  WorldStructure,
} from '../../server/types';
import { GameAudio } from './audio';
import {
  getOutpostColliders,
  getStructureColliders,
  resolveWorldCollisions,
  type BoxCollider,
  type CircleCollider,
} from './collision';
import {
  createAnimalMesh,
  createBoatMesh,
  createCharacterRig,
  createFarmPlotMesh,
  createHorseMesh,
  createNameSprite,
  createOutpostMesh,
  createRockNode,
  createStructureMesh,
  createTreeMesh,
  createVoiceSprite,
  type CharacterRig,
} from './models';
import type { GlobalNetworkClient } from './network';
import {
  applyArmorReduction,
  computeOutpostRaidDamage,
  computePlayerStats,
  isObstacleHostileTo,
  type UpgradeStat,
} from './progression';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import type {
  ContextPrompt,
  GamePhase,
  GameSettings,
  HudSnapshot,
  PhotoSettings,
} from './types';
import { createCrystalWaterMaterial, createWaterfallMaterial } from './waterShader';
import {
  clampWorldPos,
  getSurfaceType,
  groundHeightAt,
  isClimbableAt,
  isNearCave,
  LANDMARKS,
  riverCenterX,
  riverFlowAt,
  UPPER_RIVER_Y,
  walkableHeightAt,
  WATER_LEVEL,
  waterDepthAt,
} from './worldMath';

interface ResourceNode {
  id: string;
  kind: 'tree' | 'rock' | 'crystal';
  treeType?: 'pine' | 'oak' | 'maple' | 'apple';
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  depleted: boolean;
  shakeTimer: number;
  mesh: THREE.Group;
}

interface WildlifeEntity {
  id: string;
  kind: 'deer' | 'wolf' | 'bear' | 'rabbit';
  x: number;
  y: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  hp: number;
  speed: number;
  timer: number;
  attackCd: number;
  windup: number;
  mesh: THREE.Group;
}

interface HorseEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  stamina: number;
  mesh: ReturnType<typeof createHorseMesh>;
}

interface BoatEntity {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  mesh: THREE.Group;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

const _v3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

export class UltraSurvivalEngine {
  private container: HTMLElement;
  private network: GlobalNetworkClient;
  public audio: GameAudio;
  private onHudUpdate: (hud: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private tex: ProceduralTexturePack;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private skyMat: THREE.ShaderMaterial;
  private waterMat: THREE.ShaderMaterial;
  private waterfallMat: THREE.ShaderMaterial;
  private terrainGeo: THREE.PlaneGeometry;
  private terrainMat: THREE.MeshStandardMaterial;
  private grassMesh: THREE.InstancedMesh | null = null;
  private cloudGroup: THREE.Group;

  private playerRig: CharacterRig;
  private petMesh: THREE.Group | null = null;
  private petKind: string | null = null;
  private petPos = new THREE.Vector3(2, 5, 20);

  private remoteRigs = new Map<string, { rig: CharacterRig; targetPos: THREE.Vector3; targetYaw: number; anim: string; lastName: string }>();
  private structureMeshes = new Map<string, { mesh: THREE.Group; data: WorldStructure }>();
  private farmMeshes = new Map<string, { mesh: THREE.Group; data: FarmPlotState }>();
  private outpostMeshes = new Map<string, { mesh: THREE.Group; data: OutpostState }>();
  private resources: ResourceNode[] = [];
  private wildlife: WildlifeEntity[] = [];
  private horses: HorseEntity[] = [];
  private boats: BoatEntity[] = [];
  private birds: Array<{ mesh: THREE.Group; ang: number; radius: number; height: number; speed: number }> = [];
  private fish: Array<{ mesh: THREE.Group; ang: number; radius: number; depth: number; speed: number }> = [];
  private pearls: Array<{ id: string; mesh: THREE.Mesh; x: number; y: number; z: number; collected: boolean }> = [];

  // Build ghost preview
  private ghostMesh: THREE.Group | null = null;
  private ghostType: BuildPieceType | null = null;
  private buildRotY = 0;

  // Fishing bobber
  private bobberMesh: THREE.Mesh;
  private fishingState: 'idle' | 'cast' | 'bite' = 'idle';
  private fishingTimer = 0;

  // Weather & particle pool
  private weatherPoints: THREE.Points;
  private weatherPositions: Float32Array;
  private particlePool: Particle[] = [];
  private particleInst: THREE.InstancedMesh;
  private maxParticles = 220;
  private footprints: Array<{ mesh: THREE.Mesh; age: number; maxAge: number }> = [];
  private footprintTimer = 0;

  // Simulation state
  private phase: GamePhase = 'title';
  private settings: GameSettings = {
    lang: 'uz',
    quality: 'high',
    cameraMode: 'third',
    sensitivity: 1.0,
    muted: false,
    voiceEnabled: false,
    voiceVolume: 0.9,
    pushToTalk: false,
  };
  private photoSettings: PhotoSettings = {
    active: false,
    fov: 58,
    exposure: 1.12,
    contrast: 1.04,
    saturation: 1.08,
    vignette: 0.25,
    recording: false,
  };

  private pPos = new THREE.Vector3(LANDMARKS.spawn.x, 5.2, LANDMARKS.spawn.z);
  private pVel = new THREE.Vector3();
  private pYaw = Math.PI; // Facing cabin, river, bridge, waterfall!
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private camDist = 8.2;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBuffer = 0;
  private hitstop = 0;
  private shakeTrauma = 0;
  private swingTimer = 0;
  private emoteName: EmoteType | null = null;
  private emoteTimer = 0;
  private walkCycle = 0;
  private stepDist = 0;
  private netSyncTimer = 0;
  private hudSyncTimer = 0;
  private playerRipple = 0;
  private prevSeason: SeasonType = 'summer';
  private weatherPreview: WeatherType | null = null;
  private lightningTimer = 0;

  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private hunger = 92;
  private thirst = 90;
  private oxygen = 100;
  private hotbarIdx = 0;
  private buildMode = false;
  private activeBuild: BuildPieceType = 'wood_wall';
  private selectedCrop: CropType = 'wheat';
  private ridingHorse: HorseEntity | null = null;
  private inBoat: BoatEntity | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;
  private activePrompt: ContextPrompt | null = null;
  private currentAnim = 'idle';
  private lanternOn = false;
  private lanternEmberTimer = 0;
  private spikeDamageCd = 0;

  // Input state
  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private swimVertical = 0;
  private sprintingTouch = false;
  private crouchToggle = false;
  private draggingLook = false;
  private lastPointer = { x: 0, y: 0 };
  private lookPointerId: number | null = null;

  // Frame loop
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private fpsSamples = 0;
  private fpsTimer = 0;
  private lastFps = 60;
  private disposed = false;
  private unsubNet: () => void;
  private resizeObserver: ResizeObserver;
  private mediaRecorder: MediaRecorder | null = null;
  private recChunks: BlobPart[] = [];

  constructor(
    container: HTMLElement,
    network: GlobalNetworkClient,
    audio: GameAudio,
    onHudUpdate: (hud: HudSnapshot) => void,
  ) {
    this.container = container;
    this.network = network;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;

    // 1. Modern WebGL2 Renderer with Software-WebGL Guard
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Camera, Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9cd0f5');
    this.fog = new THREE.FogExp2('#b4daf5', 0.0038);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      820,
    );

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.tex = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 3. Sky dome + clouds + Lighting Rig
    this.skyMat = this.createSkyMaterial();
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(680, 24, 16), this.skyMat);
    this.scene.add(skyDome);

    this.cloudGroup = this.createClouds();
    this.scene.add(this.cloudGroup);

    this.hemiLight = new THREE.HemisphereLight('#7fb8e8', '#263820', 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#ffebd0', 2.05);
    this.sunLight.position.set(62, 85, 45);
    this.sunLight.castShadow = !isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -75;
    this.sunLight.shadow.camera.right = 75;
    this.sunLight.shadow.camera.top = 75;
    this.sunLight.shadow.camera.bottom = -75;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 4. Terrain, Water, Waterfall, Bridge, Dock, Cave, Cabin
    const { geo, mat } = this.createTerrain();
    this.terrainGeo = geo;
    this.terrainMat = mat;
    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    this.waterMat = createCrystalWaterMaterial();
    const waterGeo = new THREE.PlaneGeometry(540, 440, 84, 84);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    waterMesh.position.set(22, WATER_LEVEL, 28);
    waterMesh.renderOrder = 3;
    this.scene.add(waterMesh);

    this.waterfallMat = createWaterfallMaterial();
    this.buildWaterfallAndLandmarks();
    this.buildForestAndRocks();
    this.buildGrass();
    this.buildUnderwaterLife();
    this.buildWildlifeAndVehicles();

    // 5. Local Player
    this.playerRig = createCharacterRig('#e07a3d', this.tex, false);
    this.pPos.y = walkableHeightAt(this.pPos.x, this.pPos.z);
    this.playerRig.root.position.copy(this.pPos);
    this.scene.add(this.playerRig.root);

    // 6. Fishing Bobber
    this.bobberMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#f54242' }),
    );
    this.bobberMesh.visible = false;
    this.scene.add(this.bobberMesh);

    // 7. Weather particles (Rain / Snow)
    const wpCount = 650;
    this.weatherPositions = new Float32Array(wpCount * 3);
    for (let i = 0; i < wpCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.weatherPositions[i * 3 + 1] = Math.random() * 42;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const wpGeo = new THREE.BufferGeometry();
    wpGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    this.weatherPoints = new THREE.Points(
      wpGeo,
      new THREE.PointsMaterial({ color: '#dcefff', size: 0.28, transparent: true, opacity: 0.65, depthWrite: false }),
    );
    this.weatherPoints.visible = false;
    this.scene.add(this.weatherPoints);

    // 8. Pooled Burst Particles (zero-GC ring buffer!)
    const pGeo = new THREE.DodecahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleInst.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -99,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: new THREE.Color('#fff'),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleInst.setMatrixAt(i, _mat4);
      this.particleInst.setColorAt(i, new THREE.Color('#fff'));
    }
    this.scene.add(this.particleInst);

    // Sync initial server state
    this.syncAllWorldObjects();
    this.unsubNet = this.network.subscribeWorld((msg) => this.handleServerEvent(msg));

    // Attach listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.loop();
  }

  private createSkyMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color('#1d72cf') },
        uHorizonColor: { value: new THREE.Color('#b6dcf5') },
        uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.5).normalize() },
        uSunColor: { value: new THREE.Color('#fff3c4') },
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
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.55));
          float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
          sky += uSunColor * pow(sunDot, 24.0) * 0.45;
          sky += uSunColor * smoothstep(0.996, 0.999, sunDot) * 1.4;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
  }

  private createClouds(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#f7fbff', transparent: true, opacity: 0.78 });
    for (let i = 0; i < 18; i++) {
      const puff = new THREE.Group();
      const count = 3 + (i % 3);
      for (let j = 0; j < count; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(5 + (j % 2) * 3, 7, 6), mat);
        s.scale.set(1.8, 0.52, 1.2);
        s.position.set((j - 1) * 6.5, (j % 2) * 1.4, (j % 2) * 2.1);
        puff.add(s);
      }
      const ang = (i / 18) * Math.PI * 2;
      const r = 95 + (i % 4) * 65;
      puff.position.set(Math.cos(ang) * r, 62 + (i % 5) * 9, Math.sin(ang) * r);
      group.add(puff);
    }
    return group;
  }

  private createTerrain() {
    const seg = 136;
    const size = 760;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, groundHeightAt(x, z));
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.recolorTerrain(geo, 'summer');

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: this.tex.terrainDetailBump,
      bumpScale: 0.16,
      roughness: 0.9,
      metalness: 0.02,
    });
    return { geo, mat };
  }

  private recolorTerrain(geo: THREE.PlaneGeometry, season: SeasonType) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const depth = waterDepthAt(x, z);
      const grain = Math.sin(x * 0.14 + z * 0.11) * 0.5 + 0.5;
      if (depth > 0.1) {
        c.set(depth > 2.8 ? '#183f4f' : '#8c7854'); // Deep slate-teal lakebed or warm shoal
      } else if (y < WATER_LEVEL + 0.9 && depth >= 0 && Math.abs(x - riverCenterX(z)) < 26) {
        c.set(grain > 0.5 ? '#b39767' : '#9c8358'); // Natural damp riverbank sand
      } else if (season === 'winter' && y > 3.2) {
        c.set(y > 22 ? '#d7e2ec' : '#c2d1df');
      } else if (y > 26) {
        c.set('#ced9e4'); // Soft sunlit snow-capped alpine peaks (not blinding white)
      } else if (y > 14.5) {
        c.set(grain > 0.45 ? '#525b61' : '#3f474d'); // Rugged dark granite mountain cliff
      } else if (Math.hypot(x + 4, z - 16) < 11) {
        c.set(grain > 0.5 ? '#755c3d' : '#634d32'); // Rich warm village dirt path
      } else if (season === 'autumn') {
        c.set((i % 7 === 0) ? '#9e6b29' : '#66752f');
      } else if (season === 'spring') {
        c.set(grain > 0.4 ? '#418733' : '#337029');
      } else {
        // Lush, deep sunlit summer forest & meadow variation
        c.set(grain > 0.55 ? '#3e732c' : grain > 0.25 ? '#326125' : '#295020');
      }
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  private buildWaterfallAndLandmarks() {
    // 1. Wide dramatic cascading waterfall + stepped rugged matte granite gorge
    const wfHeight = UPPER_RIVER_Y - WATER_LEVEL + 2.8;
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(16.5, wfHeight), this.waterfallMat);
    wf.position.set(LANDMARKS.waterfall.x, (UPPER_RIVER_Y + WATER_LEVEL) * 0.5 + 0.9, LANDMARKS.waterfall.z + 5.2);
    wf.renderOrder = 4;
    this.scene.add(wf);

    // Foam plunge pool glow at waterfall base
    const foamMat = new THREE.MeshBasicMaterial({ color: '#e6f9ff', transparent: true, opacity: 0.7, depthWrite: false });
    const foam = new THREE.Mesh(new THREE.CircleGeometry(10.5, 24), foamMat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(LANDMARKS.waterfall.x, WATER_LEVEL + 0.14, LANDMARKS.waterfall.z + 7.5);
    this.scene.add(foam);

    // Rugged matte granite cliff ledges & stepped boulders framing the gorge
    const cliffMat = new THREE.MeshStandardMaterial({
      color: '#3f474d',
      map: this.tex.stoneMap,
      bumpMap: this.tex.stoneBump,
      bumpScale: 0.25,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const cliffDarkMat = new THREE.MeshStandardMaterial({
      color: '#2e353a',
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    });
    const rockClusters: Array<[number, number, number, number, number, number, boolean]> = [
      [-12.2, 6.2, 2.2, 6.2, 7.6, 5.2, false],
      [-15.2, 3.0, 6.4, 4.8, 4.2, 4.5, true],
      [-10.4, 11.4, -0.5, 5.2, 4.8, 4.6, true],
      [12.2, 6.2, 2.2, 6.2, 7.6, 5.2, false],
      [15.2, 3.2, 6.2, 5.0, 4.4, 4.5, true],
      [10.4, 11.6, -0.6, 5.2, 5.0, 4.6, true],
      [-8.2, 2.2, 6.4, 3.4, 2.4, 3.0, true],
      [8.2, 2.1, 6.6, 3.6, 2.2, 3.2, true],
      [0, UPPER_RIVER_Y + 0.4, -1.8, 12.0, 3.2, 4.2, true],
    ];
    const sharedRockGeo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < rockClusters.length; i++) {
      const [ox, oy, oz, sx, sy, sz, dark] = rockClusters[i];
      const mesh = new THREE.Mesh(sharedRockGeo, dark ? cliffDarkMat : cliffMat);
      mesh.position.set(LANDMARKS.waterfall.x + ox, oy, LANDMARKS.waterfall.z + oz);
      mesh.scale.set(sx, sy, sz);
      mesh.rotation.set(i * 0.25, i * 0.65, i * 0.15);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // 2. Wooden Arched Bridge over the River
    const bridge = new THREE.Group();
    const brX = riverCenterX(LANDMARKS.bridge.z);
    const woodMat = new THREE.MeshStandardMaterial({ map: this.tex.plankMap, bumpMap: this.tex.plankBump, bumpScale: 0.12, roughness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ map: this.tex.barkMap, roughness: 0.88 });
    const planks = 18;
    for (let i = 0; i <= planks; i++) {
      const t = (i / planks) * 2 - 1;
      const px = brX + t * 11.2;
      const py = 4.6 + Math.cos(t * Math.PI * 0.5) * 1.5;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 5.1), woodMat);
      plank.position.set(px, py - 0.12, LANDMARKS.bridge.z);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridge.add(plank);
      if (i % 3 === 0) {
        for (const side of [-2.4, 2.4]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.55, 6), railMat);
          post.position.set(px, py + 0.72, LANDMARKS.bridge.z + side);
          bridge.add(post);
        }
      }
    }
    for (const side of [-2.4, 2.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.18, 0.18), railMat);
      rail.position.set(brX, 6.2, LANDMARKS.bridge.z + side);
      bridge.add(rail);
    }
    this.scene.add(bridge);

    // 3. Wooden Boat Dock at the lake edge
    const dock = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.26, 4.2), woodMat);
    deck.position.set(LANDMARKS.dock.x + 4, WATER_LEVEL + 0.52, LANDMARKS.dock.z);
    deck.receiveShadow = true;
    deck.castShadow = true;
    dock.add(deck);
    for (const px of [LANDMARKS.dock.x - 2, LANDMARKS.dock.x + 4, LANDMARKS.dock.x + 10]) {
      for (const pz of [-1.8, 1.8]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 6), railMat);
        pile.position.set(px, WATER_LEVEL - 0.4, LANDMARKS.dock.z + pz);
        dock.add(pile);
      }
    }
    this.scene.add(dock);

    // Open natural clearing at spawn so players chop trees, fish & build their own house from scratch!

    // 5. Glowing Crystal Cave Archway
    const cave = new THREE.Group();
    const caveY = groundHeightAt(LANDMARKS.caveEntrance.x, LANDMARKS.caveEntrance.z);
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.tex.stoneMap, bumpMap: this.tex.stoneBump, roughness: 0.94 });
    const archL = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8, 1), stoneMat);
    archL.position.set(-4.2, 3.0, 0);
    archL.scale.set(1.0, 1.6, 1.5);
    const archR = archL.clone();
    archR.position.x = 4.2;
    const archTop = new THREE.Mesh(new THREE.DodecahedronGeometry(4.4, 1), stoneMat);
    archTop.position.set(0, 6.2, -1);
    archTop.scale.set(1.6, 0.9, 1.5);
    const darkInterior = new THREE.Mesh(new THREE.CircleGeometry(3.8, 14), new THREE.MeshBasicMaterial({ color: '#07131a' }));
    darkInterior.position.set(0, 3.2, -1.5);
    const caveLight = new THREE.PointLight('#2ee3ff', 2.4, 18);
    caveLight.position.set(0, 3.2, 0.8);
    cave.add(archL, archR, archTop, darkInterior, caveLight);
    cave.position.set(LANDMARKS.caveEntrance.x, caveY - 0.5, LANDMARKS.caveEntrance.z);
    cave.rotation.y = 0.65;
    this.scene.add(cave);

    // Glowing crystal nodes inside/around cave
    for (let i = 0; i < 4; i++) {
      const cx = LANDMARKS.caveEntrance.x + (i - 1.5) * 3.1;
      const cz = LANDMARKS.caveEntrance.z + (i % 2 === 0 ? 4.5 : 2.2);
      const node = createRockNode('crystal', 1.05);
      node.position.set(cx, groundHeightAt(cx, cz), cz);
      this.scene.add(node);
      this.resources.push({
        id: `crystal_${i}`,
        kind: 'crystal',
        x: cx,
        y: node.position.y,
        z: cz,
        hp: 3,
        maxHp: 3,
        depleted: false,
        shakeTimer: 0,
        mesh: node,
      });
    }
  }

  private buildForestAndRocks() {
    // Deterministic seeded PRNG so all players share the exact same trees & rocks!
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const treeCount = 320;
    for (let i = 0; i < treeCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 14 + Math.sqrt(rand()) * 255;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      // Keep spawn clearing, bridge, dock, cave, water & outposts clear!
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 9.5) continue;
      if (Math.hypot(x - LANDMARKS.caveEntrance.x, z - LANDMARKS.caveEntrance.z) < 11) continue;
      if (waterDepthAt(x, z) > 0.05) continue;
      if (LANDMARKS.outposts.some((o) => Math.hypot(x - o.x, z - o.z) < 14)) continue;
      const y = groundHeightAt(x, z);
      if (y > 22 || y < WATER_LEVEL + 0.5) continue;

      const r = rand();
      const kind: 'pine' | 'oak' | 'maple' | 'apple' =
        y > 11 || r < 0.48 ? 'pine' : r < 0.78 ? 'oak' : r < 0.9 ? 'maple' : 'apple';
      const scale = 0.85 + rand() * 0.45;
      const mesh = createTreeMesh(kind, this.tex, scale);
      mesh.position.set(x, y - 0.15, z);
      mesh.rotation.y = rand() * Math.PI * 2;
      this.scene.add(mesh);

      this.resources.push({
        id: `tree_${i}`,
        kind: 'tree',
        treeType: kind,
        x,
        y,
        z,
        hp: 3,
        maxHp: 3,
        depleted: false,
        shakeTimer: 0,
        mesh,
      });
    }

    // Scattered stone & iron ore rocks across expanded valley
    for (let i = 0; i < 96; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 16 + Math.sqrt(rand()) * 245;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (waterDepthAt(x, z) > 0.05) continue;
      if (Math.hypot(x - LANDMARKS.spawn.x, z - LANDMARKS.spawn.z) < 9.5) continue;
      if (LANDMARKS.outposts.some((o) => Math.hypot(x - o.x, z - o.z) < 12)) continue;
      const kind = i % 3 === 0 ? 'iron' : 'stone';
      const mesh = createRockNode(kind, 0.85 + rand() * 0.45);
      const y = groundHeightAt(x, z);
      mesh.position.set(x, y - 0.12, z);
      mesh.rotation.y = rand() * Math.PI * 2;
      this.scene.add(mesh);
      this.resources.push({
        id: `rock_${i}`,
        kind: 'rock',
        x,
        y,
        z,
        hp: 3,
        maxHp: 3,
        depleted: false,
        shakeTimer: 0,
        mesh,
      });
    }
  }

  private buildGrass() {
    const count = 2200;
    const gGeo = new THREE.PlaneGeometry(1.25, 0.88);
    gGeo.translate(0, 0.42, 0);
    const gMat = new THREE.MeshBasicMaterial({
      map: this.tex.grassBladeMap,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    });
    const inst = new THREE.InstancedMesh(gGeo, gMat, count);
    inst.frustumCulled = false;
    let idx = 0;
    const col = new THREE.Color();
    for (let i = 0; i < count * 2 && idx < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 4 + Math.sqrt(Math.random()) * 155;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      if (waterDepthAt(x, z) > 0.05) continue;
      const y = groundHeightAt(x, z);
      if (y > 14 || y < WATER_LEVEL + 0.5) continue;
      _v3.set(x, y - 0.06, z);
      _euler.set(0, Math.random() * Math.PI, 0);
      _quat.setFromEuler(_euler);
      const s = 0.7 + Math.random() * 0.6;
      _scale.set(s, s, s);
      _mat4.compose(_v3, _quat, _scale);
      inst.setMatrixAt(idx, _mat4);
      col.setHSL(0.24 + (Math.random() - 0.5) * 0.04, 0.25, 0.62 + Math.random() * 0.16);
      inst.setColorAt(idx, col);
      idx++;
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.grassMesh = inst;
    this.scene.add(inst);
  }

  private buildUnderwaterLife() {
    // Corals & glowing collectible pearls inside the crystal lake!
    const coralColors = ['#ff6b78', '#f5a142', '#42d9c8', '#b876ff'];
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const r = 4 + (i % 5) * 3.8;
      const x = LANDMARKS.lakeCenter.x + Math.cos(ang) * r;
      const z = LANDMARKS.lakeCenter.z + Math.sin(ang) * r;
      const y = groundHeightAt(x, z);
      if (y > WATER_LEVEL - 1.2) continue;
      const coral = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 1.1 + (i % 3) * 0.4, 5),
        new THREE.MeshStandardMaterial({ color: coralColors[i % coralColors.length], roughness: 0.7 }),
      );
      coral.position.set(x, y + 0.45, z);
      this.scene.add(coral);
    }

    // Underwater glowing pearls
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const x = LANDMARKS.lakeCenter.x + Math.cos(ang) * 9.5;
      const z = LANDMARKS.lakeCenter.z + Math.sin(ang) * 9.5;
      const y = groundHeightAt(x, z) + 0.35;
      const pearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#e6fbff', emissive: '#6ce8ff', emissiveIntensity: 1.5, roughness: 0.1 }),
      );
      pearl.position.set(x, y, z);
      this.scene.add(pearl);
      this.pearls.push({ id: `pearl_${i}`, mesh: pearl, x, y, z, collected: false });
    }

    // Swimming fish schools
    const fishMat = new THREE.MeshStandardMaterial({ color: '#ff9642', roughness: 0.35 });
    const tailMat = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.4 });
    for (let i = 0; i < 14; i++) {
      const fg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.6), fishMat);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.28), tailMat);
      tail.position.z = -0.38;
      fg.add(body, tail);
      this.scene.add(fg);
      this.fish.push({
        mesh: fg,
        ang: (i / 14) * Math.PI * 2,
        radius: 5 + (i % 5) * 3.1,
        depth: 0.9 + (i % 4) * 0.75,
        speed: 0.32 + (i % 3) * 0.14,
      });
    }

    // Flying birds circling overhead
    const birdMat = new THREE.MeshBasicMaterial({ color: '#273138', side: THREE.DoubleSide });
    for (let i = 0; i < 9; i++) {
      const bg = new THREE.Group();
      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.05, 0.28), birdMat);
      wL.position.x = -0.38;
      const wR = wL.clone();
      wR.position.x = 0.38;
      bg.add(wL, wR);
      this.scene.add(bg);
      this.birds.push({
        mesh: bg,
        ang: (i / 9) * Math.PI * 2,
        radius: 26 + (i % 4) * 16,
        height: 24 + (i % 5) * 5,
        speed: 0.18 + (i % 3) * 0.06,
      });
    }
  }

  private buildWildlifeAndVehicles() {
    // 2 Rideable Horses near the village meadow
    const horseSpawns = [
      { id: 'horse_1', x: 6, z: 16 },
      { id: 'horse_2', x: -18, z: 24 },
    ];
    for (const hs of horseSpawns) {
      const mesh = createHorseMesh(this.tex);
      const y = groundHeightAt(hs.x, hs.z);
      mesh.position.set(hs.x, y, hs.z);
      this.scene.add(mesh);
      this.horses.push({ id: hs.id, x: hs.x, y, z: hs.z, yaw: 0.8, speed: 0, stamina: 100, mesh });
    }

    // 2 Wooden Boats moored near the dock
    const boatSpawns = [
      { id: 'boat_1', x: LANDMARKS.dock.x + 12, z: LANDMARKS.dock.z + 3.2 },
      { id: 'boat_2', x: LANDMARKS.lakeCenter.x - 10, z: LANDMARKS.lakeCenter.z - 6 },
    ];
    for (const bs of boatSpawns) {
      const mesh = createBoatMesh(this.tex);
      mesh.position.set(bs.x, WATER_LEVEL, bs.z);
      this.scene.add(mesh);
      this.boats.push({ id: bs.id, x: bs.x, y: WATER_LEVEL, z: bs.z, yaw: 1.5, speed: 0, mesh });
    }

    // Living ecosystem animals (Deer, Wolves, Bears, Rabbits)
    const specs: Array<{ kind: 'deer' | 'wolf' | 'bear' | 'rabbit'; x: number; z: number; hp: number; speed: number }> = [
      { kind: 'deer', x: -24, z: 6, hp: 50, speed: 4.5 },
      { kind: 'deer', x: -32, z: 14, hp: 50, speed: 4.5 },
      { kind: 'deer', x: 46, z: -12, hp: 50, speed: 4.5 },
      { kind: 'rabbit', x: 2, z: 28, hp: 20, speed: 5.2 },
      { kind: 'rabbit', x: -16, z: 32, hp: 20, speed: 5.2 },
      { kind: 'wolf', x: -48, z: -12, hp: 75, speed: 5.8 },
      { kind: 'wolf', x: 52, z: -38, hp: 75, speed: 5.8 },
      { kind: 'wolf', x: 64, z: 18, hp: 75, speed: 5.8 },
      { kind: 'bear', x: -62, z: -32, hp: 140, speed: 3.9 },
      { kind: 'bear', x: 42, z: -64, hp: 140, speed: 3.9 },
    ];
    specs.forEach((s, i) => {
      const mesh = createAnimalMesh(s.kind);
      const y = groundHeightAt(s.x, s.z);
      mesh.position.set(s.x, y, s.z);
      this.scene.add(mesh);
      this.wildlife.push({
        id: `ani_${i}`,
        kind: s.kind,
        x: s.x,
        y,
        z: s.z,
        yaw: Math.random() * Math.PI * 2,
        homeX: s.x,
        homeZ: s.z,
        targetX: s.x,
        targetZ: s.z,
        hp: s.hp,
        speed: s.speed,
        timer: 2 + Math.random() * 4,
        attackCd: 0,
        windup: 0,
        mesh,
      });
    });
  }

  private syncAllWorldObjects() {
    for (const s of this.network.state.structures) this.upsertStructure(s);
    for (const fp of this.network.state.farmPlots) this.upsertFarmPlot(fp);
    for (const op of this.network.state.outposts) this.upsertOutpost(op);
    for (const pl of this.network.state.players) {
      if (pl.id !== this.network.state.playerId) this.upsertRemotePlayer(pl);
    }
    this.syncPetMesh();
  }

  private upsertStructure(s: WorldStructure) {
    const existing = this.structureMeshes.get(s.id);
    if (existing) {
      this.scene.remove(existing.mesh);
      this.structureMeshes.delete(s.id);
    }
    const mesh = createStructureMesh(s.type, s.tier, this.tex, s.lightOn ?? true, s.doorOpen ?? false);
    const y = s.y > 0.2 ? s.y : groundHeightAt(s.x, s.z);
    mesh.position.set(s.x, y, s.z);
    mesh.rotation.y = s.rotY;
    this.scene.add(mesh);
    this.structureMeshes.set(s.id, { mesh, data: s });
  }

  private upsertFarmPlot(p: FarmPlotState) {
    const existing = this.farmMeshes.get(p.id);
    if (existing) {
      this.scene.remove(existing.mesh);
    }
    const mesh = createFarmPlotMesh(p.crop, p.stage, p.waterLevel, this.tex);
    const y = p.y > 0.2 ? p.y : groundHeightAt(p.x, p.z);
    mesh.position.set(p.x, y, p.z);
    this.scene.add(mesh);
    this.farmMeshes.set(p.id, { mesh, data: p });
  }

  private isOutpostAllied(o: OutpostState): boolean {
    const pid = this.network.state.playerId;
    const myClanId = this.network.state.profile?.clanId ?? null;
    if (o.ownerId && o.ownerId === pid) return true;
    if (myClanId && o.clanId && myClanId === o.clanId) return true;
    return false;
  }

  private upsertOutpost(o: OutpostState) {
    const existing = this.outpostMeshes.get(o.id);
    if (existing) {
      this.scene.remove(existing.mesh);
    }
    const mesh = createOutpostMesh(o.name, o.ownerName, this.tex, o.hp, o.maxHp);
    const y = groundHeightAt(o.x, o.z);
    mesh.position.set(o.x, y, o.z);
    this.scene.add(mesh);
    this.outpostMeshes.set(o.id, { mesh, data: o });
  }

  private upsertRemotePlayer(p: PlayerState) {
    if (p.id === this.network.state.playerId) return;
    const existing = this.remoteRigs.get(p.id);
    if (existing) {
      existing.targetPos.set(p.x, p.y, p.z);
      existing.targetYaw = p.yaw;
      existing.anim = p.anim;
      if (existing.rig.voiceSprite) {
        existing.rig.voiceSprite.visible = p.speaking;
      }
      if (existing.lastName !== p.name) {
        if (existing.rig.nameSprite) existing.rig.root.remove(existing.rig.nameSprite);
        const sp = createNameSprite(p.name, p.clanTag ? `[${p.clanTag}] ${p.id}` : p.id, '#d4fff0');
        existing.rig.nameSprite = sp;
        existing.rig.root.add(sp);
        existing.lastName = p.name;
      }
      return;
    }
    const rig = createCharacterRig(p.color || '#3ea1d6', this.tex, false);
    const nameSp = createNameSprite(p.name, p.clanTag ? `[${p.clanTag}] ${p.id}` : p.id, '#d4fff0');
    const voiceSp = createVoiceSprite();
    voiceSp.visible = p.speaking;
    rig.nameSprite = nameSp;
    rig.voiceSprite = voiceSp;
    rig.root.add(nameSp, voiceSp);
    rig.root.position.set(p.x, p.y, p.z);
    this.scene.add(rig.root);
    this.remoteRigs.set(p.id, {
      rig,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetYaw: p.yaw,
      anim: p.anim,
      lastName: p.name,
    });
  }

  private syncPetMesh() {
    const profile = this.network.state.profile;
    const want = profile?.petType ?? null;
    if (!want) {
      if (this.petMesh) {
        this.scene.remove(this.petMesh);
        this.petMesh = null;
        this.petKind = null;
      }
      return;
    }
    if (this.petKind === want) return;
    if (this.petMesh) this.scene.remove(this.petMesh);
    const mesh = createAnimalMesh(want);
    const badge = createNameSprite(profile?.petName || 'Do\'st', undefined, '#ffe89c');
    badge.position.y = 2.0;
    badge.scale.set(1.6, 0.45, 1);
    mesh.add(badge);
    this.petPos.set(this.pPos.x + 2, this.pPos.y, this.pPos.z + 2);
    mesh.position.copy(this.petPos);
    this.scene.add(mesh);
    this.petMesh = mesh;
    this.petKind = want;
  }

  private handleServerEvent(msg: ServerToClientMsg) {
    switch (msg.type) {
      case 'welcome':
        this.syncAllWorldObjects();
        for (const dep of msg.depletions) {
          const r = this.resources.find((x) => x.id === dep.id);
          if (r) {
            r.depleted = true;
            r.mesh.visible = false;
          }
        }
        break;
      case 'player:join':
      case 'player:update':
        this.upsertRemotePlayer(msg.player);
        break;
      case 'player:leave': {
        const rr = this.remoteRigs.get(msg.playerId);
        if (rr) {
          this.scene.remove(rr.rig.root);
          this.remoteRigs.delete(msg.playerId);
        }
        break;
      }
      case 'structure:add':
      case 'structure:update':
        this.upsertStructure(msg.structure);
        break;
      case 'structure:remove': {
        const ex = this.structureMeshes.get(msg.id);
        if (ex) {
          this.scene.remove(ex.mesh);
          this.structureMeshes.delete(msg.id);
        }
        break;
      }
      case 'farm:update':
        this.upsertFarmPlot(msg.plot);
        break;
      case 'outpost:update':
        this.upsertOutpost(msg.outpost);
        break;
      case 'resource:deplete': {
        const r = this.resources.find((x) => x.id === msg.depletion.id);
        if (r) {
          r.depleted = true;
          r.mesh.visible = false;
        }
        break;
      }
      case 'resource:respawn': {
        const r = this.resources.find((x) => x.id === msg.id);
        if (r) {
          r.depleted = false;
          r.hp = r.maxHp;
          r.mesh.visible = true;
        }
        break;
      }
      case 'profile:sync': {
        if ((this.network.state.profile?.inventory.lantern ?? 0) <= 0 && this.lanternOn) {
          this.lanternOn = false;
          this.playerRig.lanternMesh.visible = false;
          this.playerRig.lanternLight.intensity = 0;
        }
        const prevMax = this.maxHp;
        const stats = computePlayerStats(this.network.state.profile);
        this.maxHp = stats.maxHp;
        if (this.maxHp > prevMax) {
          this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
        } else if (this.hp > this.maxHp) {
          this.hp = this.maxHp;
        }
        this.syncPetMesh();
        break;
      }
      case 'notice':
        this.showToast(msg.text);
        break;
    }
  }

  // Public API called by React controls
  public setPhase(phase: GamePhase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase === 'playing') {
      this.audio.unlock();
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    }
  }

  public setSettings(next: GameSettings) {
    this.settings = { ...next };
    this.audio.setMuted(next.muted);
    this.network.setVoiceVolume(next.voiceVolume);
    if (next.quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.sunLight.castShadow = false;
      this.fog.density = 0.0052;
    } else if (next.quality === 'medium') {
      this.renderer.setPixelRatio(isSoftwareGl ? 1 : 1.25);
      this.sunLight.castShadow = !isSoftwareGl;
      this.fog.density = 0.0042;
    } else if (next.quality === 'high') {
      this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75));
      this.sunLight.castShadow = !isSoftwareGl;
      this.fog.density = 0.0036;
    } else {
      this.renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      this.sunLight.castShadow = !isSoftwareGl;
      this.fog.density = 0.0029;
    }
    this.handleResize();
  }

  public setPhotoSettings(ps: PhotoSettings) {
    this.photoSettings = { ...ps };
    this.camera.fov = ps.fov;
    this.camera.updateProjectionMatrix();
    this.renderer.toneMappingExposure = ps.exposure;
    this.renderer.domElement.style.filter = ps.active
      ? `contrast(${ps.contrast}) saturate(${ps.saturation})`
      : '';
  }

  public captureScreenshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public startRecording(): boolean {
    try {
      const stream = this.renderer.domElement.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      this.recChunks = [];
      this.mediaRecorder = new MediaRecorder(stream, { mimeType: mime });
      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.recChunks.push(ev.data);
      };
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ultra-survival-${Date.now()}.webm`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      };
      this.mediaRecorder.start();
      return true;
    } catch {
      return false;
    }
  }

  public stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }

  public setHotbar(idx: number) {
    this.hotbarIdx = Math.max(0, Math.min(5, idx));
    this.buildMode = this.hotbarIdx === 4;
    this.playerRig.axeMesh.visible = this.hotbarIdx === 0;
    this.playerRig.pickMesh.visible = this.hotbarIdx === 1;
    this.playerRig.spearMesh.visible = this.hotbarIdx === 2;
    this.playerRig.rodMesh.visible = this.hotbarIdx === 3;
    this.updateGhostVisibility();
  }

  public toggleBuildMode(force?: boolean) {
    this.buildMode = force ?? !this.buildMode;
    if (this.buildMode) this.hotbarIdx = 4;
    this.updateGhostVisibility();
  }

  public setActiveBuildPiece(piece: BuildPieceType) {
    this.activeBuild = piece;
    this.buildMode = true;
    this.updateGhostVisibility();
  }

  public toggleLantern(force?: boolean) {
    const owns = (this.network.state.profile?.inventory.lantern ?? 0) > 0;
    if (!owns) {
      this.lanternOn = false;
      this.playerRig.lanternMesh.visible = false;
      this.playerRig.lanternLight.intensity = 0;
      this.showToast(
        this.settings.lang === 'uz'
          ? 'Avval Sumka → Yasash bo\'limidan Qo\'l chirog\'i yasang!'
          : 'Craft a Hand Lantern first in Bag → Craft!',
      );
      this.emitHud();
      return;
    }
    this.lanternOn = force ?? !this.lanternOn;
    this.playerRig.lanternMesh.visible = this.lanternOn;
    if (!this.lanternOn) this.playerRig.lanternLight.intensity = 0;
    this.audio.playPickup();
    this.showToast(
      this.lanternOn
        ? (this.settings.lang === 'uz' ? 'Qo\'l chirog\'i yoqildi' : 'Hand lantern lit')
        : (this.settings.lang === 'uz' ? 'Qo\'l chirog\'i o\'chirildi' : 'Hand lantern off'),
    );
    this.emitHud();
  }

  public upgradeStat(stat: UpgradeStat) {
    this.audio.playPickup();
    this.network.sendUpgradeStat(stat);
  }

  public rallyRaidOutpost(outpostId: string) {
    const op = this.network.state.outposts.find((o) => o.id === outpostId);
    if (!op) return;
    if (this.network.state.profile?.clanId) {
      this.network.sendChat(
        'clan',
        this.settings.lang === 'uz'
          ? `HUJUM! Barcha do'stlar "${op.name}" bazasiga yig'iling!`
          : `RAID! All players rally at "${op.name}" outpost!`,
      );
    } else {
      this.network.sendChat(
        'global',
        this.settings.lang === 'uz'
          ? `Kim "${op.name}" bazasiga birga hujum qiladi?`
          : `Who wants to team up and raid "${op.name}"?`,
      );
    }
    this.audio.playClick();
    this.showToast(
      this.settings.lang === 'uz'
        ? `Chaqiruv yuborildi: ${op.name}!`
        : `Rally sent: ${op.name}!`,
    );
  }

  public rotateBuildPreview() {
    this.buildRotY += Math.PI / 4;
  }

  public setSelectedCrop(crop: CropType) {
    this.selectedCrop = crop;
  }

  public setWeatherPreview(weather: WeatherType | null) {
    this.weatherPreview = weather;
    if (weather === 'storm') {
      this.lightningTimer = 0.6;
    }
    this.emitHud();
  }

  public placeActiveBuild() {
    if (!this.buildMode) return;
    const dist = 4.6;
    const bx = Math.round((this.pPos.x + Math.sin(this.pYaw) * dist) * 2) / 2;
    const bz = Math.round((this.pPos.z + Math.cos(this.pYaw) * dist) * 2) / 2;
    const by = groundHeightAt(bx, bz);
    this.network.sendBuild(this.activeBuild, bx, by, bz, this.buildRotY);
    this.audio.playBuild();
    this.spawnParticles(bx, by + 1.0, bz, '#d9b578', 12, 3.8);
    this.shakeTrauma = Math.max(this.shakeTrauma, 0.16);
  }

  public triggerEmote(emote: EmoteType) {
    this.emoteName = emote;
    this.emoteTimer = 3.2;
    this.audio.playClick();
  }

  public setJoystick(x: number, y: number) {
    this.joyVec.x = x;
    this.joyVec.y = y;
  }

  public setSwimVertical(dir: number) {
    this.swimVertical = dir;
  }

  public setSprintTouch(active: boolean) {
    this.sprintingTouch = active;
  }

  public toggleCrouch() {
    this.crouchToggle = !this.crouchToggle;
  }

  public triggerJump() {
    this.jumpBuffer = 0.14;
  }

  public consumeFoodItem(itemId?: string) {
    const profile = this.network.state.profile;
    if (!profile) return;
    const candidates = itemId ? [itemId] : ['cooked_meat', 'cooked_fish', 'apple', 'berry', 'carrot', 'tomato', 'water_bottle', 'medkit'];
    for (const id of candidates) {
      if ((profile.inventory[id as keyof typeof profile.inventory] ?? 0) > 0) {
        if (id === 'water_bottle') {
          this.thirst = Math.min(100, this.thirst + 42);
        } else if (id === 'medkit') {
          this.hp = Math.min(this.maxHp, this.hp + 55);
        } else {
          this.hunger = Math.min(100, this.hunger + 32);
          this.hp = Math.min(this.maxHp, this.hp + 12);
        }
        this.network.sendConsume(id as never);
        this.audio.playPickup();
        this.showToast(`+ ${id}`);
        return;
      }
    }
    this.showToast(this.settings.lang === 'uz' ? 'Ovqat qolmadi' : 'No food left');
  }

  public respawnPlayer() {
    this.pPos.set(LANDMARKS.spawn.x, walkableHeightAt(LANDMARKS.spawn.x, LANDMARKS.spawn.z), LANDMARKS.spawn.z);
    this.pVel.set(0, 0, 0);
    this.hp = this.maxHp;
    this.hunger = 95;
    this.thirst = 95;
    this.oxygen = 100;
    this.ridingHorse = null;
    this.inBoat = null;
    this.showToast(this.settings.lang === 'uz' ? 'Qishloqqa qaytdingiz' : 'Returned to village');
  }

  public triggerPrimaryAction() {
    this.audio.unlock();
    if (this.buildMode) {
      this.placeActiveBuild();
      return;
    }
    if (this.hotbarIdx === 5) {
      this.consumeFoodItem();
      return;
    }
    if (this.hotbarIdx === 3) {
      this.handleFishingAction();
      return;
    }

    const stats = computePlayerStats(this.network.state.profile);
    const dmgBonus = stats.attackDamage - 24;
    const myHitDmg = (this.hotbarIdx === 2 ? 42 : 24) + dmgBonus;

    // Swing tool/weapon with hitstop & particle juice
    this.swingTimer = 0.34;
    this.currentAnim = this.hotbarIdx === 1 ? 'mine' : this.hotbarIdx === 2 ? 'attack' : 'chop';

    // 1. Check nearby wildlife attack
    for (const w of this.wildlife) {
      if (w.hp <= 0) continue;
      if (Math.hypot(w.x - this.pPos.x, w.z - this.pPos.z) < 4.0) {
        w.hp -= myHitDmg;
        this.hitstop = 0.045;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.25);
        this.audio.playHit();
        this.spawnParticles(w.x, w.y + 0.9, w.z, '#e85d54', 12, 4.2);
        if (w.hp <= 0) {
          w.mesh.visible = false;
          this.network.sendGather('meat');
          this.showToast(this.settings.lang === 'uz' ? '+2 Go\'sht, +16 tanga, +24 XP' : '+2 Meat, +16 coins, +24 XP');
        }
        return;
      }
    }

    // 2. Check nearby Outpost raid hit (scaled with upgrades & real nearby online allies!)
    for (const o of this.network.state.outposts) {
      if (Math.hypot(o.x - this.pPos.x, o.z - this.pPos.z) < 11.2) {
        if (this.isOutpostAllied(o)) continue;
        const pid = this.network.state.playerId;
        const myClan = this.network.state.profile?.clanId ?? null;
        const nearbyAllies = this.network.state.players.filter(
          (pl) =>
            pl.id !== pid &&
            Math.hypot(pl.x - o.x, pl.z - o.z) < 22 &&
            (myClan && pl.clanTag === this.network.state.clans.find((c) => c.id === myClan)?.tag ? true : Math.hypot(pl.x - this.pPos.x, pl.z - this.pPos.z) < 16),
        ).length;
        const raidDmg = computeOutpostRaidDamage(
          this.hotbarIdx === 2 ? 50 : 30,
          stats.strengthLvl,
          0,
          nearbyAllies,
        );
        this.network.sendOutpostRaid(o.id, raidDmg);
        this.hitstop = 0.05;
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.28);
        this.audio.playHit();
        this.spawnParticles(o.x, groundHeightAt(o.x, o.z) + 3.2, o.z, '#ffb85c', 16, 4.8);
        this.showToast(
          nearbyAllies > 0
            ? `${o.name}: -${raidDmg} HP (Jamoa!)`
            : `${o.name}: -${raidDmg} HP`,
        );
        return;
      }
    }

    // 3. Check nearby tree/rock/crystal resource node
    let best: ResourceNode | null = null;
    let bestDist = 4.6;
    for (const r of this.resources) {
      if (r.depleted) continue;
      const d = Math.hypot(r.x - this.pPos.x, r.z - this.pPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = r;
      }
    }
    if (best) {
      best.hp -= 1;
      best.shakeTimer = 0.35;
      this.hitstop = 0.04;
      this.shakeTrauma = Math.max(this.shakeTrauma, 0.18);
      if (best.kind === 'tree') {
        this.audio.playChop();
        this.spawnParticles(best.x, best.y + 1.8, best.z, '#b07b48', 12, 4.5);
        this.spawnParticles(best.x, best.y + 4.4, best.z, '#4ea33c', 6, 3.0);
      } else if (best.kind === 'crystal') {
        this.audio.playMine();
        this.spawnParticles(best.x, best.y + 1.2, best.z, '#5eeeff', 14, 4.6);
      } else {
        this.audio.playMine();
        this.spawnParticles(best.x, best.y + 1.0, best.z, '#adb3b8', 10, 4.0);
      }
      if (best.hp <= 0) {
        best.depleted = true;
        best.mesh.visible = false;
        this.network.sendGather(best.kind, best.id);
        this.audio.playPickup();
        this.showToast(
          best.kind === 'tree'
            ? (this.settings.lang === 'uz' ? '+3 Yog\'och, +1 Tola, +5 tanga' : '+3 Wood, +1 Fiber, +5 coins')
            : best.kind === 'crystal'
              ? (this.settings.lang === 'uz' ? '+2 Kristal, +1 Temir, +10 tanga' : '+2 Crystal, +1 Iron, +10 coins')
              : (this.settings.lang === 'uz' ? '+3 Tosh, +4 tanga' : '+3 Stone, +4 coins'),
        );
      }
    } else {
      this.audio.playChop();
    }
  }

  public triggerInteract() {
    this.audio.unlock();
    if (this.ridingHorse) {
      this.ridingHorse = null;
      this.showToast(this.settings.lang === 'uz' ? 'Otdan tushdingiz' : 'Dismounted horse');
      return;
    }
    if (this.inBoat) {
      const bx = this.inBoat.x;
      const bz = this.inBoat.z;
      this.inBoat = null;
      this.pPos.set(bx - 1.5, Math.max(WATER_LEVEL + 0.3, groundHeightAt(bx - 1.5, bz)), bz);
      this.showToast(this.settings.lang === 'uz' ? 'Qayiqdan tushdingiz' : 'Exited boat');
      return;
    }
    const p = this.activePrompt;
    if (!p) {
      // Allow drinking if near water
      if (waterDepthAt(this.pPos.x, this.pPos.z) > 0.1 || waterDepthAt(this.pPos.x + 1.5, this.pPos.z) > 0.1) {
        this.thirst = Math.min(100, this.thirst + 38);
        this.audio.playSplash();
        this.showToast(this.settings.lang === 'uz' ? 'Suv ichdingiz (+38)' : 'Drank river water (+38)');
      }
      return;
    }

    switch (p.actionType) {
      case 'horse': {
        const h = this.horses.find((x) => x.id === p.targetId);
        if (h) {
          this.ridingHorse = h;
          this.showToast(this.settings.lang === 'uz' ? 'Otga mindingiz!' : 'Mounted horse!');
        }
        break;
      }
      case 'boat': {
        const b = this.boats.find((x) => x.id === p.targetId);
        if (b) {
          this.inBoat = b;
          this.showToast(this.settings.lang === 'uz' ? 'Qayiqqa o\'tirdingiz!' : 'Boarded boat!');
        }
        break;
      }
      case 'farm':
        if (p.targetId) {
          this.network.sendFarmAction(p.targetId, 'plant', this.selectedCrop);
          this.audio.playBuild();
          this.showToast(this.settings.lang === 'uz' ? 'Urug\' ekildi!' : 'Seed planted!');
        }
        break;
      case 'harvest':
        if (p.targetId) {
          this.network.sendFarmAction(p.targetId, 'harvest');
          this.audio.playPickup();
          this.showToast(this.settings.lang === 'uz' ? 'Hosil terildi!' : 'Crop harvested!');
        }
        break;
      case 'door':
        if (p.targetId) this.network.sendStructureAction(p.targetId, 'toggle_door');
        break;
      case 'lamp':
        if (p.targetId) this.network.sendStructureAction(p.targetId, 'toggle_lamp');
        break;
      case 'sleep':
        this.hp = Math.min(this.maxHp, this.hp + 45);
        this.stamina = 100;
        this.showToast(this.settings.lang === 'uz' ? 'Dam oldingiz (+45 JON)' : 'Rested (+45 HP)');
        break;
      case 'pearl': {
        const pr = this.pearls.find((x) => x.id === p.targetId);
        if (pr && !pr.collected) {
          pr.collected = true;
          pr.mesh.visible = false;
          this.network.sendGather('pearl');
          this.audio.playPickup();
          this.showToast(this.settings.lang === 'uz' ? 'Suv osti marvaridi! (+1 Kristal)' : 'Underwater pearl! (+1 Crystal)');
        }
        break;
      }
      case 'fish':
        this.handleFishingAction();
        break;
      case 'raid':
        if (p.targetId) {
          this.network.sendOutpostRaid(p.targetId, 40);
          this.audio.playHit();
        }
        break;
      case 'drink':
        this.thirst = Math.min(100, this.thirst + 40);
        this.audio.playSplash();
        break;
      default:
        this.triggerPrimaryAction();
    }
  }

  public farmQuickAction(action: 'water' | 'fertilize') {
    let best: FarmPlotState | null = null;
    let dMin = 6.5;
    for (const fp of this.network.state.farmPlots) {
      const d = Math.hypot(fp.x - this.pPos.x, fp.z - this.pPos.z);
      if (d < dMin) {
        dMin = d;
        best = fp;
      }
    }
    if (best) {
      this.network.sendFarmAction(best.id, action);
      this.audio.playSplash();
      this.spawnParticles(best.x, groundHeightAt(best.x, best.z) + 0.5, best.z, action === 'water' ? '#58c9ff' : '#85c44f', 10, 2.5);
    }
  }

  private handleFishingAction() {
    if (this.fishingState === 'idle') {
      const fx = this.pPos.x + Math.sin(this.pYaw) * 6.5;
      const fz = this.pPos.z + Math.cos(this.pYaw) * 6.5;
      if (waterDepthAt(fx, fz) < 0.25) {
        this.showToast(this.settings.lang === 'uz' ? 'Suv bo\'yiga boring!' : 'Move closer to water!');
        return;
      }
      this.fishingState = 'cast';
      this.fishingTimer = 2.6 + Math.random() * 2.4;
      this.bobberMesh.position.set(fx, WATER_LEVEL + 0.05, fz);
      this.bobberMesh.visible = true;
      this.audio.playSplash();
      this.showToast(this.settings.lang === 'uz' ? 'Qarmoq tashlandi...' : 'Line cast...');
    } else if (this.fishingState === 'bite') {
      this.fishingState = 'idle';
      this.bobberMesh.visible = false;
      this.network.sendGather('fish');
      this.audio.playPickup();
      this.showToast(this.settings.lang === 'uz' ? 'Baliq tutildi! (+15 tanga)' : 'Fish caught! (+15 coins)');
    } else {
      this.fishingState = 'idle';
      this.bobberMesh.visible = false;
    }
  }

  private updateGhostVisibility() {
    if (!this.buildMode) {
      if (this.ghostMesh) this.ghostMesh.visible = false;
      return;
    }
    if (!this.ghostMesh || this.ghostType !== this.activeBuild) {
      if (this.ghostMesh) this.scene.remove(this.ghostMesh);
      const gm = createStructureMesh(this.activeBuild, 1, this.tex, true, false);
      gm.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.material = new THREE.MeshBasicMaterial({
            color: '#4de896',
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          });
        }
      });
      this.ghostMesh = gm;
      this.ghostType = this.activeBuild;
      this.scene.add(gm);
    }
    this.ghostMesh.visible = true;
  }

  private showToast(text: string) {
    this.toastText = text;
    this.toastTimer = 2.6;
  }

  private spawnParticles(x: number, y: number, z: number, hexColor: string, count: number, speed: number) {
    const col = new THREE.Color(hexColor);
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particlePool[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.6;
        p.y = y + (Math.random() - 0.5) * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.6;
        p.vx = (Math.random() - 0.5) * speed;
        p.vy = 1.6 + Math.random() * speed * 0.7;
        p.vz = (Math.random() - 0.5) * speed;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.45;
        p.size = 0.65 + Math.random() * 0.9;
        p.color.copy(col);
        spawned++;
      }
    }
  }

  private spawnFootprint(x: number, y: number, z: number, yaw: number, isSnow: boolean) {
    const fp = new THREE.Mesh(
      new THREE.PlaneGeometry(0.45, 0.7),
      new THREE.MeshBasicMaterial({
        map: this.tex.footprintTex,
        transparent: true,
        opacity: isSnow ? 0.55 : 0.36,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    fp.rotation.x = -Math.PI / 2;
    fp.rotation.z = -yaw;
    fp.position.set(x, y + 0.04, z);
    this.scene.add(fp);
    this.footprints.push({ mesh: fp, age: 0, maxAge: isSnow ? 16 : 9 });
    if (this.footprints.length > 48) {
      const old = this.footprints.shift();
      if (old) this.scene.remove(old.mesh);
    }
  }

  private bindEvents() {
    const dom = this.renderer.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      this.keys.add(code);
      if (this.phase !== 'playing') return;
      if (code === 'Space') this.jumpBuffer = 0.14;
      if (code === 'KeyF') this.triggerPrimaryAction();
      if (code === 'KeyE') this.triggerInteract();
      if (code === 'KeyB') this.toggleBuildMode();
      if (code === 'KeyR' && this.buildMode) this.rotateBuildPreview();
      if (code === 'KeyC') this.toggleCrouch();
      if (code === 'KeyL') this.toggleLantern();
      if (code.startsWith('Digit')) {
        const n = Number(code.replace('Digit', ''));
        if (n >= 1 && n <= 6) this.setHotbar(n - 1);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    const onBlur = () => {
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
      this.draggingLook = false;
      this.lookPointerId = null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing') return;
      this.audio.unlock();
      if (this.lookPointerId !== null) return;
      this.draggingLook = true;
      this.lookPointerId = e.pointerId;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.draggingLook || e.pointerId !== this.lookPointerId) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      const sens = 0.0052 * this.settings.sensitivity;
      this.camYaw -= dx * sens;
      this.camPitch = Math.max(-0.45, Math.min(1.15, this.camPitch + dy * sens));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === this.lookPointerId) {
        this.draggingLook = false;
        this.lookPointerId = null;
      }
    };
    const onWheel = (e: WheelEvent) => {
      this.camDist = Math.max(4.2, Math.min(18, this.camDist + e.deltaY * 0.008));
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    this.unbindEvents = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }
  private unbindEvents: () => void = () => {};

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt || 0.016, 0.05);
    this.elapsed += dt;

    // FPS tracking
    this.fpsSamples++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.7) {
      this.lastFps = Math.round(this.fpsSamples / this.fpsTimer);
      this.fpsSamples = 0;
      this.fpsTimer = 0;
    }

    if (this.hitstop > 0) {
      this.hitstop -= dt;
    } else if (this.phase === 'playing') {
      this.updateSimulation(dt);
    }

    this.updateAtmosphere(dt);
    this.updateEntities(dt);
    this.updateParticlesAndWeather(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    if (this.phase === 'playing') {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.14) {
        this.hudSyncTimer = 0;
        this.emitHud();
      }
    }

    if (isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private updateAtmosphere(dt: number) {
    const meta = this.network.state.meta;
    if (meta.season !== this.prevSeason) {
      this.prevSeason = meta.season;
      this.recolorTerrain(this.terrainGeo, meta.season);
    }

    // Dynamic Day / Night solar arc
    const t = meta.worldTimeHours;
    const sunAngle = ((t - 6) / 12) * Math.PI;
    const elev = Math.sin(sunAngle);
    const sx = Math.cos(sunAngle) * 0.72;
    const sy = Math.max(-0.2, elev * 0.92);
    const sz = 0.45;
    _v3.set(sx, sy, sz).normalize();

    this.sunLight.position.set(this.pPos.x + _v3.x * 95, this.pPos.y + Math.max(25, _v3.y * 95), this.pPos.z + _v3.z * 95);
    this.sunLight.target.position.copy(this.pPos);

    const isNight = elev < -0.05;
    const isSunset = elev >= -0.05 && elev < 0.25;
    const activeWeather = this.weatherPreview ?? meta.weather;
    const activeWind =
      activeWeather === 'storm'
        ? 0.95
        : activeWeather === 'rain'
          ? 0.65
          : activeWeather === 'snow'
            ? 0.48
            : activeWeather === 'fog'
              ? 0.16
              : this.weatherPreview
                ? 0.28
                : meta.windIntensity;
    const isRain = activeWeather === 'rain' || activeWeather === 'storm';
    const isStorm = activeWeather === 'storm';
    const isFog = activeWeather === 'fog';
    const isSnowWeather = activeWeather === 'snow';
    const isCloudy = activeWeather === 'cloudy';

    const topCol = isNight
      ? '#0a162b'
      : isStorm
        ? '#202e3a'
        : isFog
          ? '#b8c8d4'
          : isSnowWeather
            ? '#476582'
            : isRain
              ? '#344b5e'
              : isCloudy
                ? '#466a8f'
                : isSunset
                  ? '#254a80'
                  : meta.season === 'winter'
                    ? '#3a6a9c'
                    : '#1962b8';
    const horCol = isNight
      ? '#15243b'
      : isStorm
        ? '#455766'
        : isFog
          ? '#cfdbe3'
          : isSnowWeather
            ? '#c8d8e6'
            : isRain
              ? '#647987'
              : isCloudy
                ? '#9ab0c2'
                : isSunset
                  ? '#e39162'
                  : meta.season === 'winter'
                    ? '#adc3d4'
                    : '#96c4e6';
    const sunCol = isNight ? '#90b4fa' : isSunset ? '#ffad66' : isStorm || isFog ? '#dce6ed' : '#ffeec7';

    this.skyMat.uniforms.uTopColor.value.set(topCol);
    this.skyMat.uniforms.uHorizonColor.value.set(horCol);
    this.skyMat.uniforms.uSunDir.value.copy(_v3);
    this.skyMat.uniforms.uSunColor.value.set(sunCol);

    this.sunLight.color.set(sunCol);
    // Darken cave atmosphere slightly so the craftable hand lantern shines dramatically!
    const inCave = isNearCave(this.pPos.x, this.pPos.z);
    this.sunLight.intensity = isNight
      ? 0.36
      : inCave
        ? 0.55
        : isStorm
          ? 0.9
          : isFog
            ? 1.5
            : isRain
              ? 1.1
              : isSnowWeather
                ? 1.5
                : isCloudy
                  ? 1.45
                  : isSunset
                    ? 1.7
                    : 2.1;
    this.hemiLight.intensity = isNight ? 0.22 : inCave ? 0.26 : isFog ? 0.9 : isStorm ? 0.42 : isRain ? 0.5 : 0.56;

    // Warm flickering hand-held lantern light & drifting embers
    const ownsLantern = (this.network.state.profile?.inventory.lantern ?? 0) > 0;
    const lanternLit = this.lanternOn && ownsLantern;
    this.playerRig.lanternMesh.visible = lanternLit;
    if (lanternLit) {
      const flicker = 1 + Math.sin(this.elapsed * 13.7) * 0.08 + Math.sin(this.elapsed * 23.1) * 0.05;
      const boost = isNight || inCave ? 5.6 : 2.6;
      this.playerRig.lanternLight.intensity = boost * flicker;
      this.playerRig.lanternGlassMat.emissiveIntensity = 2.6 * flicker;
      this.lanternEmberTimer += dt;
      if (this.lanternEmberTimer > 0.22) {
        this.lanternEmberTimer = 0;
        const lx = this.pPos.x - Math.cos(this.pYaw) * 0.45 + Math.sin(this.pYaw) * 0.45;
        const lz = this.pPos.z + Math.sin(this.pYaw) * 0.45 + Math.cos(this.pYaw) * 0.45;
        this.spawnParticles(lx, this.pPos.y + 1.15, lz, '#ffb84d', 1, 0.45);
      }
    } else {
      this.playerRig.lanternLight.intensity = 0;
    }

    // Underwater fog shift when camera dips under surface!
    const underwater = this.camera.position.y < WATER_LEVEL - 0.15 && waterDepthAt(this.camera.position.x, this.camera.position.z) > 0.2;
    if (underwater) {
      this.fog.color.set('#0e6b85');
      this.fog.density = 0.065;
      this.scene.background = new THREE.Color('#0e6b85');
    } else if (inCave && !isNight) {
      this.fog.color.set('#142029');
      this.fog.density = 0.022;
      this.scene.background = new THREE.Color('#142029');
    } else {
      this.fog.color.set(horCol);
      this.fog.density = isFog ? 0.017 : isStorm ? 0.0095 : isSnowWeather ? 0.0075 : isRain ? 0.0068 : isCloudy ? 0.0044 : 0.0030;
      this.scene.background = new THREE.Color(horCol);
    }

    // Thunder lightning flash during storms
    if (isStorm) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7 + Math.random() * 9;
        this.sunLight.intensity = 4.4;
        this.audio.playThunder();
      }
    }

    // Water shader uniforms
    this.waterMat.uniforms.uTime.value = this.elapsed;
    this.waterMat.uniforms.uSunDir.value.copy(_v3);
    this.waterMat.uniforms.uSunColor.value.set(sunCol);
    this.waterMat.uniforms.uSkyColor.value.set(topCol);
    this.waterMat.uniforms.uFogColor.value.set(horCol);
    this.waterMat.uniforms.uFogDensity.value = this.fog.density;
    this.waterMat.uniforms.uRain.value = isRain ? 1.0 : 0.0;
    this.waterMat.uniforms.uFrozen.value = meta.season === 'winter' && !isRain ? 0.88 : 0.0;
    this.waterMat.uniforms.uPlayerPos.value.copy(this.pPos);
    this.playerRipple = Math.max(0, this.playerRipple - dt * 0.65);
    this.waterMat.uniforms.uPlayerRipple.value = this.playerRipple;

    this.waterfallMat.uniforms.uTime.value = this.elapsed;
    this.waterfallMat.uniforms.uFogColor.value.set(horCol);

    // Drift clouds gently with wind
    this.cloudGroup.rotation.y += dt * (0.004 + activeWind * 0.012);

    // Subtle river/waterfall + rain spatial audio ambience
    const wfDist = Math.hypot(this.pPos.x - LANDMARKS.waterfall.x, this.pPos.z - LANDMARKS.waterfall.z);
    const rvDist = Math.abs(this.pPos.x - riverCenterX(this.pPos.z));
    const waterProx = Math.max(0, 1 - Math.min(wfDist * 0.6, rvDist) / 36);
    this.audio.updateAmbience(waterProx, isStorm ? 0.95 : isRain ? 0.8 : 0);
  }

  private updateSimulation(dt: number) {
    // Survival decay (gentle so players enjoy exploring!)
    this.hunger = Math.max(0, this.hunger - dt * 0.14);
    this.thirst = Math.max(0, this.thirst - dt * 0.18);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    // Gather movement input
    let inX = this.joyVec.x;
    let inZ = -this.joyVec.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    const mag = Math.hypot(inX, inZ);
    if (mag > 1) {
      inX /= mag;
      inZ /= mag;
    }

    const forwardX = Math.sin(this.camYaw);
    const forwardZ = Math.cos(this.camYaw);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const moveX = forwardX * inZ + rightX * inX;
    const moveZ = forwardZ * inZ + rightZ * inX;

    const moving = Math.hypot(moveX, moveZ) > 0.08;
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.sprintingTouch) && this.stamina > 8 && moving;
    if (sprinting) this.stamina = Math.max(0, this.stamina - dt * 16);
    else this.stamina = Math.min(100, this.stamina + dt * 12);

    // Handle Boat steering
    if (this.inBoat) {
      this.inBoat.yaw -= inX * dt * 2.1;
      const targetSpd = inZ * 10.5;
      this.inBoat.speed = THREE.MathUtils.damp(this.inBoat.speed, targetSpd, 3.0, dt);
      const nextX = this.inBoat.x + Math.sin(this.inBoat.yaw) * this.inBoat.speed * dt;
      const nextZ = this.inBoat.z + Math.cos(this.inBoat.yaw) * this.inBoat.speed * dt;
      if (waterDepthAt(nextX, nextZ) > 0.45) {
        this.inBoat.x = nextX;
        this.inBoat.z = nextZ;
      } else {
        this.inBoat.speed *= 0.2;
      }
      this.inBoat.y = WATER_LEVEL + Math.sin(this.elapsed * 2.5) * 0.08;
      this.inBoat.mesh.position.set(this.inBoat.x, this.inBoat.y, this.inBoat.z);
      this.inBoat.mesh.rotation.y = this.inBoat.yaw;
      this.pPos.set(this.inBoat.x, this.inBoat.y + 0.45, this.inBoat.z);
      this.pYaw = this.inBoat.yaw;
      this.currentAnim = 'boat';
      if (Math.abs(this.inBoat.speed) > 1.5) {
        this.playerRipple = 0.85;
        this.spawnParticles(this.inBoat.x - Math.sin(this.inBoat.yaw) * 2.0, WATER_LEVEL + 0.1, this.inBoat.z - Math.cos(this.inBoat.yaw) * 2.0, '#d8f4ff', 1, 1.8);
      }
    } else if (this.ridingHorse) {
      // Horse riding physics with slope alignment & hoof audio
      const maxSpd = sprinting && this.ridingHorse.stamina > 10 ? 15.5 : 9.8;
      if (sprinting && moving) this.ridingHorse.stamina = Math.max(0, this.ridingHorse.stamina - dt * 14);
      else this.ridingHorse.stamina = Math.min(100, this.ridingHorse.stamina + dt * 12);

      if (moving) {
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - this.ridingHorse.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.ridingHorse.yaw += diff * Math.min(1, dt * 8);
      }
      const spd = moving ? maxSpd : 0;
      const clRaw = clampWorldPos(
        this.ridingHorse.x + Math.sin(this.ridingHorse.yaw) * spd * dt,
        this.ridingHorse.z + Math.cos(this.ridingHorse.yaw) * spd * dt,
      );
      const cl = this.resolveSolidCollisions(clRaw.x, clRaw.z, 0.72);
      this.ridingHorse.x = cl.x;
      this.ridingHorse.z = cl.z;
      this.ridingHorse.y = walkableHeightAt(cl.x, cl.z);
      this.ridingHorse.mesh.position.set(cl.x, this.ridingHorse.y, cl.z);
      this.ridingHorse.mesh.rotation.y = this.ridingHorse.yaw;
      this.pPos.set(cl.x, this.ridingHorse.y + 1.55, cl.z);
      this.pYaw = this.ridingHorse.yaw;
      this.currentAnim = 'ride';
      if (moving) {
        this.walkCycle += dt * (sprinting ? 14 : 9);
        this.stepDist += spd * dt;
        if (this.stepDist > 3.2) {
          this.stepDist = 0;
          this.audio.playStep('grass', true);
        }
        const legs = this.ridingHorse.mesh.userData.legs;
        legs[0].rotation.x = Math.sin(this.walkCycle) * 0.6;
        legs[3].rotation.x = Math.sin(this.walkCycle) * 0.6;
        legs[1].rotation.x = -Math.sin(this.walkCycle) * 0.6;
        legs[2].rotation.x = -Math.sin(this.walkCycle) * 0.6;
      }
    } else {
      // On foot / Swimming / Climbing movement
      const depth = waterDepthAt(this.pPos.x, this.pPos.z);
      const onWood = getSurfaceType(this.pPos.x, this.pPos.z, this.network.state.meta.season) === 'wood';
      const inWater = !onWood && depth > 0.6 && this.network.state.meta.season !== 'winter';
      const underwater = inWater && this.pPos.y < WATER_LEVEL - 1.1;
      const climbing = !inWater && isClimbableAt(this.pPos.x, this.pPos.z) && moving && this.stamina > 5;

      const moveStats = computePlayerStats(this.network.state.profile);
      const baseSpeed =
        (underwater ? 5.6 : inWater ? 6.2 : this.crouchToggle ? 3.8 : sprinting ? 10.6 : 6.9) *
        moveStats.moveSpeedMult;
      if (moving) {
        const targetYaw = Math.atan2(moveX, moveZ);
        let diff = targetYaw - this.pYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.pYaw += diff * Math.min(1, dt * 11);
        this.emoteName = null;
      }

      const flow = inWater ? riverFlowAt(this.pPos.x, this.pPos.z) : { vx: 0, vz: 0 };
      const clamped = clampWorldPos(
        this.pPos.x + (moveX * baseSpeed + flow.vx * 0.55) * dt,
        this.pPos.z + (moveZ * baseSpeed + flow.vz * 0.55) * dt,
      );
      const next = this.resolveSolidCollisions(clamped.x, clamped.z, 0.45);
      this.pPos.x = next.x;
      this.pPos.z = next.z;

      const groundY = walkableHeightAt(this.pPos.x, this.pPos.z);

      if (inWater) {
        this.grounded = false;
        this.playerRipple = Math.max(this.playerRipple, moving ? 0.72 : 0.25);
        const swimTarget = this.swimVertical !== 0
          ? this.pPos.y + this.swimVertical * 4.2 * dt
          : this.keys.has('Space')
            ? this.pPos.y + 4.5 * dt
            : this.keys.has('KeyC')
              ? this.pPos.y - 4.0 * dt
              : THREE.MathUtils.damp(this.pPos.y, WATER_LEVEL - 0.65, 2.5, dt);
        this.pPos.y = Math.max(groundY + 0.2, Math.min(WATER_LEVEL - 0.25, swimTarget));
        this.pVel.y = 0;
        if (underwater) {
          this.oxygen = Math.max(0, this.oxygen - dt * 6.5);
          if (this.oxygen <= 0) this.hp = Math.max(0, this.hp - dt * 7);
          if (Math.random() < 0.25) {
            this.spawnParticles(this.pPos.x, this.pPos.y + 1.4, this.pPos.z, '#c7f5ff', 1, 1.2);
          }
        } else {
          this.oxygen = Math.min(100, this.oxygen + dt * 28);
        }
        this.currentAnim = 'swim';
      } else {
        this.oxygen = Math.min(100, this.oxygen + dt * 32);
        if (this.grounded) this.coyoteTimer = 0.1;
        else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

        if (this.jumpBuffer > 0) this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
        if (this.jumpBuffer > 0 && this.coyoteTimer > 0) {
          this.pVel.y = 9.2;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBuffer = 0;
        }

        if (climbing) {
          this.pPos.y = THREE.MathUtils.damp(this.pPos.y, groundY, 9, dt);
          this.stamina = Math.max(0, this.stamina - dt * 9);
          this.pVel.y = 0;
          this.grounded = true;
          this.currentAnim = 'climb';
        } else {
          this.pVel.y -= 23.0 * dt;
          this.pPos.y += this.pVel.y * dt;
          if (this.pPos.y <= groundY) {
            this.pPos.y = groundY;
            this.pVel.y = 0;
            this.grounded = true;
          } else {
            this.grounded = false;
          }
        }

        if (this.swingTimer > 0) {
          this.swingTimer -= dt;
        } else if (this.emoteName && this.emoteTimer > 0) {
          this.emoteTimer -= dt;
          this.currentAnim = this.emoteName;
        } else if (!this.grounded) {
          this.currentAnim = 'jump';
        } else if (moving) {
          this.currentAnim = this.crouchToggle ? 'crouch' : sprinting ? 'sprint' : 'run';
          this.walkCycle += dt * (sprinting ? 13 : 8.5);
          this.stepDist += baseSpeed * dt;
          this.footprintTimer += dt;
          if (this.stepDist >= 2.2) {
            this.stepDist = 0;
            const surf = getSurfaceType(this.pPos.x, this.pPos.z, this.network.state.meta.season);
            this.audio.playStep(surf);
            if (surf === 'mud' || surf === 'sand' || surf === 'snow') {
              this.spawnFootprint(this.pPos.x, groundY, this.pPos.z, this.pYaw, surf === 'snow');
            }
          }
        } else {
          this.currentAnim = this.crouchToggle ? 'crouch' : 'idle';
        }
      }
    }

    // Fishing bite timer
    if (this.fishingState === 'cast') {
      this.fishingTimer -= dt;
      this.bobberMesh.position.y = WATER_LEVEL + Math.sin(this.elapsed * 4) * 0.06;
      if (this.fishingTimer <= 0) {
        this.fishingState = 'bite';
        this.bobberMesh.position.y = WATER_LEVEL - 0.16;
        this.audio.playSplash();
        this.showToast(this.settings.lang === 'uz' ? 'Baliq qarmoqni tortdi! E bosing!' : 'Bite! Press E to catch!');
      }
    }

    // Update build ghost position
    if (this.buildMode && this.ghostMesh) {
      const dist = 4.6;
      const bx = Math.round((this.pPos.x + Math.sin(this.pYaw) * dist) * 2) / 2;
      const bz = Math.round((this.pPos.z + Math.cos(this.pYaw) * dist) * 2) / 2;
      this.ghostMesh.position.set(bx, groundHeightAt(bx, bz), bz);
      this.ghostMesh.rotation.y = this.buildRotY;
    }

    // Local player rig transform & animation
    this.playerRig.root.position.copy(this.pPos);
    this.playerRig.root.rotation.y = this.pYaw;
    this.animateCharacterRig(this.playerRig, this.currentAnim, this.elapsed, this.swingTimer);

    // Sync local player to real global server (~14Hz)
    this.netSyncTimer += dt;
    if (this.netSyncTimer >= 0.07) {
      this.netSyncTimer = 0;
      this.network.sendMove(
        this.pPos.x,
        this.pPos.y,
        this.pPos.z,
        this.pYaw,
        this.currentAnim,
        Math.round(this.hp),
        this.ridingHorse?.id ?? null,
        this.inBoat?.id ?? null,
      );
    }

    this.computeContextPrompt();
  }

  private resolveSolidCollisions(x: number, z: number, radius: number): { x: number; z: number } {
    const boxes: BoxCollider[] = [];
    for (const s of this.network.state.structures) {
      if (Math.abs(s.x - x) > 6 || Math.abs(s.z - z) > 6) continue;
      boxes.push(...getStructureColliders(s));
    }
    const circles: CircleCollider[] = [];
    for (const o of this.network.state.outposts) {
      if (Math.abs(o.x - x) > 6 || Math.abs(o.z - z) > 6) continue;
      circles.push(...getOutpostColliders(o));
    }
    for (const r of this.resources) {
      if (r.depleted) continue;
      if (Math.abs(r.x - x) > 3.5 || Math.abs(r.z - z) > 3.5) continue;
      circles.push({ cx: r.x, cz: r.z, radius: r.kind === 'tree' ? 0.45 : 0.92 });
    }
    if (boxes.length === 0 && circles.length === 0) return { x, z };
    const resolved = resolveWorldCollisions(x, z, radius, boxes, circles);
    return { x: resolved.x, z: resolved.z };
  }

  private animateCharacterRig(rig: CharacterRig, anim: string, t: number, swingT: number) {
    rig.leftArm.rotation.set(0, 0, 0);
    rig.rightArm.rotation.set(0, 0, 0);
    rig.leftLeg.rotation.set(0, 0, 0);
    rig.rightLeg.rotation.set(0, 0, 0);
    rig.body.position.y = 0;
    rig.body.rotation.set(0, 0, 0);
    rig.head.rotation.set(0, 0, 0);

    const isLocalHoldingLantern = rig === this.playerRig && this.lanternOn && rig.lanternMesh.visible;
    const fishingActive = rig === this.playerRig && this.fishingState !== 'idle';

    if (anim === 'run' || anim === 'sprint' || anim === 'walk') {
      const isSprint = anim === 'sprint';
      const spd = isSprint ? 12.5 : 8.8;
      const amp = isSprint ? 0.85 : 0.58;
      const swing = Math.sin(t * spd) * amp;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.78;
      rig.rightArm.rotation.x = swing * 0.78;
      rig.body.position.y = Math.abs(Math.sin(t * spd)) * (isSprint ? 0.11 : 0.08);
      rig.body.rotation.x = isSprint ? 0.16 : 0.07;
      rig.body.rotation.y = Math.sin(t * spd) * (isSprint ? 0.09 : 0.05);
      rig.head.rotation.x = isSprint ? -0.1 : -0.03;
    } else if (anim === 'swim') {
      rig.body.rotation.x = 1.15;
      rig.body.rotation.z = Math.sin(t * 2.6) * 0.08;
      rig.leftArm.rotation.x = -Math.sin(t * 5.6) * 1.15 - 0.65;
      rig.rightArm.rotation.x = Math.sin(t * 5.6) * 1.15 - 0.65;
      rig.leftLeg.rotation.x = Math.sin(t * 9) * 0.48;
      rig.rightLeg.rotation.x = -Math.sin(t * 9) * 0.48;
    } else if (anim === 'climb') {
      rig.body.rotation.x = 0.2;
      rig.leftArm.rotation.x = -1.65 + Math.sin(t * 7.2) * 0.55;
      rig.rightArm.rotation.x = -1.65 - Math.sin(t * 7.2) * 0.55;
      rig.leftLeg.rotation.x = -Math.sin(t * 7.2) * 0.52;
      rig.rightLeg.rotation.x = Math.sin(t * 7.2) * 0.52;
    } else if (anim === 'ride' || anim === 'boat' || anim === 'sit') {
      rig.body.position.y = -0.35 + (anim === 'ride' ? Math.abs(Math.sin(t * 10)) * 0.06 : 0);
      rig.body.rotation.x = anim === 'ride' ? 0.1 : 0;
      rig.leftLeg.rotation.x = -1.2;
      rig.rightLeg.rotation.x = -1.2;
      if (anim === 'ride') {
        rig.leftArm.rotation.x = -0.65;
        rig.rightArm.rotation.x = -0.65;
      }
    } else if (anim === 'crouch') {
      rig.body.position.y = -0.28;
      rig.body.rotation.x = 0.18;
      rig.leftLeg.rotation.x = -0.45;
      rig.rightLeg.rotation.x = -0.45;
    } else if (anim === 'wave' || anim === 'greeting') {
      rig.rightArm.rotation.z = -2.4 + Math.sin(t * 10) * 0.45;
      rig.head.rotation.z = Math.sin(t * 5) * 0.08;
    } else if (anim === 'dance') {
      rig.body.position.y = Math.abs(Math.sin(t * 9)) * 0.24;
      rig.body.rotation.z = Math.sin(t * 4.5) * 0.18;
      rig.body.rotation.y = Math.sin(t * 4.5) * 0.22;
      rig.leftArm.rotation.z = 1.6 + Math.sin(t * 9) * 0.55;
      rig.rightArm.rotation.z = -1.6 - Math.sin(t * 9) * 0.55;
    } else if (anim === 'celebrate' || anim === 'laugh') {
      rig.leftArm.rotation.z = 2.6 + Math.sin(t * 8) * 0.15;
      rig.rightArm.rotation.z = -2.6 - Math.sin(t * 8) * 0.15;
      rig.body.position.y = Math.abs(Math.sin(t * 10)) * 0.2;
    } else if (anim === 'clap') {
      rig.leftArm.rotation.x = -1.1;
      rig.rightArm.rotation.x = -1.1;
      rig.leftArm.rotation.y = Math.abs(Math.sin(t * 11)) * 0.52;
      rig.rightArm.rotation.y = -Math.abs(Math.sin(t * 11)) * 0.52;
    } else if (anim === 'point' || anim === 'thumbs_up') {
      rig.rightArm.rotation.x = -1.45;
      rig.head.rotation.y = -0.15;
    } else if (anim === 'sleep') {
      rig.body.rotation.x = -Math.PI * 0.48;
      rig.body.position.y = -0.65;
    } else {
      // Natural breathing idle with subtle attentive head look
      rig.body.position.y = Math.sin(t * 2.1) * 0.03;
      rig.leftArm.rotation.z = 0.07 + Math.sin(t * 2.1) * 0.025;
      rig.rightArm.rotation.z = -0.07 - Math.sin(t * 2.1) * 0.025;
      rig.head.rotation.y = Math.sin(t * 0.9) * 0.09;
      rig.head.rotation.x = Math.sin(t * 1.4) * 0.035;
    }

    // Raised hand-held lantern pose with gentle pendulum sway
    if (isLocalHoldingLantern && anim !== 'swim' && anim !== 'sleep' && anim !== 'climb') {
      const sway = Math.sin(t * (anim === 'walk' || anim === 'run' || anim === 'sprint' ? 7.5 : 2.3)) * 0.09;
      rig.leftArm.rotation.x = -1.18 + sway;
      rig.leftArm.rotation.z = 0.14;
      rig.lanternMesh.rotation.x = 1.18 - sway * 1.4;
      rig.lanternMesh.rotation.z = Math.cos(t * 2.6) * 0.06;
    }

    // Distinct fishing rod pose while line is cast or fish is biting
    if (fishingActive && swingT <= 0) {
      const biteBob = this.fishingState === 'bite' ? Math.sin(t * 22) * 0.18 : Math.sin(t * 2.2) * 0.04;
      rig.rightArm.rotation.x = -0.95 + biteBob;
      rig.leftArm.rotation.x = isLocalHoldingLantern ? rig.leftArm.rotation.x : -0.45;
      rig.body.rotation.x = 0.08 + biteBob * 0.15;
    }

    // Dynamic chop / mine / attack swing with torso twist & follow-through
    if (swingT > 0) {
      const p = 1 - swingT / 0.34;
      if (p < 0.32) {
        const k = p / 0.32;
        rig.rightArm.rotation.x = -2.35 * k;
        rig.rightArm.rotation.z = -0.25 * k;
        rig.body.rotation.y = -0.28 * k;
        rig.body.rotation.x = -0.1 * k;
      } else {
        const k = (p - 0.32) / 0.68;
        const ease = 1 - (1 - k) * (1 - k);
        rig.rightArm.rotation.x = -2.35 + 3.45 * ease;
        rig.rightArm.rotation.z = -0.25 + 0.35 * ease;
        rig.body.rotation.y = -0.28 + 0.56 * ease;
        rig.body.rotation.x = -0.1 + 0.28 * ease;
      }
    }
  }

  private updateEntities(dt: number) {
    // Smooth remote real player interpolation
    for (const r of this.remoteRigs.values()) {
      r.rig.root.position.lerp(r.targetPos, Math.min(1, dt * 10));
      r.rig.root.rotation.y = THREE.MathUtils.damp(r.rig.root.rotation.y, r.targetYaw, 10, dt);
      this.animateCharacterRig(r.rig, r.anim, this.elapsed, 0);
    }

    // Tree shake after chop & campfire flicker
    for (const r of this.resources) {
      if (r.shakeTimer > 0) {
        r.shakeTimer = Math.max(0, r.shakeTimer - dt);
        r.mesh.rotation.z = Math.sin(this.elapsed * 42) * r.shakeTimer * 0.18;
      } else {
        r.mesh.rotation.z = Math.sin(this.elapsed * 0.8 + r.x * 0.15) * 0.015 * (0.4 + this.network.state.meta.windIntensity);
      }
    }

    // Birds circling in sky
    for (const b of this.birds) {
      b.ang += b.speed * dt;
      b.mesh.position.set(Math.cos(b.ang) * b.radius, b.height + Math.sin(this.elapsed * 1.4 + b.ang) * 1.6, Math.sin(b.ang) * b.radius);
      b.mesh.rotation.y = -b.ang;
      b.mesh.children[0].rotation.z = Math.sin(this.elapsed * 9 + b.ang) * 0.45;
      b.mesh.children[1].rotation.z = -Math.sin(this.elapsed * 9 + b.ang) * 0.45;
    }

    // Fish swimming in crystal lake
    for (const f of this.fish) {
      f.ang += f.speed * dt;
      f.mesh.position.set(
        LANDMARKS.lakeCenter.x + Math.cos(f.ang) * f.radius,
        WATER_LEVEL - f.depth,
        LANDMARKS.lakeCenter.z + Math.sin(f.ang) * f.radius,
      );
      f.mesh.rotation.y = -f.ang + Math.PI;
    }

    const pStats = computePlayerStats(this.network.state.profile);
    this.spikeDamageCd = Math.max(0, this.spikeDamageCd - dt);

    // Wildlife AI (Deer/Rabbit flee, Wolf/Bear patrol + attack with telegraph)
    for (const w of this.wildlife) {
      if (w.hp <= 0) continue;
      const distP = Math.hypot(w.x - this.pPos.x, w.z - this.pPos.z);
      w.timer -= dt;
      w.attackCd = Math.max(0, w.attackCd - dt);

      if ((w.kind === 'wolf' || w.kind === 'bear') && distP < 13 && this.phase === 'playing') {
        // Seek player gently
        const dx = this.pPos.x - w.x;
        const dz = this.pPos.z - w.z;
        const len = Math.hypot(dx, dz) || 1;
        if (distP > 2.4) {
          w.x += (dx / len) * w.speed * dt;
          w.z += (dz / len) * w.speed * dt;
          w.yaw = Math.atan2(dx, dz);
        } else if (w.attackCd <= 0) {
          w.attackCd = 1.6;
          const dmg = applyArmorReduction(w.kind === 'bear' ? 14 : 9, pStats.damageReduction);
          this.hp = Math.max(0, this.hp - dmg);
          this.shakeTrauma = Math.max(this.shakeTrauma, 0.28);
          this.audio.playHit();
          if (this.hp <= 0) this.respawnPlayer();
        }
      } else if (w.timer <= 0) {
        w.timer = 3 + Math.random() * 4;
        w.targetX = w.homeX + (Math.random() - 0.5) * 18;
        w.targetZ = w.homeZ + (Math.random() - 0.5) * 18;
      } else {
        const dx = w.targetX - w.x;
        const dz = w.targetZ - w.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.2 && waterDepthAt(w.x + dx * 0.1, w.z + dz * 0.1) < 0.1) {
          w.x += (dx / d) * w.speed * 0.42 * dt;
          w.z += (dz / d) * w.speed * 0.42 * dt;
          w.yaw = Math.atan2(dx, dz);
        }
      }
      w.y = groundHeightAt(w.x, w.z);
      w.mesh.position.set(w.x, w.y, w.z);
      w.mesh.rotation.y = w.yaw;
      const legs = w.mesh.userData.legs as THREE.Object3D[];
      if (legs) {
        const s = Math.sin(this.elapsed * 5 + w.x) * 0.35;
        legs[0].rotation.x = s;
        legs[3].rotation.x = s;
        legs[1].rotation.x = -s;
        legs[2].rotation.x = -s;
      }
    }

    // Spike Obstacle Hazard Checks (player-built hostile spikes + enemy outpost spike rings)
    if (this.phase === 'playing' && this.spikeDamageCd <= 0 && !this.inBoat) {
      let spikeHit = false;
      const pid = this.network.state.playerId;
      const myClanId = this.network.state.profile?.clanId ?? null;
      for (const s of this.network.state.structures) {
        if (s.type !== 'spikes') continue;
        if (Math.hypot(s.x - this.pPos.x, s.z - this.pPos.z) < 2.2) {
          if (isObstacleHostileTo(s.ownerId, s.clanId ?? null, pid, myClanId)) {
            spikeHit = true;
            break;
          }
        }
      }
      if (!spikeHit) {
        for (const o of this.network.state.outposts) {
          if (this.isOutpostAllied(o)) continue;
          const dx = this.pPos.x - o.x;
          const dz = this.pPos.z - o.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 7.6 && dist < 10.3) {
            const ang = Math.atan2(dz, dx);
            // Match the 4 diagonal spike clusters at PI/4 + k*PI/2
            const sector = Math.abs(Math.sin(2 * ang));
            if (sector > 0.72) {
              spikeHit = true;
              break;
            }
          }
        }
      }
      if (spikeHit) {
        this.spikeDamageCd = 0.95;
        const dmg = applyArmorReduction(8, pStats.damageReduction);
        this.hp = Math.max(0, this.hp - dmg);
        this.shakeTrauma = Math.max(this.shakeTrauma, 0.22);
        this.audio.playHit();
        this.spawnParticles(this.pPos.x, this.pPos.y + 0.8, this.pPos.z, '#ef4444', 8, 3.2);
        this.showToast(
          this.settings.lang === 'uz'
            ? `Tikanli to'siq! -${dmg} JON`
            : `Spike barricade! -${dmg} HP`,
        );
        if (this.hp <= 0) this.respawnPlayer();
      }
    }

    // Pet companion smoothly follows owner
    if (this.petMesh) {
      const targetX = this.pPos.x - Math.sin(this.pYaw) * 2.2 + Math.cos(this.pYaw) * 1.4;
      const targetZ = this.pPos.z - Math.cos(this.pYaw) * 2.2 - Math.sin(this.pYaw) * 1.4;
      this.petPos.x = THREE.MathUtils.damp(this.petPos.x, targetX, 3.5, dt);
      this.petPos.z = THREE.MathUtils.damp(this.petPos.z, targetZ, 3.5, dt);
      this.petPos.y = groundHeightAt(this.petPos.x, this.petPos.z);
      this.petMesh.position.copy(this.petPos);
      this.petMesh.lookAt(this.pPos.x, this.petPos.y, this.pPos.z);
    }

    // Animated flame flicker on campfires
    for (const s of this.structureMeshes.values()) {
      s.mesh.traverse((child) => {
        if (child.userData.flame) {
          child.scale.y = 0.85 + Math.sin(this.elapsed * 14 + s.data.x) * 0.22;
        }
      });
    }
  }

  private updateParticlesAndWeather(dt: number) {
    // Pooled burst particles
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleInst.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 10.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (1 - p.life / p.maxLife);
      _v3.set(p.x, p.y, p.z);
      _scale.set(s, s, s);
      _quat.identity();
      _mat4.compose(_v3, _quat, _scale);
      this.particleInst.setMatrixAt(i, _mat4);
      this.particleInst.setColorAt(i, p.color);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;

    // Fade footprints faster in rain
    const rainMul = this.network.state.meta.weather === 'rain' || this.network.state.meta.weather === 'storm' ? 2.5 : 1.0;
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      const f = this.footprints[i];
      f.age += dt * rainMul;
      const mat = f.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - f.age / f.maxAge) * 0.45);
      if (f.age >= f.maxAge) {
        this.scene.remove(f.mesh);
        this.footprints.splice(i, 1);
      }
    }

    // Rain / Snow / Autumn Falling Leaves
    const meta = this.network.state.meta;
    const activeWeather = this.weatherPreview ?? meta.weather;
    const activeWind =
      activeWeather === 'storm'
        ? 0.95
        : activeWeather === 'rain'
          ? 0.65
          : activeWeather === 'snow'
            ? 0.48
            : this.weatherPreview
              ? 0.25
              : meta.windIntensity;
    const isRain = activeWeather === 'rain' || activeWeather === 'storm';
    const isSnow = activeWeather === 'snow' || (!this.weatherPreview && meta.season === 'winter' && !isRain);
    const isLeaves = meta.season === 'autumn' && !isRain && !isSnow && activeWeather !== 'fog';
    this.weatherPoints.visible = isRain || isSnow || isLeaves;
    if (this.weatherPoints.visible) {
      const mat = this.weatherPoints.material as THREE.PointsMaterial;
      mat.color.set(isSnow ? '#ffffff' : isLeaves ? '#e3872e' : activeWeather === 'storm' ? '#dbeeff' : '#cbe8ff');
      mat.size = isSnow ? 0.36 : isLeaves ? 0.42 : activeWeather === 'storm' ? 0.26 : 0.22;
      const fallSpd = activeWeather === 'storm' ? 30 : isRain ? 24 : isSnow ? 5.2 : 2.8;
      for (let i = 0; i < this.weatherPositions.length; i += 3) {
        this.weatherPositions[i + 1] -= fallSpd * dt;
        this.weatherPositions[i] += (isLeaves ? Math.sin(this.elapsed + i) * 2.2 : activeWind * 5.2) * dt;
        if (this.weatherPositions[i + 1] < 0) {
          this.weatherPositions[i] = this.pPos.x + (Math.random() - 0.5) * 80;
          this.weatherPositions[i + 1] = this.pPos.y + 24 + Math.random() * 14;
          this.weatherPositions[i + 2] = this.pPos.z + (Math.random() - 0.5) * 80;
        }
      }
      (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // Subtle waterfall mist sprite bursts
    if (Math.hypot(this.pPos.x - LANDMARKS.waterfall.x, this.pPos.z - LANDMARKS.waterfall.z) < 60 && Math.random() < 0.35) {
      this.spawnParticles(
        LANDMARKS.waterfall.x + (Math.random() - 0.5) * 11,
        WATER_LEVEL + 0.6,
        LANDMARKS.waterfall.z + 3.5,
        '#eef9ff',
        1,
        1.8,
      );
    }
  }

  private updateCamera(dt: number) {
    if (this.phase === 'title') {
      // Cinematic live-world title orbit framing cabin, bridge, crystal river, waterfall & peaks!
      const ang = this.elapsed * 0.14;
      const tx = 8 + Math.sin(ang) * 38;
      const tz = 18 + Math.cos(ang) * 28;
      const ty = 17 + Math.sin(ang * 0.7) * 3.5;
      this.camera.position.set(tx, ty, tz);
      this.camera.lookAt(12, 6.2, -16);
      return;
    }

    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);
    const shake = this.shakeTrauma * this.shakeTrauma;

    const headY = this.pPos.y + (this.crouchToggle ? 1.35 : 1.85);
    if (this.settings.cameraMode === 'first' && !this.photoSettings.active) {
      this.playerRig.root.visible = false;
      this.camera.position.set(this.pPos.x, headY, this.pPos.z);
      const lookX = this.pPos.x + Math.sin(this.camYaw) * Math.cos(this.camPitch) * 10;
      const lookY = headY - Math.sin(this.camPitch) * 10;
      const lookZ = this.pPos.z + Math.cos(this.camYaw) * Math.cos(this.camPitch) * 10;
      this.camera.lookAt(lookX, lookY, lookZ);
    } else {
      this.playerRig.root.visible = true;
      const dist = this.photoSettings.active ? this.camDist * 1.35 : this.camDist;
      const desiredX = this.pPos.x - Math.sin(this.camYaw) * Math.cos(this.camPitch) * dist;
      const desiredZ = this.pPos.z - Math.cos(this.camYaw) * Math.cos(this.camPitch) * dist;
      let desiredY = headY + Math.sin(this.camPitch) * dist + 0.5;
      const groundAtCam = groundHeightAt(desiredX, desiredZ);
      if (desiredY < groundAtCam + 1.0 && waterDepthAt(this.pPos.x, this.pPos.z) < 0.8) {
        desiredY = groundAtCam + 1.0;
      }
      _v3.set(desiredX + (Math.random() - 0.5) * shake * 0.4, desiredY + (Math.random() - 0.5) * shake * 0.4, desiredZ);
      this.camera.position.lerp(_v3, Math.min(1, dt * 10));
      this.camera.lookAt(this.pPos.x, headY - 0.1, this.pPos.z);
    }
  }

  private computeContextPrompt() {
    let prompt: ContextPrompt | null = null;
    if (this.fishingState === 'bite') {
      prompt = { key: 'E', labelUz: 'Baliqni tortish!', labelEn: 'Reel in fish!', actionType: 'fish' };
    }
    if (!prompt && !this.ridingHorse) {
      for (const h of this.horses) {
        if (Math.hypot(h.x - this.pPos.x, h.z - this.pPos.z) < 3.6) {
          prompt = { key: 'E', labelUz: 'Otga minish', labelEn: 'Ride Horse', actionType: 'horse', targetId: h.id };
          break;
        }
      }
    }
    if (!prompt && !this.inBoat) {
      for (const b of this.boats) {
        if (Math.hypot(b.x - this.pPos.x, b.z - this.pPos.z) < 4.4) {
          prompt = { key: 'E', labelUz: 'Qayiqqa minish', labelEn: 'Board Boat', actionType: 'boat', targetId: b.id };
          break;
        }
      }
    }
    if (!prompt) {
      for (const pr of this.pearls) {
        if (!pr.collected && Math.hypot(pr.x - this.pPos.x, pr.z - this.pPos.z) < 3.2) {
          prompt = { key: 'E', labelUz: 'Marvarid olish', labelEn: 'Collect Pearl', actionType: 'pearl', targetId: pr.id };
          break;
        }
      }
    }
    if (!prompt) {
      for (const fp of this.network.state.farmPlots) {
        if (Math.hypot(fp.x - this.pPos.x, fp.z - this.pPos.z) < 3.4) {
          if (!fp.crop) {
            prompt = { key: 'E', labelUz: 'Urug\' ekish', labelEn: 'Plant Seed', actionType: 'farm', targetId: fp.id };
          } else if (fp.stage >= 5) {
            prompt = { key: 'E', labelUz: 'Hosilni terish', labelEn: 'Harvest Crop', actionType: 'harvest', targetId: fp.id };
          }
          break;
        }
      }
    }
    if (!prompt) {
      for (const s of this.network.state.structures) {
        if (Math.hypot(s.x - this.pPos.x, s.z - this.pPos.z) < 3.5) {
          if (s.type === 'door') {
            prompt = { key: 'E', labelUz: s.doorOpen ? 'Eshikni yopish' : 'Eshikni ochish', labelEn: s.doorOpen ? 'Close Door' : 'Open Door', actionType: 'door', targetId: s.id };
          } else if (s.type === 'lamp' || s.type === 'campfire') {
            prompt = { key: 'E', labelUz: s.lightOn ? 'Chiroqni o\'chirish' : 'Chiroqni yoqish', labelEn: s.lightOn ? 'Turn Off' : 'Turn On', actionType: 'lamp', targetId: s.id };
          } else if (s.type === 'bed') {
            prompt = { key: 'E', labelUz: 'Dam olish', labelEn: 'Rest in Bed', actionType: 'sleep', targetId: s.id };
          }
          if (prompt) break;
        }
      }
    }
    if (!prompt) {
      for (const o of this.network.state.outposts) {
        if (o.ownerId !== this.network.state.playerId && Math.hypot(o.x - this.pPos.x, o.z - this.pPos.z) < 10) {
          prompt = { key: 'F', labelUz: `Hujum: ${o.name}`, labelEn: `Raid: ${o.name}`, actionType: 'raid', targetId: o.id };
          break;
        }
      }
    }
    this.activePrompt = prompt;
  }

  private emitHud() {
    const depth = waterDepthAt(this.pPos.x, this.pPos.z);
    const onWood = getSurfaceType(this.pPos.x, this.pPos.z, this.network.state.meta.season) === 'wood';
    const inWater = !onWood && depth > 0.6 && this.network.state.meta.season !== 'winter';
    const underwater = inWater && this.pPos.y < WATER_LEVEL - 1.1;

    const hudStats = computePlayerStats(this.network.state.profile);
    this.maxHp = hudStats.maxHp;

    this.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      hunger: Math.round(this.hunger),
      thirst: Math.round(this.thirst),
      oxygen: Math.round(this.oxygen),
      inWater,
      underwater,
      climbing: this.currentAnim === 'climb',
      ridingHorse: Boolean(this.ridingHorse),
      inBoat: Boolean(this.inBoat),
      fishingState: this.fishingState,
      x: Math.round(this.pPos.x),
      y: Math.round(this.pPos.y),
      z: Math.round(this.pPos.z),
      yaw: this.pYaw,
      hotbarIdx: this.hotbarIdx,
      activeBuild: this.activeBuild,
      buildMode: this.buildMode,
      selectedCrop: this.selectedCrop,
      prompt: this.activePrompt,
      toast: this.toastText,
      fps: this.lastFps,
      pingMs: this.network.pingMs,
      connected: this.network.connected,
      inCave: isNearCave(this.pPos.x, this.pPos.z),
      nearSurface: getSurfaceType(this.pPos.x, this.pPos.z, this.network.state.meta.season),
      horseStamina: Math.round(this.ridingHorse?.stamina ?? 100),
      hasPet: Boolean(this.network.state.profile?.petType),
      hasLantern: (this.network.state.profile?.inventory.lantern ?? 0) > 0,
      lanternOn: this.lanternOn && (this.network.state.profile?.inventory.lantern ?? 0) > 0,
      onlineCount: this.network.state.serverStats.onlineCount,
      level: hudStats.level,
      xpProgress: hudStats.xpProgress,
      capturedBases: this.network.state.outposts.filter((o) => this.isOutpostAllied(o)).length,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.resizeObserver.disconnect();
    this.unsubNet();
    this.tex.dispose();
    this.renderer.dispose();
    if (this.grassMesh) {
      this.grassMesh.geometry.dispose();
    }
  }
}

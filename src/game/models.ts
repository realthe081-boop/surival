import * as THREE from 'three';
import type { BuildPieceType, CropType } from '../../server/types';
import type { ProceduralTexturePack } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  toolGroup: THREE.Group;
  axeMesh: THREE.Group;
  pickMesh: THREE.Group;
  spearMesh: THREE.Group;
  rodMesh: THREE.Group;
  lanternMesh: THREE.Group;
  lanternLight: THREE.PointLight;
  lanternGlassMat: THREE.MeshStandardMaterial;
  nameSprite?: THREE.Sprite;
  voiceSprite?: THREE.Sprite;
}

export function createNameSprite(text: string, subText?: string, color = '#ffffff'): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 68;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = 'rgba(10, 18, 16, 0.72)';
  ctx.beginPath();
  ctx.roundRect(14, 10, 228, 48, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = 'bold 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text.slice(0, 16), 128, subText ? 26 : 35);
  if (subText) {
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillStyle = '#a6e4c9';
    ctx.fillText(subText.slice(0, 18), 128, 47);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.64, 1);
  sprite.position.set(0, 2.55, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export function createVoiceSprite(): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#18b86a';
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(24, 16, 16, 22, 8);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 34, 12, 0, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(32, 46);
  ctx.lineTo(32, 52);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(0.55, 0.55, 1);
  sprite.position.set(0, 3.15, 0);
  sprite.visible = false;
  return sprite;
}

export function createCharacterRig(
  jacketColor: string,
  tex: ProceduralTexturePack,
  isGuard = false,
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: '#d8a682', roughness: 0.72, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: isGuard ? '#283d4a' : jacketColor,
    roughness: isGuard ? 0.45 : 0.78,
    metalness: isGuard ? 0.45 : 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: isGuard ? '#1f262c' : '#2f3d44', roughness: 0.85, metalness: 0.04 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.9, metalness: 0.05 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#b4bcc2', roughness: 0.25, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.barkMap, roughness: 0.82, metalness: 0.02 });

  // Torso (layered jacket + chest belt/armor + backpack)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.34), jacketMat);
  torso.position.y = 1.18;
  torso.castShadow = true;
  body.add(torso);

  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.42, 0.37),
    new THREE.MeshStandardMaterial({ color: isGuard ? '#5e6b73' : '#5e462d', roughness: isGuard ? 0.35 : 0.82, metalness: isGuard ? 0.75 : 0.05 }),
  );
  vest.position.y = 1.24;
  body.add(vest);

  // Backpack
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.52, 0.22),
    new THREE.MeshStandardMaterial({ color: isGuard ? '#6d2f2b' : '#735334', roughness: 0.88 }),
  );
  pack.position.set(0, 1.2, -0.27);
  pack.castShadow = true;
  body.add(pack);

  // Head + Hair/Helmet + Eyes
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.4), skinMat);
  skull.position.y = 0.22;
  skull.castShadow = true;
  head.add(skull);

  if (isGuard) {
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.22, 10), metalMat);
    helm.position.y = 0.39;
    head.add(helm);
    const plume = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.16, 0.32),
      new THREE.MeshStandardMaterial({ color: '#c84238', roughness: 0.8 }),
    );
    plume.position.set(0, 0.54, -0.02);
    head.add(plume);
  } else {
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.18, 0.43),
      new THREE.MeshStandardMaterial({ color: '#2b2017', roughness: 0.92 }),
    );
    hair.position.set(0, 0.38, -0.02);
    head.add(hair);
  }

  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b1d20' });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.03), eyeMat);
  eyeL.position.set(-0.1, 0.24, 0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.1;
  head.add(eyeL, eyeR);

  // Arms (pivoted at shoulder)
  const makeArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.41, 1.48, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.48, 0.2), jacketMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), skinMat);
    hand.position.y = -0.52;
    g.add(sleeve, hand);
    return g;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Guard Shield on left arm
  if (isGuard) {
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.72, 0.5),
      new THREE.MeshStandardMaterial({ color: '#395566', roughness: 0.32, metalness: 0.78 }),
    );
    shield.position.set(-0.12, -0.35, 0.18);
    leftArm.add(shield);
  }

  // Hand-held iron lantern attached to left hand (hidden until crafted & toggled on)
  const lanternMesh = new THREE.Group();
  lanternMesh.position.set(-0.04, -0.62, 0.14);
  const ironFrameMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.38, metalness: 0.85 });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: '#ffe8a8',
    emissive: '#ffaa33',
    emissiveIntensity: 2.8,
    roughness: 0.15,
    metalness: 0.05,
    transparent: true,
    opacity: 0.92,
  });
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 12), ironFrameMat);
  handle.position.y = 0.24;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.11, 6), ironFrameMat);
  cap.position.y = 0.16;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 6), lanternGlassMat);
  glass.position.y = 0.0;
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.045, 6), ironFrameMat);
  basePlate.position.y = -0.13;
  lanternMesh.add(handle, cap, glass, basePlate);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 4), ironFrameMat);
    bar.position.set(Math.cos(ang) * 0.105, 0, Math.sin(ang) * 0.105);
    lanternMesh.add(bar);
  }
  const lanternLight = new THREE.PointLight('#ffb858', 0, 26, 1.35);
  lanternLight.position.set(0, 0.04, 0.08);
  lanternMesh.add(lanternLight);
  lanternMesh.visible = false;
  leftArm.add(lanternMesh);

  // Tools attached to right hand
  const toolGroup = new THREE.Group();
  toolGroup.position.set(0, -0.52, 0.12);
  toolGroup.rotation.x = Math.PI * 0.4;
  rightArm.add(toolGroup);

  // Axe
  const axeMesh = new THREE.Group();
  const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.92, 6), woodMat);
  axeShaft.position.y = 0.32;
  const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.3), metalMat);
  axeHead.position.set(0, 0.68, 0.12);
  axeMesh.add(axeShaft, axeHead);
  toolGroup.add(axeMesh);

  // Pickaxe
  const pickMesh = new THREE.Group();
  const pickShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.92, 6), woodMat);
  pickShaft.position.y = 0.32;
  const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.52), metalMat);
  pickHead.position.set(0, 0.72, 0);
  pickMesh.add(pickShaft, pickHead);
  pickMesh.visible = false;
  toolGroup.add(pickMesh);

  // Spear
  const spearMesh = new THREE.Group();
  const spShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.85, 6), woodMat);
  spShaft.position.y = 0.52;
  const spTip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 6), metalMat);
  spTip.position.y = 1.52;
  spearMesh.add(spShaft, spTip);
  spearMesh.visible = isGuard;
  if (isGuard) axeMesh.visible = false;
  toolGroup.add(spearMesh);

  // Fishing Rod
  const rodMesh = new THREE.Group();
  const rodShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.028, 1.9, 6), woodMat);
  rodShaft.position.y = 0.75;
  rodMesh.add(rodShaft);
  rodMesh.visible = false;
  toolGroup.add(rodMesh);

  // Legs (pivoted at hip)
  const makeLeg = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 0.24), pantsMat);
    thigh.position.y = -0.32;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.34), bootMat);
    boot.position.set(0, -0.72, 0.04);
    g.add(thigh, boot);
    return g;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 16),
    new THREE.MeshBasicMaterial({ map: tex.contactShadow, transparent: true, opacity: 0.48, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    toolGroup,
    axeMesh,
    pickMesh,
    spearMesh,
    rodMesh,
    lanternMesh,
    lanternLight,
    lanternGlassMat,
  };
}

export function createTreeMesh(
  kind: 'pine' | 'oak' | 'maple' | 'apple',
  tex: ProceduralTexturePack,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: tex.barkMap,
    bumpMap: tex.barkBump,
    bumpScale: 0.18,
    roughness: 0.92,
    metalness: 0.0,
  });

  if (kind === 'pine') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 6.2, 8), trunkMat);
    trunk.position.y = 3.1;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#265c32', roughness: 0.85, flatShading: true });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: '#31733b', roughness: 0.82, flatShading: true });
    const layers = [
      { y: 3.1, r: 2.35, h: 2.8, mat: leafMat },
      { y: 4.9, r: 1.9, h: 2.6, mat: leafMat2 },
      { y: 6.5, r: 1.4, h: 2.3, mat: leafMat },
      { y: 7.9, r: 0.85, h: 1.9, mat: leafMat2 },
    ];
    for (const l of layers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(l.r, l.h, 8), l.mat);
      cone.position.y = l.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      cone.userData.foliage = true;
      g.add(cone);
    }
  } else {
    // Broadleaf Oak / Maple / Apple
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.44, 3.8, 8), trunkMat);
    trunk.position.y = 1.9;
    trunk.castShadow = true;
    g.add(trunk);

    // Branch stubs
    const branchL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.8, 6), trunkMat);
    branchL.position.set(-0.7, 3.2, 0.2);
    branchL.rotation.z = 0.72;
    const branchR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.6, 6), trunkMat);
    branchR.position.set(0.65, 3.1, -0.2);
    branchR.rotation.z = -0.68;
    g.add(branchL, branchR);

    const baseColor = kind === 'maple' ? '#d96e27' : kind === 'apple' ? '#3d8237' : '#3a7a34';
    const altColor = kind === 'maple' ? '#e89b32' : kind === 'apple' ? '#58a142' : '#4f9940';
    const matA = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.82, flatShading: true });
    const matB = new THREE.MeshStandardMaterial({ color: altColor, roughness: 0.78, flatShading: true });

    const puffs = [
      { x: 0, y: 4.9, z: 0, r: 2.0, m: matA },
      { x: -1.25, y: 4.2, z: 0.45, r: 1.35, m: matB },
      { x: 1.25, y: 4.35, z: -0.3, r: 1.4, m: matB },
      { x: 0.2, y: 5.9, z: 0.5, r: 1.25, m: matB },
      { x: -0.3, y: 4.5, z: -1.15, r: 1.3, m: matA },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(p.r, 1), p.m);
      m.position.set(p.x, p.y, p.z);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.foliage = true;
      g.add(m);
    }

    if (kind === 'apple') {
      const appleMat = new THREE.MeshStandardMaterial({ color: '#d92f29', roughness: 0.35 });
      const coords = [
        [1.1, 3.8, 0.8],
        [-1.1, 3.9, 0.9],
        [0.4, 4.1, -1.2],
        [-0.6, 5.1, 1.3],
        [1.3, 4.8, -0.5],
      ];
      for (const [ax, ay, az] of coords) {
        const a = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), appleMat);
        a.position.set(ax, ay, az);
        g.add(a);
      }
    }
  }

  g.scale.setScalar(scale);
  return g;
}

export function createHorseMesh(tex: ProceduralTexturePack): THREE.Group & { userData: { legs: THREE.Object3D[]; head: THREE.Object3D; tail: THREE.Object3D } } {
  const g = new THREE.Group() as THREE.Group & { userData: { legs: THREE.Object3D[]; head: THREE.Object3D; tail: THREE.Object3D } };
  const coatMat = new THREE.MeshStandardMaterial({ color: '#7c4c2c', roughness: 0.78 });
  const maneMat = new THREE.MeshStandardMaterial({ color: '#2a1a10', roughness: 0.92 });
  const saddleMat = new THREE.MeshStandardMaterial({ color: '#4f2f19', roughness: 0.52, metalness: 0.15 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.78, 1.95), coatMat);
  body.position.set(0, 1.38, 0);
  body.castShadow = true;
  g.add(body);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.78), saddleMat);
  saddle.position.set(0, 1.8, -0.05);
  g.add(saddle);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.85, 0.45), coatMat);
  neck.position.set(0, 1.88, 0.9);
  neck.rotation.x = 0.5;
  g.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 2.22, 1.2);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.72), coatMat);
  snout.position.set(0, -0.05, 0.2);
  const earL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 5), coatMat);
  earL.position.set(-0.12, 0.2, -0.04);
  const earR = earL.clone();
  earR.position.x = 0.12;
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.72, 0.16), maneMat);
  mane.position.set(0, -0.22, -0.18);
  mane.rotation.x = 0.45;
  head.add(snout, earL, earR, mane);
  g.add(head);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), maneMat);
  tail.position.set(0, 1.32, -1.04);
  tail.rotation.x = 0.25;
  g.add(tail);

  const legs: THREE.Object3D[] = [];
  const legPos: Array<[number, number]> = [
    [-0.28, 0.7],
    [0.28, 0.7],
    [-0.28, -0.7],
    [0.28, -0.7],
  ];
  for (const [lx, lz] of legPos) {
    const leg = new THREE.Group();
    leg.position.set(lx, 1.05, lz);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, 0.2), coatMat);
    shin.position.y = -0.48;
    shin.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.22), maneMat);
    hoof.position.y = -0.98;
    leg.add(shin, hoof);
    g.add(leg);
    legs.push(leg);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 16),
    new THREE.MeshBasicMaterial({ map: tex.contactShadow, transparent: true, opacity: 0.42, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  g.userData = { legs, head, tail };
  return g;
}

export function createAnimalMesh(kind: 'deer' | 'wolf' | 'bear' | 'rabbit' | 'dog' | 'cat'): THREE.Group {
  const g = new THREE.Group();
  const colors = {
    deer: '#9e724a',
    wolf: '#6e7378',
    bear: '#473022',
    rabbit: '#d6d2cb',
    dog: '#b57b3c',
    cat: '#cf8c55',
  };
  const scale = {
    deer: 1.0,
    wolf: 0.72,
    bear: 1.25,
    rabbit: 0.36,
    dog: 0.56,
    cat: 0.44,
  }[kind];

  const mat = new THREE.MeshStandardMaterial({ color: colors[kind], roughness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#241c17', roughness: 0.9 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.56, 1.25), mat);
  body.position.y = 0.88;
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.46), mat);
  head.position.set(0, 1.18, 0.78);
  g.add(head);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.16), darkMat);
  nose.position.set(0, 1.12, 1.04);
  g.add(nose);

  if (kind === 'deer') {
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#d6c8b2', roughness: 0.75 });
    const aL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.55, 5), antlerMat);
    aL.position.set(-0.18, 1.56, 0.72);
    aL.rotation.z = 0.38;
    const aR = aL.clone();
    aR.position.x = 0.18;
    aR.rotation.z = -0.38;
    g.add(aL, aR);
  }
  if (kind === 'rabbit') {
    const eL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.1), mat);
    eL.position.set(-0.12, 1.52, 0.72);
    const eR = eL.clone();
    eR.position.x = 0.12;
    g.add(eL, eR);
  }

  const legOffsets: Array<[number, number]> = [
    [-0.22, 0.45],
    [0.22, 0.45],
    [-0.22, -0.45],
    [0.22, -0.45],
  ];
  const legs: THREE.Object3D[] = [];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.62, 0.15), mat);
    leg.position.set(lx, 0.31, lz);
    leg.castShadow = true;
    g.add(leg);
    legs.push(leg);
  }

  g.scale.setScalar(scale);
  g.userData.legs = legs;
  return g;
}

export function createBoatMesh(tex: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    map: tex.plankMap,
    bumpMap: tex.plankBump,
    bumpScale: 0.1,
    roughness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#452b18', roughness: 0.62 });

  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 3.8), hullMat);
  floor.position.y = 0.15;
  floor.castShadow = true;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 3.9), hullMat);
  sideL.position.set(-0.92, 0.44, 0);
  sideL.castShadow = true;
  const sideR = sideL.clone();
  sideR.position.x = 0.92;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.35, 4), hullMat);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1.25, 1.0, 0.52);
  bow.position.set(0, 0.44, 2.55);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.65, 0.2), trimMat);
  stern.position.set(0, 0.45, -1.9);
  const bench1 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.42), trimMat);
  bench1.position.set(0, 0.42, 0.55);
  const bench2 = bench1.clone();
  bench2.position.z = -0.75;

  const oarMat = new THREE.MeshStandardMaterial({ color: '#b58d5d', roughness: 0.6 });
  const oarL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 1.8), oarMat);
  oarL.position.set(-1.12, 0.58, 0.15);
  oarL.rotation.y = 0.4;
  const oarR = oarL.clone();
  oarR.position.x = 1.12;
  oarR.rotation.y = -0.4;

  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#ffe19c', emissive: '#ffab36', emissiveIntensity: 1.8 }),
  );
  lantern.position.set(0, 0.92, 2.15);
  g.add(floor, sideL, sideR, bow, stern, bench1, bench2, oarL, oarR, lantern);
  return g;
}

export function createStarterCabin(tex: ProceduralTexturePack): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.plankMap, bumpMap: tex.plankBump, bumpScale: 0.14, roughness: 0.82 });
  const logMat = new THREE.MeshStandardMaterial({ map: tex.barkMap, bumpMap: tex.barkBump, bumpScale: 0.18, roughness: 0.9 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneMap, bumpMap: tex.stoneBump, bumpScale: 0.18, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#5c2f24', roughness: 0.85 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#9ed8f5', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.55 });

  // Stone foundation
  const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 6.2), stoneMat);
  base.position.y = 0.3;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // Walls
  const backW = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.2, 0.35), woodMat);
  backW.position.set(0, 2.2, -2.7);
  backW.castShadow = true;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.2, 5.6), woodMat);
  sideL.position.set(-3.2, 2.2, 0);
  sideL.castShadow = true;
  const sideR = sideL.clone();
  sideR.position.x = 3.2;

  // Front wall split around doorway
  const frontL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.35), woodMat);
  frontL.position.set(-2.2, 2.2, 2.7);
  const frontR = frontL.clone();
  frontR.position.x = 2.2;
  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.35), woodMat);
  frontTop.position.set(0, 3.35, 2.7);
  g.add(backW, sideL, sideR, frontL, frontR, frontTop);

  // Windows
  const winL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 1.3), glassMat);
  winL.position.set(-3.22, 2.4, 0.2);
  const winR = winL.clone();
  winR.position.x = 3.22;
  g.add(winL, winR);

  // Corner logs
  for (const [cx, cz] of [[-3.3, -2.8], [3.3, -2.8], [-3.3, 2.8], [3.3, 2.8]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 3.6, 8), logMat);
    col.position.set(cx, 2.2, cz);
    col.castShadow = true;
    g.add(col);
  }

  // Pitched roof
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 7.0), roofMat);
  roofL.position.set(-1.95, 4.75, 0);
  roofL.rotation.z = 0.48;
  roofL.castShadow = true;
  const roofR = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 7.0), roofMat);
  roofR.position.set(1.95, 4.75, 0);
  roofR.rotation.z = -0.48;
  roofR.castShadow = true;
  g.add(roofL, roofR);

  // Stone chimney
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.95), stoneMat);
  chim.position.set(2.2, 5.2, -1.5);
  chim.castShadow = true;
  g.add(chim);

  // Warm interior bed + lamp + table
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.2), new THREE.MeshStandardMaterial({ color: '#9c3e33', roughness: 0.9 }));
  bed.position.set(-1.8, 0.9, -1.3);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.9), logMat);
  table.position.set(1.7, 1.0, -0.8);
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 8),
    new THREE.MeshStandardMaterial({ color: '#ffe5a3', emissive: '#ffaa38', emissiveIntensity: 2.0 }),
  );
  lantern.position.set(0, 3.3, 0);
  g.add(bed, table, lantern);

  return g;
}

export function createStructureMesh(
  type: BuildPieceType,
  tier: 1 | 2 | 3,
  tex: ProceduralTexturePack,
  lightOn = true,
  doorOpen = false,
): THREE.Group {
  const g = new THREE.Group();
  const isStone = tier === 2 || type === 'stone_wall';
  const isReinforced = tier === 3;
  const mat = isReinforced
    ? new THREE.MeshStandardMaterial({ color: '#53626d', roughness: 0.35, metalness: 0.68 })
    : isStone
      ? new THREE.MeshStandardMaterial({ map: tex.stoneMap, bumpMap: tex.stoneBump, bumpScale: 0.16, roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ map: tex.plankMap, bumpMap: tex.plankBump, bumpScale: 0.12, roughness: 0.8 });

  switch (type) {
    case 'floor': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(4, 0.28, 4), mat);
      m.position.y = 0.14;
      m.receiveShadow = true;
      g.add(m);
      break;
    }
    case 'wood_wall':
    case 'stone_wall': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(4, 3.2, 0.36), mat);
      m.position.y = 1.6;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      break;
    }
    case 'door': {
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.2, 0.36), mat);
      jambL.position.set(-1.45, 1.6, 0);
      const jambR = jambL.clone();
      jambR.position.x = 1.45;
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 0.36), mat);
      top.position.set(0, 2.85, 0);
      const hinge = new THREE.Group();
      hinge.position.set(-0.9, 0, 0);
      hinge.rotation.y = doorOpen ? Math.PI * 0.48 : 0;
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(1.72, 2.45, 0.16),
        new THREE.MeshStandardMaterial({ color: '#694022', roughness: 0.78 }),
      );
      leaf.position.set(0.86, 1.25, 0);
      hinge.add(leaf);
      g.add(jambL, jambR, top, hinge);
      break;
    }
    case 'roof': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.26, 4.4), new THREE.MeshStandardMaterial({ color: tier >= 2 ? '#444b52' : '#5e3226', roughness: 0.85 }));
      m.position.y = 3.2;
      m.castShadow = true;
      g.add(m);
      break;
    }
    case 'campfire': {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), new THREE.MeshStandardMaterial({ color: '#6b7075', roughness: 0.92 }));
        stone.position.set(Math.cos(ang) * 0.75, 0.16, Math.sin(ang) * 0.75);
        g.add(stone);
      }
      const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 6), new THREE.MeshStandardMaterial({ map: tex.barkMap, roughness: 0.9 }));
      log1.rotation.z = Math.PI / 2;
      log1.position.y = 0.18;
      const log2 = log1.clone();
      log2.rotation.y = Math.PI / 2;
      g.add(log1, log2);
      if (lightOn) {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.36, 0.95, 7),
          new THREE.MeshBasicMaterial({ color: '#ff8a1f' }),
        );
        flame.position.y = 0.56;
        flame.userData.flame = true;
        const inner = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.55, 6),
          new THREE.MeshBasicMaterial({ color: '#ffe66d' }),
        );
        inner.position.y = 0.42;
        g.add(flame, inner);
      }
      break;
    }
    case 'storage': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.85), mat);
      box.position.y = 0.42;
      box.castShadow = true;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.14, 0.89), new THREE.MeshStandardMaterial({ color: '#8f98a0', metalness: 0.8, roughness: 0.3 }));
      band.position.y = 0.62;
      g.add(box, band);
      break;
    }
    case 'guard_post': {
      const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 3.4, 7);
      for (const [px, pz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
        const p = new THREE.Mesh(postGeo, mat);
        p.position.set(px, 1.7, pz);
        p.castShadow = true;
        g.add(p);
      }
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.25, 2.8), mat);
      deck.position.y = 3.2;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.65, 0.16), mat);
      rail.position.set(0, 3.65, 1.32);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.3, 4), new THREE.MeshStandardMaterial({ color: tier >= 2 ? '#3e4d5a' : '#7a3326', roughness: 0.82 }));
      roof.position.y = 5.4;
      roof.rotation.y = Math.PI / 4;
      g.add(deck, rail, roof);
      break;
    }
    case 'fence': {
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.2, 0.22), mat);
      pL.position.set(-1.3, 0.6, 0);
      const pR = pL.clone();
      pR.position.x = 1.3;
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 0.12), mat);
      r1.position.set(0, 0.95, 0);
      const r2 = r1.clone();
      r2.position.y = 0.48;
      g.add(pL, pR, r1, r2);
      break;
    }
    case 'bed': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 2.2), mat);
      frame.position.y = 0.22;
      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.24, 2.05), new THREE.MeshStandardMaterial({ color: '#e8e2d5', roughness: 0.9 }));
      mattress.position.y = 0.56;
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.26, 1.35), new THREE.MeshStandardMaterial({ color: '#a83c32', roughness: 0.88 }));
      blanket.position.set(0, 0.58, -0.34);
      g.add(frame, mattress, blanket);
      break;
    }
    case 'chair': {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.75), mat);
      seat.position.y = 0.55;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.12), mat);
      back.position.set(0, 0.92, -0.32);
      for (const [lx, lz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), mat);
        leg.position.set(lx, 0.27, lz);
        g.add(leg);
      }
      g.add(seat, back);
      break;
    }
    case 'table': {
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 1.15), mat);
      top.position.y = 0.9;
      for (const [lx, lz] of [[-0.75, -0.45], [0.75, -0.45], [-0.75, 0.45], [0.75, 0.45]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), mat);
        leg.position.set(lx, 0.45, lz);
        g.add(leg);
      }
      g.add(top);
      break;
    }
    case 'lamp': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.8, 7), mat);
      pole.position.y = 1.4;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 10, 10),
        new THREE.MeshStandardMaterial({
          color: lightOn ? '#fff0bd' : '#555b60',
          emissive: lightOn ? '#ffaa38' : '#000000',
          emissiveIntensity: lightOn ? 2.2 : 0,
          roughness: 0.2,
        }),
      );
      bulb.position.y = 2.85;
      g.add(pole, bulb);
      break;
    }
    case 'spikes': {
      const stakeMat = new THREE.MeshStandardMaterial({ map: tex.barkMap, color: '#78553a', roughness: 0.9 });
      const ironMat = new THREE.MeshStandardMaterial({ color: '#4c5259', metalness: 0.72, roughness: 0.38 });
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.22, 0.24), mat);
      crossBeam.position.set(0, 0.28, 0);
      crossBeam.castShadow = true;
      g.add(crossBeam);
      for (let i = -2; i <= 2; i++) {
        const px = i * 0.56;
        const stakeF = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.55, 6), stakeMat);
        stakeF.position.set(px, 0.62, 0.26);
        stakeF.rotation.x = 0.52;
        stakeF.castShadow = true;
        const tipF = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), ironMat);
        tipF.position.set(px, 1.18, 0.58);
        tipF.rotation.x = 0.52;
        const stakeB = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.45, 6), stakeMat);
        stakeB.position.set(px + 0.14, 0.58, -0.22);
        stakeB.rotation.x = -0.45;
        g.add(stakeF, tipF, stakeB);
      }
      break;
    }
    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2), mat);
      box.position.y = 0.15;
      g.add(box);
    }
  }
  return g;
}

export function createFarmPlotMesh(
  crop: CropType | null,
  stage: number,
  waterLevel: number,
  tex: ProceduralTexturePack,
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ map: tex.plankMap, roughness: 0.85 });
  const soilColor = waterLevel > 40 ? '#5c3f29' : '#9c7858';
  const soilMat = new THREE.MeshStandardMaterial({ map: tex.soilMap, color: soilColor, roughness: 0.95 });

  const soil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.6), soilMat);
  soil.position.y = 0.09;
  soil.receiveShadow = true;
  g.add(soil);

  // Wooden border rails
  for (const [bx, bz, sx, sz] of [
    [0, 1.32, 2.8, 0.14],
    [0, -1.32, 2.8, 0.14],
    [1.32, 0, 0.14, 2.6],
    [-1.32, 0, 0.14, 2.6],
  ]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.26, sz), frameMat);
    b.position.set(bx, 0.13, bz);
    g.add(b);
  }

  if (crop && stage > 0) {
    const growth = stage / 5;
    if (crop === 'apple') {
      const tree = createTreeMesh('apple', tex, 0.3 + growth * 0.45);
      tree.position.y = 0.18;
      g.add(tree);
    } else {
      const leafColor = stage >= 5 ? (crop === 'wheat' ? '#e8c148' : '#3a9136') : '#4fa841';
      const fruitColor: Record<string, string> = {
        wheat: '#f0cf5b',
        corn: '#f2ca38',
        potato: '#b58453',
        carrot: '#eb7923',
        tomato: '#db362c',
        pumpkin: '#e67c22',
      };
      const plantMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8 });
      const fMat = new THREE.MeshStandardMaterial({ color: fruitColor[crop] || '#e8b93a', roughness: 0.65 });
      for (const [px, pz] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65], [0, 0]]) {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.25 + growth * 0.95, 6), plantMat);
        stem.position.set(px, 0.18 + (0.25 + growth * 0.95) * 0.5, pz);
        g.add(stem);
        if (stage >= 4) {
          const fruit = new THREE.Mesh(
            crop === 'pumpkin' ? new THREE.SphereGeometry(0.28, 8, 8) : new THREE.SphereGeometry(0.14, 7, 7),
            fMat,
          );
          fruit.position.set(px, 0.3 + growth * 0.45, pz);
          g.add(fruit);
        }
      }
    }
  }
  return g;
}

export function createOutpostHpSprite(hp: number, maxHp: number, owned: boolean): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 44;
  const ctx = c.getContext('2d')!;
  const ratio = Math.max(0, Math.min(1, maxHp > 0 ? hp / maxHp : 0));
  ctx.fillStyle = 'rgba(15, 22, 28, 0.82)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 28, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = owned ? '#34d399' : ratio > 0.45 ? '#f59e0b' : '#ef4444';
  if (ratio > 0.01) {
    ctx.beginPath();
    ctx.roundRect(12, 12, Math.max(12, Math.round(232 * ratio)), 20, 9);
    ctx.fill();
  }
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${Math.round(hp)} / ${Math.round(maxHp)} HP`, 128, 23);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(4.6, 0.8, 1);
  return s;
}

export function createOutpostMesh(
  name: string,
  ownerName: string | null,
  tex: ProceduralTexturePack,
  hp = 500,
  maxHp = 500,
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneMap, bumpMap: tex.stoneBump, bumpScale: 0.2, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.plankMap, roughness: 0.8 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#8f99a1', metalness: 0.72, roughness: 0.35 });

  // Stone platform bastion
  const base = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.2, 1.2, 8), stoneMat);
  base.position.y = 0.6;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  // Corner palisade walls
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.6, 2.2), stoneMat);
    tower.position.set(Math.cos(ang) * 5.6, 2.9, Math.sin(ang) * 5.6);
    tower.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.6, 4), new THREE.MeshStandardMaterial({ color: '#523426', roughness: 0.85 }));
    cap.position.set(Math.cos(ang) * 5.6, 6.0, Math.sin(ang) * 5.6);
    cap.rotation.y = Math.PI / 4;
    g.add(tower, cap);
  }

  // Defensive spike barricade ring (4 angled clusters, open lanes at N/S/E/W for raiders)
  const stakeMat = new THREE.MeshStandardMaterial({ map: tex.barkMap, color: '#6b4730', roughness: 0.9 });
  const ironTipMat = new THREE.MeshStandardMaterial({ color: '#4f565e', metalness: 0.75, roughness: 0.35 });
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const cluster = new THREE.Group();
    const dist = 8.9;
    cluster.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
    cluster.rotation.y = -ang + Math.PI / 2;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.28), woodMat);
    beam.position.y = 0.28;
    cluster.add(beam);
    for (let k = -2; k <= 2; k++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.65, 6), stakeMat);
      sp.position.set(k * 0.62, 0.65, 0.25);
      sp.rotation.x = 0.55;
      sp.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.35, 6), ironTipMat);
      tip.position.set(k * 0.62, 1.24, 0.62);
      tip.rotation.x = 0.55;
      cluster.add(sp, tip);
    }
    cluster.userData.spikeObstacle = true;
    g.add(cluster);
  }

  // Flagpole + dynamic capture banner
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 9.2, 8), metalMat);
  pole.position.y = 5.2;
  pole.castShadow = true;
  const flagMat = new THREE.MeshStandardMaterial({
    color: ownerName ? '#2fb872' : '#d94c42',
    roughness: 0.75,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 0.08), flagMat);
  flag.position.set(1.45, 8.4, 0);
  flag.userData.flag = true;
  g.add(pole, flag);

  // Wooden gate frame
  const gate = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 1.2), woodMat);
  gate.position.set(0, 3.8, 5.4);
  g.add(gate);

  const label = createNameSprite(name, ownerName ? `EGASI: ${ownerName}` : 'RAQIB BAZASI', ownerName ? '#7ef0b5' : '#ffaca3');
  label.position.y = 11.2;
  label.scale.set(5.4, 1.4, 1);
  label.userData.label = true;
  g.add(label);

  const hpBar = createOutpostHpSprite(hp, maxHp, Boolean(ownerName));
  hpBar.position.y = 9.7;
  hpBar.userData.hpSprite = true;
  g.add(hpBar);

  return g;
}

export function createRockNode(kind: 'stone' | 'iron' | 'crystal', scale = 1): THREE.Group {
  const g = new THREE.Group();
  const baseMat =
    kind === 'crystal'
      ? new THREE.MeshPhysicalMaterial({ color: '#45e6ff', emissive: '#1089a8', emissiveIntensity: 0.85, roughness: 0.12, metalness: 0.1, clearcoat: 1 })
      : kind === 'iron'
        ? new THREE.MeshStandardMaterial({ color: '#6b7580', roughness: 0.6, metalness: 0.48 })
        : new THREE.MeshStandardMaterial({ color: '#7c8082', roughness: 0.92, metalness: 0.04 });

  if (kind === 'crystal') {
    for (let i = 0; i < 4; i++) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.32 - i * 0.04, 1.4 + (i % 2) * 0.7, 6), baseMat);
      shard.position.set((i - 1.5) * 0.35, 0.7, ((i % 2) - 0.5) * 0.3);
      shard.rotation.z = (i - 1.5) * 0.22;
      g.add(shard);
    }
  } else {
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 1), baseMat);
    main.position.y = 0.62;
    main.scale.set(1.2, 0.78, 1.0);
    main.castShadow = true;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), baseMat);
    sub.position.set(0.85, 0.38, 0.3);
    g.add(main, sub);
    if (kind === 'iron') {
      const oreMat = new THREE.MeshStandardMaterial({ color: '#d4a36a', roughness: 0.3, metalness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const vein = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.32), oreMat);
        vein.position.set(-0.4 + i * 0.42, 0.75 + (i % 2) * 0.2, 0.72);
        g.add(vein);
      }
    }
  }
  g.scale.setScalar(scale);
  return g;
}

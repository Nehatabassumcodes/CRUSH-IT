import * as THREE from 'three';
import { DESTINATIONS } from './navigation.js';

function isWebGLAvailable() {
  try {
    const testCanvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export class CrushItUniverse {
  constructor({ canvas, onIslandSelect, reducedMotion = false }) {
    this.canvas = canvas;
    this.onIslandSelect = onIslandSelect;
    this.reducedMotion = reducedMotion;
    this.floaters = [];
    this.clickableMeshes = [];
    this.pointer = new THREE.Vector2(0, 0);
    this.targetPointer = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.hoveredObject = null;
    this.hoverPill = document.getElementById('hover-pill');

    if (!isWebGLAvailable()) {
      const fallback = document.getElementById('webgl-fallback');
      if (fallback) fallback.classList.add('visible');
      this.supported = false;
      return;
    }
    this.supported = true;

    this.initRenderer();
    this.initScene();
    this.initLights();
    this.buildAtmosphere();
    this.buildAllIslands();
    this.bindEvents();
    this.animate();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const isMobile = window.innerWidth < 768;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe7dfff, 0.014);

    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 180);
    this.camera.position.set(...DESTINATIONS.home.camPos);

    this.lookTarget = new THREE.Vector3(...DESTINATIONS.home.lookAt);
    this.baseCamPos = new THREE.Vector3(...DESTINATIONS.home.camPos);
  }

  initLights() {
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8c6ff, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5fb, 1.25);
    this.keyLight.position.set(14, 28, 18);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 80;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xbbe0ff, 0.65);
    rimLight.position.set(-18, 12, -24);
    this.scene.add(rimLight);
  }

  pastelMat(color, roughness = 0.58, metalness = 0.04, emissive = 0x000000, emissiveIntensity = 0) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
    });
  }

  registerFloater(mesh, baseY, amp = 0.18, speed = 1.2, rotSpeed = 0.25) {
    this.floaters.push({
      mesh,
      baseY,
      amp,
      speed,
      rotSpeed,
      offset: Math.random() * Math.PI * 2,
    });
  }

  tagClickable(mesh, destId, label) {
    mesh.userData = { destId, label };
    this.clickableMeshes.push(mesh);
  }

  createIslandBase(color, rockColor = 0xd8c8ee, radius = 4.4) {
    const group = new THREE.Group();

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 0.92, 0.9, 36),
      this.pastelMat(color, 0.62, 0.02)
    );
    top.receiveShadow = true;
    top.castShadow = true;
    group.add(top);

    const underside = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.88, 2.4, 9),
      this.pastelMat(rockColor, 0.82, 0.04)
    );
    underside.rotation.x = Math.PI;
    underside.position.y = -1.65;
    underside.castShadow = true;
    group.add(underside);

    return { group, top };
  }

  createMiniTree(x, y, z, leafColor = 0xc5e9df) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.15, 0.85, 8),
      this.pastelMat(0xdfc0a8, 0.85)
    );
    trunk.position.y = 0.42;
    trunk.castShadow = true;
    tree.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.55, 1),
      this.pastelMat(leafColor, 0.7)
    );
    crown.position.y = 1.05;
    crown.castShadow = true;
    tree.add(crown);

    tree.position.set(x, y, z);
    return tree;
  }

  buildAtmosphere() {
    // Soft pastel clouds drifting underneath and around islands
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.72,
    });
    const cloudCoords = [
      [-18, -3.8, -8, 1.4], [18, -3.2, -10, 1.3], [0, -5.2, -12, 1.8],
      [-8, -4.5, 9, 1.1], [11, -4.0, 8, 1.2], [-22, 2.5, -22, 1.5],
      [20, 3.5, -24, 1.6], [0, 8.2, -32, 2.1],
    ];
    cloudCoords.forEach(([x, y, z, scale]) => {
      const cloud = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(1.1 + (i % 2) * 0.45, 14, 12), cloudMat);
        puff.position.set((i - 1.5) * 1.15, (i % 2) * 0.35, Math.sin(i) * 0.3);
        puff.scale.set(1.2, 0.65, 0.95);
        cloud.add(puff);
      }
      cloud.position.set(x, y, z);
      cloud.scale.setScalar(scale);
      this.registerFloater(cloud, y, 0.28, 0.45, 0.0);
      this.scene.add(cloud);
    });

    // Ambient pastel sparkles / stars
    const starCount = 260;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const palette = [new THREE.Color(0xffffff), new THREE.Color(0xd7bfff), new THREE.Color(0xffc2e2), new THREE.Color(0xbce2ff)];
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 80;
      positions[i * 3 + 1] = Math.random() * 28 - 4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70 - 8;
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.scene.add(this.stars);
  }

  buildAllIslands() {
    this.buildHomeIsland();
    this.buildNotesIsland();
    this.buildProfileIsland();
    this.buildSearchIsland();
    this.buildTodoIsland();
    this.buildAiIsland();
    this.buildSteppingStones();
  }

  buildSteppingStones() {
    const stoneMat = this.pastelMat(0xf5e9ff, 0.55);
    const paths = [
      [[-5.5, -0.3, -1.0], [-8.2, -0.1, -1.6], [-10.8, 0.2, -2.0]],
      [[5.5, -0.3, -1.0], [8.2, -0.1, -1.6], [10.8, 0.2, -2.0]],
      [[-3.8, -0.4, -6.0], [-6.2, -0.5, -9.8], [-8.0, -0.4, -13.0]],
      [[3.8, -0.4, -6.0], [6.2, -0.5, -9.8], [8.0, -0.4, -13.0]],
      [[0, 0.8, -8.5], [0, 1.6, -13.2], [0, 2.4, -17.8]],
    ];
    paths.forEach((chain) => {
      chain.forEach(([x, y, z], idx) => {
        const stone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, 1.1), stoneMat);
        stone.position.set(x, y, z);
        stone.rotation.y = idx * 0.4;
        stone.receiveShadow = true;
        stone.castShadow = true;
        this.registerFloater(stone, y, 0.14, 0.9, 0.08);
        this.scene.add(stone);
      });
    });
  }

  buildHomeIsland() {
    const { group, top } = this.createIslandBase(0xd8ccf8, 0xcab6ef, 4.9);
    group.position.set(...DESTINATIONS.home.islandPos);
    this.tagClickable(top, 'home', 'Home Studio');

    // Dreamy pastel archway inspired by reference
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.36, 16, 48, Math.PI),
      this.pastelMat(0xfde8f2, 0.52)
    );
    arch.position.set(0, 0.5, -1.8);
    arch.castShadow = true;
    group.add(arch);

    // Desk
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 1.4), this.pastelMat(0xf7d7c4, 0.55));
    deskTop.position.set(0, 1.25, 0.2);
    deskTop.castShadow = true;
    group.add(deskTop);

    [[-1.1, 0.78, -0.35], [1.1, 0.78, -0.35], [-1.1, 0.78, 0.65], [1.1, 0.78, 0.65]].forEach(([x, y, z]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.9, 10), this.pastelMat(0xffe9dc));
      leg.position.set(x, y, z);
      group.add(leg);
    });

    // Floating Favourites orbs
    const favColors = [0xffb7d5, 0xbbe0ff, 0xffe0a3];
    favColors.forEach((col, i) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 20, 20),
        this.pastelMat(col, 0.2, 0.1, col, 0.35)
      );
      const angle = (i - 1) * 1.1;
      orb.position.set(Math.sin(angle) * 2.1, 2.6 + (i % 2) * 0.35, Math.cos(angle) * 0.9);
      this.registerFloater(orb, orb.position.y, 0.22, 1.4, 0.3);
      group.add(orb);
    });

    group.add(this.createMiniTree(-3.2, 0.45, -1.1, 0xc7f2e4));
    group.add(this.createMiniTree(3.1, 0.45, 0.8, 0xffd2e6));
    this.scene.add(group);
  }

  buildNotesIsland() {
    const { group, top } = this.createIslandBase(0xffd6e8, 0xefb8d2, 4.2);
    group.position.set(...DESTINATIONS.notes.islandPos);
    this.tagClickable(top, 'notes', 'Notes Atelier');

    // Giant open notebook
    const cover = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.2), this.pastelMat(0xb8a3f8, 0.5));
    cover.position.set(0, 0.85, 0.2);
    cover.rotation.x = 0.12;
    cover.castShadow = true;
    group.add(cover);

    const pageL = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.96), this.pastelMat(0xffffff, 0.7));
    pageL.position.set(-0.74, 0.96, 0.2);
    pageL.rotation.x = 0.12;
    group.add(pageL);

    const pageR = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 1.96), this.pastelMat(0xffffff, 0.7));
    pageR.position.set(0.74, 0.96, 0.2);
    pageR.rotation.x = 0.12;
    group.add(pageR);

    // Floating pencil
    const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.1, 10), this.pastelMat(0xffd97d, 0.45));
    pencil.position.set(1.6, 2.4, 0.6);
    pencil.rotation.z = 0.65;
    this.registerFloater(pencil, 2.4, 0.24, 1.3, 0.4);
    group.add(pencil);

    // Floating sticky notes
    [0xfff2a6, 0xc7e2ff, 0xc9f4e4].forEach((c, i) => {
      const sticky = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.05), this.pastelMat(c, 0.6));
      sticky.position.set(-1.9 + i * 1.1, 2.2 + (i % 2) * 0.4, -1.2);
      this.registerFloater(sticky, sticky.position.y, 0.2, 1.5, 0.25);
      group.add(sticky);
    });

    group.add(this.createMiniTree(-2.8, 0.45, 1.2, 0xe6d4ff));
    this.scene.add(group);
  }

  buildProfileIsland() {
    const { group, top } = this.createIslandBase(0xfff3e4, 0xeed9c4, 4.2);
    group.position.set(...DESTINATIONS.profile.islandPos);
    this.tagClickable(top, 'profile', 'Profile Room');

    // Cozy miniature room walls
    const wallA = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 0.22), this.pastelMat(0xffeaf3, 0.7));
    wallA.position.set(0, 1.75, -1.8);
    wallA.receiveShadow = true;
    wallA.castShadow = true;
    group.add(wallA);

    const wallB = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 3.6), this.pastelMat(0xede6ff, 0.7));
    wallB.position.set(-1.85, 1.75, -0.1);
    wallB.receiveShadow = true;
    group.add(wallB);

    // Avatar pedestal + glowing avatar figure
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.8, 24), this.pastelMat(0xffffff, 0.5));
    pedestal.position.set(0.3, 0.85, 0.2);
    group.add(pedestal);

    const avatar = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 24, 24),
      this.pastelMat(0xffb7d5, 0.3, 0.08, 0xff9ec8, 0.25)
    );
    avatar.position.set(0.3, 1.85, 0.2);
    this.registerFloater(avatar, 1.85, 0.14, 1.4, 0.35);
    group.add(avatar);

    group.add(this.createMiniTree(2.6, 0.45, 0.9, 0xc9f4e4));
    this.scene.add(group);
  }

  buildSearchIsland() {
    const { group, top } = this.createIslandBase(0xc7e2ff, 0xaecdf0, 4.1);
    group.position.set(...DESTINATIONS.search.islandPos);
    this.tagClickable(top, 'search', 'Search Portal');

    // Futuristic glass portal ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.22, 20, 48),
      this.pastelMat(0xffffff, 0.15, 0.2, 0x7cc4ff, 0.5)
    );
    ring.position.set(0, 2.4, -0.3);
    ring.castShadow = true;
    this.registerFloater(ring, 2.4, 0.18, 1.1, 0.32);
    group.add(ring);

    // Glass crystal nodes
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const node = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.36, 0),
        this.pastelMat(0xe2f2ff, 0.18, 0.15, 0x92d0ff, 0.4)
      );
      node.position.set(Math.cos(a) * 2.4, 1.8, Math.sin(a) * 2.0);
      this.registerFloater(node, 1.8, 0.22, 1.5, 0.5);
      group.add(node);
    }
    this.scene.add(group);
  }

  buildTodoIsland() {
    const { group, top } = this.createIslandBase(0xc9f4e4, 0xabe0cd, 4.1);
    group.position.set(...DESTINATIONS.todo.islandPos);
    this.tagClickable(top, 'todo', 'Planning Desk');

    // Stacked checklist podiums
    const colors = [0xffffff, 0xffd6e8, 0xd8ccf8];
    colors.forEach((col, i) => {
      const block = new THREE.Mesh(new THREE.BoxGeometry(2.2 - i * 0.25, 0.42, 0.9), this.pastelMat(col, 0.45));
      block.position.set(-0.2 + i * 0.35, 1.0 + i * 0.72, 0.1 - i * 0.25);
      block.castShadow = true;
      this.registerFloater(block, block.position.y, 0.1, 1.2 + i * 0.2, 0.08);
      group.add(block);
    });

    group.add(this.createMiniTree(2.6, 0.45, -1.0, 0xffe0ef));
    this.scene.add(group);
  }

  buildAiIsland() {
    const { group, top } = this.createIslandBase(0xc9ceff, 0xb2b7f2, 4.4);
    group.position.set(...DESTINATIONS.ai.islandPos);
    this.tagClickable(top, 'ai', 'AI Sanctuary');

    // Glowing levitating AI core
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.05, 1),
      this.pastelMat(0xffffff, 0.12, 0.15, 0x9fa8ff, 0.65)
    );
    core.position.set(0, 2.75, 0);
    core.castShadow = true;
    this.registerFloater(core, 2.75, 0.28, 1.3, 0.55);
    group.add(core);

    // Two intersecting halo rings
    const halo1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.06, 12, 48),
      this.pastelMat(0xffe0f2, 0.2, 0.3, 0xf3a6d1, 0.5)
    );
    halo1.position.set(0, 2.75, 0);
    halo1.rotation.x = Math.PI / 2.6;
    this.registerFloater(halo1, 2.75, 0.14, 1.0, 0.4);
    group.add(halo1);

    const halo2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.05, 12, 48),
      this.pastelMat(0xd5eaff, 0.2, 0.3, 0x9bd2ff, 0.5)
    );
    halo2.position.set(0, 2.75, 0);
    halo2.rotation.y = Math.PI / 3;
    this.registerFloater(halo2, 2.75, 0.12, 0.9, -0.35);
    group.add(halo2);

    this.scene.add(group);
  }

  flyTo(dest, reducedMotion = this.reducedMotion) {
    if (!this.supported || !dest) return;
    const dur = reducedMotion ? 0 : 1.25;
    const targetFog = new THREE.Color(dest.fogColor);
    const targetLight = new THREE.Color(dest.lightColor);

    if (window.gsap) {
      // Prevent overlapping tweens during rapid navigation clicks
      window.gsap.killTweensOf([
        this.baseCamPos,
        this.lookTarget,
        this.scene.fog.color,
        this.keyLight.color,
      ]);

      if (dur === 0) {
        this.baseCamPos.set(...dest.camPos);
        this.lookTarget.set(...dest.lookAt);
        this.scene.fog.color.copy(targetFog);
        this.keyLight.color.copy(targetLight);
        return;
      }

      window.gsap.to(this.baseCamPos, {
        x: dest.camPos[0],
        y: dest.camPos[1],
        z: dest.camPos[2],
        duration: dur,
        ease: 'power3.inOut',
        overwrite: 'auto',
      });
      window.gsap.to(this.lookTarget, {
        x: dest.lookAt[0],
        y: dest.lookAt[1],
        z: dest.lookAt[2],
        duration: dur,
        ease: 'power3.inOut',
        overwrite: 'auto',
      });
      window.gsap.to(this.scene.fog.color, {
        r: targetFog.r,
        g: targetFog.g,
        b: targetFog.b,
        duration: dur,
        ease: 'power2.inOut',
        overwrite: 'auto',
      });
      window.gsap.to(this.keyLight.color, {
        r: targetLight.r,
        g: targetLight.g,
        b: targetLight.b,
        duration: dur,
        ease: 'power2.inOut',
        overwrite: 'auto',
      });
    } else {
      this.baseCamPos.set(...dest.camPos);
      this.lookTarget.set(...dest.lookAt);
      this.scene.fog.color.copy(targetFog);
      this.keyLight.color.copy(targetLight);
    }
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      if (!this.supported) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('pointermove', (e) => {
      this.targetPointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.targetPointer.y = -(e.clientY / window.innerHeight) * 2 + 1;

      if (!this.supported) return;
      this.raycaster.setFromCamera(this.targetPointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        this.hoveredObject = hit;
        this.canvas.style.cursor = 'pointer';
        if (this.hoverPill) {
          this.hoverPill.textContent = hit.userData.label;
          this.hoverPill.style.left = `${e.clientX}px`;
          this.hoverPill.style.top = `${e.clientY}px`;
          this.hoverPill.classList.add('visible');
        }
      } else {
        this.hoveredObject = null;
        this.canvas.style.cursor = 'default';
        if (this.hoverPill) this.hoverPill.classList.remove('visible');
      }
    });

    this.canvas.addEventListener('click', () => {
      if (this.hoveredObject && typeof this.onIslandSelect === 'function') {
        this.onIslandSelect(this.hoveredObject.userData.destId);
      }
    });
  }

  animate() {
    if (!this.supported) return;
    requestAnimationFrame(() => this.animate());

    const t = performance.now() * 0.001;

    // Gentle floating & ambient motion
    if (!this.reducedMotion) {
      this.floaters.forEach((f) => {
        f.mesh.position.y = f.baseY + Math.sin(t * f.speed + f.offset) * f.amp;
        if (f.rotSpeed) f.mesh.rotation.y += f.rotSpeed * 0.008;
      });
      if (this.stars) this.stars.rotation.y = t * 0.015;
    }

    // Subtle mouse parallax around the active camera position
    this.pointer.lerp(this.targetPointer, 0.05);
    const px = this.reducedMotion ? 0 : this.pointer.x * 0.65;
    const py = this.reducedMotion ? 0 : this.pointer.y * 0.38;

    this.camera.position.set(this.baseCamPos.x + px, this.baseCamPos.y + py, this.baseCamPos.z);
    this.camera.lookAt(this.lookTarget);

    this.renderer.render(this.scene, this.camera);
  }
}

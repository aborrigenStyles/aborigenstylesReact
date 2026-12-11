import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { insideLayer, placementAt, uvIslands, type MeshData } from "./geometry";
import { layerHeight, type Layer, type Placement, type View } from "./types";

const CAMERA: Record<View, THREE.Vector3> = {
  frente: new THREE.Vector3(0, 4, 128),
  espalda: new THREE.Vector3(0, 4, -128),
  lateral: new THREE.Vector3(-128, 4, 0),
};
// Fondo que contraste con la prenda: una camiseta negra no se vería sobre negro
const backdropFor = (color: string) => {
  const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
  return 0.3 * r + 0.59 * g + 0.11 * b < 0.45 ? "#7d93b8" : "#1e1e1e";
};

export type EngineEvents = {
  onSelect: (id: string | null) => void;
  onMove: (id: string, p: Placement) => void;
  /** Pellizco con dos dedos sobre la prenda: nuevo ancho (en unidades del modelo) y giro del diseño elegido. */
  onTransform?: (id: string, width: number, rotation: number) => void;
};

/** Alto con el que se muestra cualquier prenda, venga en la escala que venga del programa 3D. */
const MODEL_HEIGHT = 84;

/** Escena 3D de la prenda. React le pasa las capas; el motor avisa cuando el cliente toca o arrastra una. */
export class ShirtEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 1, 600);
  private controls: OrbitControls;
  private ray = new THREE.Raycaster();
  private shirt: { mesh: THREE.Mesh; data: MeshData } | null = null;
  private meshes: THREE.Mesh[] = [];
  private material = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  /** Ancho del cuerpo de la prenda en el modelo, sin mangas. */
  bodyWidth = 37;
  private buttons = new THREE.MeshStandardMaterial({ color: "#d9d9d9", roughness: 0.5 });
  private canvas = document.createElement("canvas");
  private scratch = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private masks = new Map<number, HTMLCanvasElement>();
  private acid: { color: string; canvas: HTMLCanvasElement } | null = null;

  private layers: Layer[] = [];
  private selected: string | null = null;
  private base = { color: "#ffffff", acid: false };
  private dragging: string | null = null;
  private pointers = new Map<number, { x: number; y: number }>();
  private pinch: { id: string; d0: number; a0: number; w0: number; r0: number } | null = null;
  private dirtyTexture = true;
  private dirtyView = true;
  private frame = 0;
  private flight: { from: THREE.Vector3; to: THREE.Vector3; start: number } | null = null;
  private observer: ResizeObserver;
  private disposed = false;

  constructor(private container: HTMLElement, private events: EngineEvents) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor("#1e1e1e");
    const el = this.renderer.domElement;
    el.style.touchAction = "none";
    el.style.display = "block";
    container.appendChild(el);

    const size = Math.min(2048, this.renderer.capabilities.maxTextureSize, window.innerWidth < 800 ? 1024 : 2048);
    this.canvas.width = this.canvas.height = this.scratch.width = this.scratch.height = size;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.material.map = this.texture;

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c4d4, 1.7));
    for (const [x, y, z, i] of [[40, 60, 80, 1.5], [-50, 40, -80, 1.5], [-80, 20, 20, 0.6]]) {
      const light = new THREE.DirectionalLight(0xffffff, i);
      light.position.set(x, y, z);
      this.scene.add(light);
    }

    this.camera.position.copy(CAMERA.frente);
    this.controls = new OrbitControls(this.camera, el);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 45;
    this.controls.maxDistance = 170;

    // En fase de captura: si se toca un diseño, la cámara no debe girar
    el.addEventListener("pointerdown", this.onDown, { capture: true });
    el.addEventListener("pointermove", this.onPointerMove);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onUp);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
    this.loop();
  }

  async load(url: string, onProgress: (ratio: number) => void) {
    const group = await new OBJLoader().loadAsync(url, (e) => e.total && onProgress(e.loaded / e.total));
    if (this.disposed) return;
    group.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(group);
    const center = bounds.getCenter(new THREE.Vector3());
    // Cada programa exporta en su escala (metros, cm…): se lleva siempre al mismo alto para que la cámara la encuadre igual
    const dims = bounds.getSize(new THREE.Vector3());
    const fit = Math.min(MODEL_HEIGHT / (dims.y || 1), (MODEL_HEIGHT * 1.35) / (Math.max(dims.x, dims.z) || 1));

    const all: THREE.Mesh[] = [];
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) all.push(o as THREE.Mesh);
    });
    // La tela es la malla que más ocupa (hay modelos con botones de muchísimos polígonos); lo muy pequeño son botones
    const extent = new Map(all.map((m) => [m, new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).length()]));
    all.sort((a, b) => extent.get(b)! - extent.get(a)!);
    if (!all.length || !all[0].geometry.getAttribute("uv")) throw new Error("El modelo no tiene coordenadas de textura");

    const widest = extent.get(all[0])!;
    all.forEach((m, i) => {
      m.geometry.applyMatrix4(m.matrixWorld).translate(-center.x, -center.y, -center.z).scale(fit, fit, fit);
      if (!m.geometry.getAttribute("normal")) m.geometry.computeVertexNormals();
      // Los objetos llamados "herraje_..." (cremalleras, cordones) no son tela aunque sean largos
      const fabric = i === 0 || (extent.get(m)! > widest * 0.25 && !/^herraje/i.test(m.name));
      const mesh = new THREE.Mesh(m.geometry, fabric ? this.material : this.buttons);
      this.meshes.push(mesh);
      this.scene.add(mesh);
    });
    const g = this.meshes[0].geometry;
    const uv = g.getAttribute("uv").array;
    this.shirt = {
      mesh: this.meshes[0],
      data: { pos: g.getAttribute("position").array, nor: g.getAttribute("normal").array, uv, islands: uvIslands(uv) },
    };
    this.bodyWidth = this.measureBody();
    this.dirtyTexture = true;
  }

  // Se mide en el 40 % inferior, por franjas. En manga larga los puños también bajan hasta ahí: en cada franja
  // solo cuenta la tela continua que cruza el centro (la manga queda separada por un hueco), y se descartan
  // las franjas de la sisa, donde manga y cuerpo se juntan y el ancho se dispara.
  private measureBody() {
    const { pos } = this.shirt!.data;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < pos.length; i += 3) {
      low = Math.min(low, pos[i]);
      high = Math.max(high, pos[i]);
    }
    const SLICES = 20;
    const step = ((high - low) * 0.4) / SLICES;
    const gap = (high - low) * 0.03;
    const rows: number[][] = Array.from({ length: SLICES }, () => []);
    for (let i = 0; i < pos.length; i += 3) {
      const s = Math.floor((pos[i + 1] - low) / step);
      if (s < SLICES) rows[s].push(pos[i]);
    }
    const widths: number[] = [];
    for (const xs of rows) {
      if (xs.length < 8) continue;
      xs.sort((a, b) => a - b);
      let c = 0;
      while (c < xs.length - 1 && Math.abs(xs[c + 1]) < Math.abs(xs[c])) c++; // el más cercano al centro
      let l = c, r = c;
      while (l > 0 && xs[l] - xs[l - 1] < gap) l--;
      while (r < xs.length - 1 && xs[r + 1] - xs[r] < gap) r++;
      widths.push(xs[r] - xs[l]);
    }
    if (!widths.length) return 37;
    const median = [...widths].sort((a, b) => a - b)[Math.floor(widths.length / 2)];
    return Math.max(...widths.filter((w) => w <= median * 1.15)) || 37;
  }

  sync(layers: Layer[], selected: string | null, base: { color: string; acid: boolean }) {
    this.layers = layers;
    this.selected = selected;
    this.base = base;
    this.renderer.setClearColor(backdropFor(base.color));
    this.dirtyTexture = true;
  }

  setView(view: View) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) this.camera.position.copy(CAMERA[view]);
    else this.flight = { from: this.camera.position.clone(), to: CAMERA[view], start: performance.now() };
    this.dirtyView = true;
  }

  zoom(factor: number) {
    const d = this.camera.position.length() * factor;
    this.camera.position.setLength(Math.min(170, Math.max(45, d)));
    this.dirtyView = true;
  }

  /** Punto de la prenda que el cliente está mirando: ahí aparece un diseño nuevo. */
  placementInView(): Placement | null {
    for (const y of [0.16, 0.08, 0]) {
      const p = this.pick(new THREE.Vector2(0, y))?.placement();
      if (p) return p;
    }
    // Mirando a un hueco: se coloca en el pecho
    this.ray.set(new THREE.Vector3(0, 8, 200), new THREE.Vector3(0, 0, -1));
    return this.hit()?.placement() ?? null;
  }

  /** Fotos del resultado, sin el marco de selección. */
  async capture(): Promise<Blob[]> {
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const ratio = this.renderer.getPixelRatio();
    const was = this.selected;
    this.selected = null;
    this.paint();
    const cam = this.camera.clone();
    cam.aspect = 0.8;
    cam.updateProjectionMatrix();
    const urls: string[] = [];
    try {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(960, 1200, false);
      for (const v of ["frente", "espalda", "lateral"] as const) {
        cam.position.copy(CAMERA[v]);
        cam.lookAt(0, 0, 0);
        this.renderer.render(this.scene, cam);
        urls.push(this.renderer.domElement.toDataURL("image/jpeg", 0.9));
      }
    } finally {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(size.x, size.y);
      this.selected = was;
      this.dirtyTexture = true;
    }
    return Promise.all(urls.map((u) => fetch(u).then((r) => r.blob())));
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.controls.dispose();
    this.meshes.forEach((m) => m.geometry.dispose());
    this.material.dispose();
    this.buttons.dispose();
    this.texture.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------- Interacción ----------

  private hit() {
    if (!this.shirt) return null;
    const h = this.ray.intersectObject(this.shirt.mesh, false)[0];
    if (!h?.uv || h.faceIndex == null) return null;
    const { data } = this.shirt;
    const { uv, point } = h;
    const face = h.faceIndex;
    return { u: uv.x, v: uv.y, island: data.islands[face], placement: () => placementAt(data, face, [point.x, point.y, point.z], uv.x, uv.y) };
  }

  private pick(ndc: THREE.Vector2) {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(ndc, this.camera);
    return this.hit();
  }

  private pickEvent(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return this.pick(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2));
  }

  private onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.flight = null;

    // Segundo dedo con un diseño elegido: pellizcar cambia su tamaño y su giro (y no el zoom de la cámara)
    const layer0 = this.layers.find((l) => l.id === (this.dragging ?? this.selected));
    if (this.pointers.size === 2 && layer0 && this.events.onTransform) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { id: layer0.id, d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), w0: layer0.width, r0: layer0.rotation };
      this.dragging = null;
      this.controls.enabled = false;
      this.renderer.domElement.setPointerCapture(e.pointerId);
      e.stopImmediatePropagation();
      return;
    }
    if (this.pointers.size > 1) return;

    const h = this.pickEvent(e);
    const layer = h && [...this.layers].reverse().find((l) => l.placement.island === h.island && insideLayer(l.placement, l.width, layerHeight(l), l.rotation, h.u, h.v));
    this.events.onSelect(layer ? layer.id : null);
    if (!layer) return;
    this.dragging = layer.id;
    this.controls.enabled = false;
    this.renderer.domElement.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      let turn = ((Math.atan2(b.y - a.y, b.x - a.x) - this.pinch.a0) * 180) / Math.PI;
      turn = ((turn + 540) % 360) - 180;
      let rotation = Math.round(this.pinch.r0 + turn);
      rotation = ((rotation + 540) % 360) - 180;
      this.events.onTransform?.(this.pinch.id, (this.pinch.w0 * d) / this.pinch.d0, rotation);
      return;
    }
    if (!this.dragging) return;
    const p = this.pickEvent(e)?.placement();
    if (p) this.events.onMove(this.dragging, p);
  };

  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0) this.controls.enabled = true;
      return;
    }
    if (this.pointers.size === 0) {
      this.dragging = null;
      this.controls.enabled = true;
    }
  };

  // ---------- Dibujo ----------

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop);
    if (this.flight) {
      const t = Math.min((performance.now() - this.flight.start) / 600, 1);
      // Gira alrededor de la prenda en vez de atravesarla
      const a = new THREE.Spherical().setFromVector3(this.flight.from);
      const b = new THREE.Spherical().setFromVector3(this.flight.to);
      let turn = b.theta - a.theta;
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      const k = 1 - (1 - t) ** 3;
      const s = new THREE.Spherical(a.radius + (b.radius - a.radius) * k, a.phi + (b.phi - a.phi) * k, a.theta + turn * k);
      this.camera.position.setFromSpherical(s);
      if (t === 1) this.flight = null;
      this.dirtyView = true;
    }
    const moved = this.controls.update();
    if (this.dirtyTexture) {
      this.paint();
      this.dirtyTexture = false;
      this.dirtyView = true;
    }
    if (moved || this.dirtyView) {
      this.dirtyView = false;
      this.renderer.render(this.scene, this.camera);
    }
  };

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // En pantallas estrechas se aleja para que quepan las mangas
    this.camera.fov = w / h < 0.85 ? Math.min(62, 42 * (0.85 / (w / h))) : 42;
    this.camera.updateProjectionMatrix();
    this.dirtyView = true;
  }

  private paint() {
    const size = this.canvas.width;
    const ctx = this.canvas.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.base.acid) {
      if (this.acid?.color !== this.base.color) this.acid = { color: this.base.color, canvas: acidWash(this.base.color, size) };
      ctx.drawImage(this.acid.canvas, 0, 0);
    } else {
      ctx.fillStyle = this.base.color;
      ctx.fillRect(0, 0, size, size);
    }

    const s = this.scratch.getContext("2d")!;
    for (const l of this.layers) {
      const { u, v, a, island } = l.placement;
      const h = layerHeight(l);
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = "source-over";
      s.clearRect(0, 0, size, size);
      // Unidades: cm sobre la tela, x a la derecha e y hacia abajo
      s.setTransform(a[0] * size, -a[2] * size, -a[1] * size, a[3] * size, u * size, (1 - v) * size);
      s.rotate((l.rotation * Math.PI) / 180);
      s.drawImage(l.source, -l.width / 2, -h / 2, l.width, h);
      if (l.id === this.selected) {
        s.lineWidth = 0.35;
        s.setLineDash([1.2, 0.8]);
        s.strokeStyle = "#3880ff";
        s.strokeRect(-l.width / 2, -h / 2, l.width, h);
        s.lineDashOffset = 1;
        s.strokeStyle = "#ffffff";
        s.strokeRect(-l.width / 2, -h / 2, l.width, h);
        s.lineDashOffset = 0;
      }
      // Se recorta a su pieza de tela para que no aparezca en otra parte de la prenda
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = "destination-in";
      s.drawImage(this.mask(island), 0, 0);
      ctx.drawImage(this.scratch, 0, 0);
    }
    this.texture.needsUpdate = true;
  }

  private mask(island: number): HTMLCanvasElement {
    const cached = this.masks.get(island);
    if (cached || !this.shirt) return cached ?? this.canvas;
    const size = this.canvas.width;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d")!;
    const { uv, islands } = this.shirt.data;
    ctx.beginPath();
    for (let f = 0; f < islands.length; f++) {
      if (islands[f] !== island) continue;
      for (let k = 0; k < 3; k++) {
        const x = uv[f * 6 + k * 2] * size;
        const y = (1 - uv[f * 6 + k * 2 + 1]) * size;
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.lineWidth = 3; // margen para que no se vea una línea en las costuras
    ctx.stroke();
    ctx.fill();
    this.masks.set(island, c);
    return c;
  }
}

/** Efecto lavado ácido. La semilla es fija: el dibujo no cambia cada vez que se repinta. */
function acidWash(color: string, size: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
  const tone = 0.3 * r + 0.59 * g + 0.11 * b > 0.65 ? "60,66,80" : "255,255,255";
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size, y = rnd() * size, rad = size * (0.01 + rnd() * 0.05);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${tone},${0.05 + rnd() * 0.13})`);
    grad.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.fillStyle = `rgb(${tone})`;
  for (let i = 0; i < 60000; i++) {
    ctx.globalAlpha = rnd() * 0.2;
    ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  return c;
}

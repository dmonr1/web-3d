import { gsap } from 'gsap';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// ======================
// ESCENA
// ======================

const scene = new THREE.Scene();
scene.background = new THREE.Color('#FFF7F2');

// ======================
// CÁMARA
// ======================

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(0, 0.5, 4);

// ======================
// RENDERER
// ======================

const container = document.querySelector('#canvas-container');

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

container.appendChild(renderer.domElement);

// ======================
// CONTROLES
// ======================

const controls = new OrbitControls(camera, renderer.domElement);

controls.enableZoom = false;
controls.enablePan = false;

// Bloquea movimiento vertical
controls.minPolarAngle = Math.PI / 2;
controls.maxPolarAngle = Math.PI / 2;

controls.enableDamping = true;
controls.dampingFactor = 0.05;

// ======================
// PRELOADER
// ======================

const preloader = document.querySelector('.preloader');
const preloaderPercent = document.querySelector('.preloader-percent');
const preloaderCounter = { value: 0 };

const preloaderDone = new Promise((resolve) => {
  gsap.to(preloaderCounter, {
    value: 100,
    duration: 1.7,
    ease: 'power2.inOut',
    onUpdate: () => {
      preloaderPercent.textContent = `${Math.round(preloaderCounter.value)}%`;
    },
    onComplete: resolve
  });
});

// ======================
// LUCES
// ======================

const ambientLight = new THREE.AmbientLight(0xffffff, 2);
scene.add(ambientLight);

const shadowLightBasePosition = new THREE.Vector3(3, 5, 5);

const light1 = new THREE.DirectionalLight(0xffffff, 3);
light1.position.copy(shadowLightBasePosition);
light1.castShadow = true;
light1.shadow.mapSize.set(4096, 4096);
light1.shadow.camera.near = 0.1;
light1.shadow.camera.far = 30;
light1.shadow.camera.left = -12;
light1.shadow.camera.right = 12;
light1.shadow.camera.top = 12;
light1.shadow.camera.bottom = -12;
light1.shadow.bias = -0.0005;
scene.add(light1);

const light2 = new THREE.DirectionalLight(0xffffff, 2);
light2.position.set(-5, 3, -5);
scene.add(light2);

const light3 = new THREE.DirectionalLight(0xffffff, 1);
light3.position.set(0, 5, -3);
scene.add(light3);

// ======================
// MODELO GLB
// ======================

const loader = new GLTFLoader();

let model;
let shadowPlane;
let introAnimationActive = false;
const finalIntroRotationY = 1;
let targetRotationY = finalIntroRotationY;
let currentRotationY = finalIntroRotationY;
const autoRotationSpeed = 0.003;
let modelMaxSize = 1;
let modelBaseY = 0;

function getResponsiveModelScale() {
  return window.innerWidth <= 820 ? 1.6 : 2.2;
}

function updateModelResponsiveScale() {
  if (!model) {
    return;
  }

  const scale = getResponsiveModelScale() / modelMaxSize;
  model.scale.setScalar(scale);

  if (!introAnimationActive) {
    model.position.y = modelBaseY;
  }
}

loader.load(
  '/models/headphones.glb',

  (gltf) => {
    model = gltf.scene;

    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());

    model.position.sub(center);

    modelMaxSize = Math.max(size.x, size.y, size.z);
    const scale = getResponsiveModelScale() / modelMaxSize;

    model.scale.setScalar(scale);

    const targetY = model.position.y;
    modelBaseY = targetY;
    model.position.y = targetY - 3.5;
    model.rotation.y = -Math.PI * 2.2;
    currentRotationY = model.rotation.y;
    introAnimationActive = true;

    scene.add(model);

    const modelHeight = size.y * scale;
    const shadowGeometry = new THREE.PlaneGeometry(16, 16);
    const shadowMaterial = new THREE.ShadowMaterial({
      color: 0x000000,
      opacity: 0.18
    });

    shadowPlane = new THREE.Mesh(shadowGeometry, shadowMaterial);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -modelHeight / 2 - 0.03;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const introRotation = { y: model.rotation.y };

    preloaderDone.then(() => {
      const introTimeline = gsap.timeline();

      introTimeline.to(preloader, {
        opacity: 0,
        duration: 0.45,
        ease: 'power2.out',
        onComplete: () => {
          preloader.remove();
        }
      });

      introTimeline.to('.site-header', {
        y: 0,
        opacity: 1,
        duration: 0.8,
        ease: 'power3.out'
      }, '-=0.18');

      introTimeline.to(model.position, {
        y: targetY,
        duration: 1.4,
        ease: 'power3.out'
      }, '-=0.55');

      introTimeline.to(introRotation, {
        y: finalIntroRotationY,
        duration: 1.4,
        ease: 'power3.out',
        onUpdate: () => {
          currentRotationY = introRotation.y;
          model.rotation.y = currentRotationY;
        },
        onComplete: () => {
          currentRotationY = finalIntroRotationY;
          targetRotationY = finalIntroRotationY;
          introAnimationActive = false;
        }
      }, '<');

      introTimeline.to('.hero-copy', {
        x: 0,
        opacity: 1,
        duration: 0.9,
        ease: 'power3.out'
      }, '-=0.35');
    });

    console.log('Modelo cargado');
  },

  undefined,

  (error) => {
    console.error('Error cargando modelo:', error);
  }
);

// ======================
// GIRAR CON RUEDITA
// ======================

renderer.domElement.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();

    targetRotationY += event.deltaY * 0.002;
  },
  { passive: false }
);

// ======================
// RESPONSIVE
// ======================

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  updateModelResponsiveScale();
});

// ======================
// ANIMACIÓN
// ======================

function animate() {
  requestAnimationFrame(animate);

  if (model && !introAnimationActive) {
    targetRotationY += autoRotationSpeed;
    currentRotationY += (targetRotationY - currentRotationY) * 0.08;
    model.rotation.y = currentRotationY;
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

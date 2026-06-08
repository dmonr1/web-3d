import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

gsap.registerPlugin(ScrollTrigger);

// ======================
// ESCENA
// ======================

const scene = new THREE.Scene();
scene.background = null;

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
  alpha: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

container.appendChild(renderer.domElement);

// ======================
// CONTROLES
// ======================

const controls = new OrbitControls(camera, renderer.domElement);

controls.enableZoom = false;
controls.enablePan = false;
controls.enableRotate = false;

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
// SCROLL SUAVE
// ======================

let smoothScrollTarget = window.scrollY;
let smoothScrollCurrent = window.scrollY;
let smoothScrollActive = false;

function getMaxScrollY() {
  return document.documentElement.scrollHeight - window.innerHeight;
}

function syncSmoothScrollToPage() {
  smoothScrollTarget = window.scrollY;
  smoothScrollCurrent = window.scrollY;
  smoothScrollActive = false;
}

function updateSmoothScroll() {
  if (!smoothScrollActive) {
    return;
  }

  smoothScrollCurrent += (smoothScrollTarget - smoothScrollCurrent) * 0.12;
  window.scrollTo(0, smoothScrollCurrent);

  if (Math.abs(smoothScrollTarget - smoothScrollCurrent) < 0.5) {
    smoothScrollCurrent = smoothScrollTarget;
    window.scrollTo(0, smoothScrollCurrent);
    smoothScrollActive = false;
  }
}

window.addEventListener(
  'wheel',
  (event) => {
    if (speakerViewActive) {
      event.preventDefault();
      return;
    }

    if (event.ctrlKey) {
      return;
    }

    event.preventDefault();

    smoothScrollTarget = Math.min(
      Math.max(smoothScrollTarget + event.deltaY, 0),
      getMaxScrollY()
    );
    smoothScrollActive = true;
  },
  { passive: false }
);

window.addEventListener('scroll', () => {
  if (!smoothScrollActive) {
    smoothScrollTarget = window.scrollY;
    smoothScrollCurrent = window.scrollY;
  }
});

document.querySelector('.hero-action')?.addEventListener('click', (event) => {
  event.preventDefault();
  smoothScrollTarget = getMaxScrollY();
  smoothScrollActive = true;
});

document.querySelector('.speaker-back')?.addEventListener('click', () => {
  exitSpeakerView();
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
let speakerModel;
let activeModel;
let shadowPlane;
let introAnimationActive = false;
let speakerViewActive = false;
const finalIntroRotationY = 1;
let targetRotationY = finalIntroRotationY;
let currentRotationY = finalIntroRotationY;
const autoRotationSpeed = 0.003;
let autoRotationDirection = 1;
let rotationVelocity = 0;
let isDraggingModel = false;
let isScrollTransforming = false;
let lastPointerX = 0;
let pointerStartX = 0;
let pointerStartY = 0;
let pointerDragged = false;
let modelMaxSize = 1;
let modelBaseY = 0;
let scrollAnimationReady = false;
let speakerReturnScrollY = 0;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function getResponsiveModelScale() {
  return window.innerWidth <= 820 ? 1.6 : 2.2;
}

function getModelScaleScalar(multiplier = 1) {
  return (getResponsiveModelScale() / modelMaxSize) * multiplier;
}

function setObjectOpacity(object, opacity) {
  object.traverse((child) => {
    if (!child.isMesh || !child.material) {
      return;
    }

    const materials = Array.isArray(child.material) ? child.material : [child.material];

    materials.forEach((material) => {
      material.transparent = opacity < 1;
      material.opacity = opacity;
      material.needsUpdate = true;
    });
  });
}

function updateModelResponsiveScale() {
  if (!model) {
    return;
  }

  const scale = getModelScaleScalar();
  model.scale.setScalar(scale);

  if (!introAnimationActive && !scrollAnimationReady) {
    model.position.y = modelBaseY;
  }
}

function setupScrollAnimations() {
  if (!model || scrollAnimationReady) {
    return;
  }

  scrollAnimationReady = true;

  gsap.timeline({
    scrollTrigger: {
      trigger: '.detail-section',
      start: 'top bottom',
      end: '55% center',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        isScrollTransforming = self.progress > 0.001;

        if (!isScrollTransforming) {
          currentRotationY = model.rotation.y;
          targetRotationY = model.rotation.y;
        }
      }
    }
  })
    .to(model.scale, {
      x: () => getModelScaleScalar(window.innerWidth <= 820 ? 1.12 : 1.34),
      y: () => getModelScaleScalar(window.innerWidth <= 820 ? 1.12 : 1.34),
      z: () => getModelScaleScalar(window.innerWidth <= 820 ? 1.12 : 1.34),
      ease: 'none'
    }, 0)
    .to(model.position, {
      x: 0,
      y: () => (window.innerWidth <= 820 ? -0.08 : -0.16),
      ease: 'none'
    }, 0)
    .to(model.rotation, {
      y: () => finalIntroRotationY + Math.PI * 1.35,
      ease: 'none'
    }, 0)
    .to(shadowPlane.position, {
      x: 0,
      ease: 'none'
    }, 0)
    .to('.page-gradient', {
      opacity: 1,
      ease: 'none'
    }, 0)
    .to('.site-header, .brand, .main-nav a, .header-action', {
      color: '#f8efe6',
      borderColor: 'rgba(248, 239, 230, 0.32)',
      ease: 'none'
    }, 0);

  ScrollTrigger.refresh();
  ScrollTrigger.update();
}

function getDetailScrollProgress() {
  const detailSection = document.querySelector('.detail-section');

  if (!detailSection) {
    return 0;
  }

  const start = detailSection.offsetTop - window.innerHeight;
  const end = detailSection.offsetTop + detailSection.offsetHeight * 0.55 - window.innerHeight * 0.5;
  const progress = (speakerReturnScrollY - start) / (end - start);

  return THREE.MathUtils.clamp(progress, 0, 1);
}

function getModelStateForScroll() {
  const progress = getDetailScrollProgress();
  const endScaleMultiplier = window.innerWidth <= 820 ? 1.12 : 1.34;
  const baseScale = getModelScaleScalar();
  const scale = baseScale + (getModelScaleScalar(endScaleMultiplier) - baseScale) * progress;

  return {
    scale,
    x: 0,
    y: modelBaseY + ((window.innerWidth <= 820 ? -0.08 : -0.16) - modelBaseY) * progress,
    rotationY: finalIntroRotationY + Math.PI * 1.35 * progress
  };
}

function prepareLoadedModel(gltf, scaleMultiplier = 1) {
  const loadedModel = gltf.scene;

  loadedModel.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  const box = new THREE.Box3().setFromObject(loadedModel);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxSize = Math.max(size.x, size.y, size.z);

  loadedModel.position.sub(center);
  loadedModel.scale.setScalar(getResponsiveModelScale() * scaleMultiplier / maxSize);

  return loadedModel;
}

function enterSpeakerView() {
  if (speakerViewActive || !model) {
    return;
  }

  speakerViewActive = true;
  speakerReturnScrollY = window.scrollY;
  smoothScrollActive = false;
  document.body.classList.add('speaker-view');

  loader.load(
    '/models/lado%20izquierdo.glb',
    (gltf) => {
      speakerModel = prepareLoadedModel(gltf, window.innerWidth <= 820 ? 0.42 : 0.54);
      speakerModel.position.set(0, window.innerWidth <= 820 ? 0.22 : 0.32, 0);
      speakerModel.rotation.y = -0.35;
      setObjectOpacity(speakerModel, 0);
      scene.add(speakerModel);
      activeModel = speakerModel;

      const transition = gsap.timeline();
      syncSmoothScrollToPage();

      const fullModelOpacity = { value: 1 };
      const speakerOpacity = { value: 0 };

      transition
        .to('.site-header, .brand, .main-nav a, .header-action', {
          color: '#f8efe6',
          borderColor: 'rgba(248, 239, 230, 0.32)',
          duration: 0.45,
          ease: 'power2.out'
        }, 0)
        .to('.hero-copy', {
          opacity: 0,
          x: -36,
          duration: 0.35,
          ease: 'power2.out'
        }, 0)
        .to(model.scale, {
          x: model.scale.x * 0.72,
          y: model.scale.y * 0.72,
          z: model.scale.z * 0.72,
          duration: 0.5,
          ease: 'power2.inOut'
        }, 0)
        .to(model.position, {
          x: -1.8,
          duration: 0.65,
          ease: 'power2.inOut'
        }, 0)
        .to(fullModelOpacity, {
          value: 0,
          duration: 0.55,
          ease: 'power2.inOut',
          onUpdate: () => {
            setObjectOpacity(model, fullModelOpacity.value);
          },
          onComplete: () => {
            model.visible = false;
          }
        }, 0)
        .to('.speaker-gradient', {
          opacity: 1,
          duration: 0.7,
          ease: 'power2.inOut'
        }, 0.42)
        .fromTo(speakerModel.position, {
          x: speakerModel.position.x + 0.7
        }, {
          x: speakerModel.position.x,
          duration: 0.85,
          ease: 'power3.out'
        }, 0.7)
        .to(speakerModel.rotation, {
          y: 0.25,
          duration: 0.85,
          ease: 'power3.out'
        }, 0.7)
        .to(speakerOpacity, {
          value: 1,
          duration: 0.65,
          ease: 'power2.out',
          onUpdate: () => {
            setObjectOpacity(speakerModel, speakerOpacity.value);
          }
        }, 0.7)
        .set('.speaker-section', {
          className: 'speaker-section is-active',
          attr: { 'aria-hidden': 'false' }
        }, 0.72)
        .to('.speaker-section', {
          opacity: 1,
          duration: 0.45,
          ease: 'power2.out'
        }, 0.72)
        .to('.speaker-copy', {
          x: 0,
          opacity: 1,
          duration: 0.65,
          ease: 'power3.out'
        }, 0.84);
    },
    undefined,
    (error) => {
      console.error('Error cargando altavoz izquierdo:', error);
      speakerViewActive = false;
      document.body.classList.remove('speaker-view');
      gsap.set('.speaker-gradient', { opacity: 0 });
    }
  );
}

function exitSpeakerView() {
  if (!speakerViewActive || !speakerModel) {
    return;
  }

  const returnState = getModelStateForScroll();
  const modelOpacity = { value: 0 };
  const speakerOpacity = { value: 1 };

  window.scrollTo(0, speakerReturnScrollY);
  syncSmoothScrollToPage();

  const transition = gsap.timeline({
    onComplete: () => {
      scene.remove(speakerModel);
      speakerModel = null;
      activeModel = model;
      speakerViewActive = false;
      document.body.classList.remove('speaker-view');
      model.visible = true;
      setObjectOpacity(model, 1);
      ScrollTrigger.refresh();
      ScrollTrigger.update();
    }
  });

  transition
    .to('.speaker-copy', {
      x: 42,
      opacity: 0,
      duration: 0.3,
      ease: 'power2.in'
    }, 0)
    .to('.speaker-section', {
      opacity: 0,
      duration: 0.35,
      ease: 'power2.out'
    }, 0)
    .set('.speaker-section', {
      className: 'speaker-section',
      attr: { 'aria-hidden': 'true' }
    })
    .to(speakerOpacity, {
      value: 0,
      duration: 0.35,
      ease: 'power2.in',
      onUpdate: () => {
        setObjectOpacity(speakerModel, speakerOpacity.value);
      }
    }, 0)
    .to('.speaker-gradient', {
      opacity: 0,
      duration: 0.55,
      ease: 'power2.inOut'
    }, 0.25)
    .set(model, { visible: true }, 0.15)
    .to('.hero-copy', {
      opacity: 1,
      x: 0,
      duration: 0.45,
      ease: 'power2.out'
    }, 0.48)
    .to(model.position, {
      x: returnState.x,
      y: returnState.y,
      duration: 0.5,
      ease: 'power2.out'
    }, 0.48)
    .to(model.rotation, {
      y: returnState.rotationY,
      duration: 0.5,
      ease: 'power2.out'
    }, 0.48)
    .to(model.scale, {
      x: returnState.scale,
      y: returnState.scale,
      z: returnState.scale,
      duration: 0.5,
      ease: 'power2.out'
    }, 0.48)
    .to(modelOpacity, {
      value: 1,
      duration: 0.45,
      ease: 'power2.out',
      onUpdate: () => {
        setObjectOpacity(model, modelOpacity.value);
      }
    }, 0.48);
}

function handleModelClick(event) {
  if (!model || introAnimationActive || speakerViewActive || pointerDragged) {
    return;
  }

  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const intersections = raycaster.intersectObject(model, true);

  if (!intersections.length) {
    return;
  }

  const modelBox = new THREE.Box3().setFromObject(model);
  const modelCenter = modelBox.getCenter(new THREE.Vector3());

  if (intersections[0].point.x <= modelCenter.x) {
    enterSpeakerView();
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
    const scale = getModelScaleScalar();

    model.scale.setScalar(scale);

    const targetY = model.position.y;
    modelBaseY = targetY;
    model.position.y = targetY - 3.5;
    model.rotation.y = -Math.PI * 2.2;
    currentRotationY = model.rotation.y;
    introAnimationActive = true;

    scene.add(model);
    activeModel = model;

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
      if (window.scrollY > 8) {
        model.position.y = targetY;
        currentRotationY = finalIntroRotationY;
        targetRotationY = finalIntroRotationY;
        model.rotation.y = finalIntroRotationY;
        introAnimationActive = false;

        gsap.set('.site-header', { y: 0, opacity: 1 });
        gsap.set('.hero-copy', { x: 0, opacity: 1 });
        setupScrollAnimations();
        syncSmoothScrollToPage();

        gsap.to(preloader, {
          opacity: 0,
          duration: 0.35,
          ease: 'power2.out',
          onComplete: () => {
            preloader.remove();
          }
        });

        return;
      }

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
          setupScrollAnimations();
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
// GIRAR CON DRAG
// ======================

renderer.domElement.addEventListener('pointerdown', (event) => {
  isDraggingModel = true;
  lastPointerX = event.clientX;
  pointerStartX = event.clientX;
  pointerStartY = event.clientY;
  pointerDragged = false;
  rotationVelocity = 0;
  renderer.domElement.setPointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointermove', (event) => {
  if (!isDraggingModel) {
    return;
  }

  const deltaX = event.clientX - lastPointerX;
  const totalDeltaX = event.clientX - pointerStartX;
  const totalDeltaY = event.clientY - pointerStartY;

  if (Math.hypot(totalDeltaX, totalDeltaY) > 8) {
    pointerDragged = true;
  }

  const dragRotation = deltaX * 0.008;

  if (dragRotation !== 0) {
    autoRotationDirection = Math.sign(dragRotation);
  }

  if (speakerViewActive && speakerModel) {
    speakerModel.rotation.y += dragRotation;
  } else {
    targetRotationY += dragRotation;
    rotationVelocity = dragRotation * 0.35;
  }

  lastPointerX = event.clientX;
});

renderer.domElement.addEventListener('pointerup', (event) => {
  isDraggingModel = false;
  handleModelClick(event);
  renderer.domElement.releasePointerCapture(event.pointerId);
});

renderer.domElement.addEventListener('pointercancel', () => {
  isDraggingModel = false;
});

// ======================
// RESPONSIVE
// ======================

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  updateModelResponsiveScale();
  ScrollTrigger.refresh();
});

// ======================
// ANIMACIÓN
// ======================

function animate() {
  requestAnimationFrame(animate);

  updateSmoothScroll();

  if (model && !introAnimationActive && !isScrollTransforming && !speakerViewActive) {
    targetRotationY += autoRotationSpeed * autoRotationDirection + rotationVelocity;
    rotationVelocity *= 0.94;

    if (Math.abs(rotationVelocity) < 0.0001) {
      rotationVelocity = 0;
    }

    currentRotationY += (targetRotationY - currentRotationY) * 0.08;
    model.rotation.y = currentRotationY;
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

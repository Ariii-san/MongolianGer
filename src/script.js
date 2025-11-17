import GUI from 'lil-gui';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { AudioLoader, AudioListener, PositionalAudio } from 'three';
import Stats from 'stats.js';
import TWEEN from '@tweenjs/tween.js';

// Initialize stats
const statsFPS = new Stats();
const statsMB = new Stats();
const statsMS = new Stats();
statsFPS.showPanel(0); // 0: fps
statsMS.showPanel(1); // 1: ms
statsMB.showPanel(2); // 2: mb (WebGL memory, if supported)
document.body.appendChild(statsFPS.dom);
document.body.appendChild(statsMS.dom).style.cssText = 'position:absolute;top:0px;left:80px;';
document.body.appendChild(statsMB.dom).style.cssText = 'position:absolute;top:0px;left:160px;';

const gui = new GUI();
const visibilityFolder = gui.addFolder('Disassembling');
const groupVisibility = {
    'Wool and Belts': true,
    'Uni': true,
    'Toono and Bagana': true,
    'Door': true,
    'Hana': true,
    'Bed and Sofa': true,
    'Avdar and Morin Khuur': true,
    'Khokhuur': true,
    'Kitchen utensils': true,
    'Tulga': true,
    'Floor': true,
};

const group1Objects = ['Wool','Belts'];
const group2Objects = ['Uni'];
const group3Objects = ['Toono','Bagana'];
const group4Objects = ['Door'];
const group5Objects = ['Hana'];
const group6Objects = ['Bed','Sofa'];
const group7Objects = ['Avdar','Morin_Khuur'];
const group8Objects = ['Khokhuur'];
const group9Objects = ['Dombo','Mungun_Ayga','Saaliin_Khuvin','Shirmen_Togoo','Khushuur','Kheviin_Boov','Buuz','Furniture'];
const group10Objects = ['Tulga'];
const group11Objects = ['Floor'];

// Shaders
const fireVertexShader = `
uniform float uTime;
uniform sampler2D uPerlinTexture;

varying vec2 vUv;

vec2 rotate2D(vec2 value, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    mat2 m = mat2(c, s, -s, c);
    return m * value;
}

void main() {
    vec3 newPosition = position;

    float twistPerlin = texture(uPerlinTexture, vec2(0.5, uv.y * 0.2 - uTime * 0.005)).r;
    float angle = twistPerlin * 10.0;
    newPosition.xz = rotate2D(newPosition.xz, angle);

    vec2 windOffset = vec2(
        texture(uPerlinTexture, vec2(0.25, uTime * 0.01)).r - 0.5,
        texture(uPerlinTexture, vec2(0.75, uTime * 0.01)).r - 0.5
    );
    windOffset *= pow(uv.y, 2.0) * 10.0;
    newPosition.y += abs(windOffset.y);

    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}
`;

const fireFragmentShader = `
uniform float uTime;
uniform sampler2D uPerlinTexture;

varying vec2 vUv;

void main() {
    vec2 fireUv = vUv;
    fireUv.x *= 0.5;
    fireUv.y *= 0.3;
    fireUv.y -= uTime * 0.03;

    float noise = texture(uPerlinTexture, fireUv).r;
    noise = smoothstep(0.4, 1.0, noise);

    noise *= smoothstep(0.0, 0.1, vUv.x);
    noise *= smoothstep(1.0, 0.9, vUv.x);
    noise *= smoothstep(0.0, 0.1, vUv.y);
    noise *= smoothstep(1.0, 0.4, vUv.y);

    vec3 color = mix(vec3(1.0, 0.0, 0.0), vec3(1.0, 0.27, 0.0), noise);
    gl_FragColor = vec4(color, noise * 1.5);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

const smokeVertexShader = `
uniform float uTime;
uniform sampler2D uPerlinTexture;

varying vec2 vUv;

vec2 rotate2D(vec2 value, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    mat2 m = mat2(c, s, -s, c);
    return m * value;
}

void main() {
    vec3 newPosition = position;

    float twistPerlin = texture(uPerlinTexture, vec2(0.5, uv.y * 0.2 - uTime * 0.005)).r;
    float angle = twistPerlin * 10.0;
    newPosition.xz = rotate2D(newPosition.xz, angle);

    vec2 windOffset = vec2(
        texture(uPerlinTexture, vec2(0.25, uTime * 0.01)).r - 0.5,
        texture(uPerlinTexture, vec2(0.75, uTime * 0.01)).r - 0.5
    );
    windOffset *= pow(uv.y, 2.0) * 10.0;
    newPosition.y += windOffset.y;

    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}
`;

const smokeFragmentShader = `
uniform float uTime;
uniform sampler2D uPerlinTexture;

varying vec2 vUv;

void main() {
    vec2 smokeUv = vUv;
    smokeUv.x *= 0.5;
    smokeUv.y *= 0.3;
    smokeUv.y -= uTime * 0.03;

    float smoke = texture(uPerlinTexture, smokeUv).r;
    smoke = smoothstep(0.4, 1.0, smoke);

    smoke *= smoothstep(0.0, 0.1, vUv.x);
    smoke *= smoothstep(1.0, 0.9, vUv.x);
    smoke *= smoothstep(0.0, 0.1, vUv.y);
    smoke *= smoothstep(1.0, 0.4, vUv.y);

    vec3 color = vec3(0.6, 0.3, 0.2) * smoke;
    gl_FragColor = vec4(color, smoke * 0.7);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`;

// Base
const canvas = document.querySelector('canvas.webgl');
const scene = new THREE.Scene();

// Loaders
const textureLoader = new THREE.TextureLoader();
const dracoLoader = new DRACOLoader().setDecoderPath('draco/');
const gltfLoader = new GLTFLoader().setDRACOLoader(dracoLoader);

// Function to load texture and set flipY to false 
function loadTexture(url) { 
    const texture = textureLoader.load(url, () => { 
        console.log(`Texture loaded: ${url}`); 
    }, undefined, (error) => { 
        console.error(`Error loading texture: ${url}`, error); 
    }); 
    texture.flipY = false;
    // texture.wrapS = THREE.RepeatWrapping; // Ensure texture repeats
    // texture.wrapT = THREE.RepeatWrapping; // Ensure texture repeats
  
    texture.generateMipmaps = true; // Enable mipmaps 
    texture.minFilter = THREE.LinearMipmapLinearFilter; // Use mipmaps filtering
    texture.colorSpace = THREE.SRGBColorSpace; 
    return texture; 
}

// Textures
const perlinTexture = textureLoader.load('perlin.png', texture => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
});

const campfireMaterial = new THREE.ShaderMaterial({
    vertexShader: `
        varying vec3 vPosition;

        void main() {
            vPosition = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform vec3 color;
        uniform vec3 emissiveColor;
        uniform float emissiveIntensity;
        uniform float gradientHeight;

        varying vec3 vPosition;

        void main() {
            float gradient = smoothstep(0.0, gradientHeight, vPosition.y);
            gradient = 1.0 - gradient;
            vec3 finalColor = mix(color, emissiveColor, gradient * emissiveIntensity);
            gl_FragColor = vec4(finalColor, 1.0);
        }
    `,
    uniforms: {
        color: { value: new THREE.Color(0x2a2a2a) },
        emissiveColor: { value: new THREE.Color(0xC62128) },
        emissiveIntensity: { value: 0.8 },
        gradientHeight: { value: 0.009 }
    },
    side: THREE.DoubleSide
});

// Load Models
let stones, campfire, tulga;
let sceneReady = false;

gltfLoader.load('Yurt.glb', (gltf) => {
    console.log('Loaded yurt.glb');
    console.log(gltf.scene);
    gltf.scene.traverse((child) => {
        if (child.isMesh) {
            // Assign textures based on object name
            switch (child.name) {
                case 'Avdar': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_avdar.jpg') }); break;
                case 'Bagana': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_bagana.jpg') }); break;
                case 'Bed': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_bed.jpg') }); break;
                case 'Belts': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_belts.jpg') }); break;
                case 'Saaliin_Khuvin': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_buckets.jpg') }); break;
                case 'Buuz': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_buuz.jpg') }); break;
                case 'Kheviin_Boov': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_cake.jpg') }); break;
                case 'Mungun_Ayga': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_cups.jpg') }); break;
                case 'Dombo': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_dombo.jpg') }); break;
                case 'Door': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_door.jpg') }); break;
                case 'Floor': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_floor.jpg') }); break;
                case 'Furniture': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_furniture.jpg') }); break;
                case 'Hana': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_hana.jpg') }); break;
                case 'Khokhuur': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_khukhuur.jpg') }); break;
                case 'Khushuur': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_khushuur.jpg') }); break;
                case 'Morin_Khuur': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_morin_khuur.jpg') }); break;
                case 'Shirmen_Togoo': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_pots.jpg') }); break;
                case 'Sofa': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_sofa.jpg') }); break;
                case 'Toono': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_toono.jpg') }); break;
                case 'Uni': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_uni.jpg') }); break;
                case 'Wool': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_wool.jpg') }); break;
                // child.material = new THREE.MeshBasicMaterial({map: loadTexture('felt.png')}); break;
                // const woolTexture = loadTexture('wool.jpg');
                //     woolTexture.wrapS = THREE.RepeatWrapping;
                //     woolTexture.wrapT = THREE.RepeatWrapping;
                //     woolTexture.repeat.set(4, 4); // Adjust repetition as needed
                //     child.material = new THREE.MeshStandardMaterial({ map: woolTexture });
                //     break;
                case 'Tulga': 
                    child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_tulga.jpg') });
                    tulga = child;
                    break;
                case 'Landscape_Grass': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('baked_landscape.jpg') }); break;
                case 'Landscape_Mountain': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('baked_landscape.jpg') }); break;
                case 'River': child.material = new THREE.MeshBasicMaterial({ map: loadTexture('water.jpg') }); break;
                case 'Stones': 
                    child.material = new THREE.MeshBasicMaterial({ map: loadTexture('rebaked_stones.jpg') }); 
                    stones = child;
                    break;
                case 'Campfire':
                    child.material = campfireMaterial;
                    campfire = child;
                    break;
                default:
                    console.warn(`No texture assigned for ${child.name}`);
                    break;
            }
        }
    });

    visibilityFolder.add(groupVisibility, 'Wool and Belts').onChange((value) => {
        setGroupVisibility(group1Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Uni').onChange((value) => {
        setGroupVisibility(group2Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Toono and Bagana').onChange((value) => {
        setGroupVisibility(group3Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Door').onChange((value) => {
        setGroupVisibility(group4Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Hana').onChange((value) => {
        setGroupVisibility(group5Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Bed and Sofa').onChange((value) => {
        setGroupVisibility(group6Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Avdar and Morin Khuur').onChange((value) => {
        setGroupVisibility(group7Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Khokhuur').onChange((value) => {
        setGroupVisibility(group8Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Kitchen utensils').onChange((value) => {
        setGroupVisibility(group9Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Tulga').onChange((value) => {
        setGroupVisibility(group10Objects, value);
    });
    visibilityFolder.add(groupVisibility, 'Floor').onChange((value) => {
        setGroupVisibility(group11Objects, value);
    });

    scene.add(gltf.scene);
    sceneReady = true;
}, undefined, (error) => {
    console.error('Error loading Yurt.glb', error);
});

visibilityFolder.open();

function setGroupVisibility(group, visible) {
    scene.traverse((child) => {
        if (child.isMesh && group.includes(child.name)) {
            child.visible = visible;
        }
    });
}

// Points and Raycaster
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const points = [
    { position: new THREE.Vector3(20.8, 8.8, -6.8), element: document.querySelector('.point-0') },
    { position: new THREE.Vector3(25, 9.5, -7.2), element: document.querySelector('.point-1') },
    { position: new THREE.Vector3(25, 9.7, -8.3), element: document.querySelector('.point-2') },
    { position: new THREE.Vector3(24, 8.4, -8.9), element: document.querySelector('.point-3') },
    { position: new THREE.Vector3(22.3, 11, -6.9), element: document.querySelector('.point-4') },
    { position: new THREE.Vector3(18.7, 9.3, -6.9), element: document.querySelector('.point-5') },
    { position: new THREE.Vector3(20.3, 9.1, -8.7), element: document.querySelector('.point-6') },
    { position: new THREE.Vector3(22.4, 10, -9.5), element: document.querySelector('.point-7') },
    { position: new THREE.Vector3(22.1,8.7,-6.7), element: document.querySelector('.point-8') },
    { position: new THREE.Vector3(23.3,9.2,-6.7), element: document.querySelector('.point-9') },
    { position: new THREE.Vector3(20,9,-5), element: document.querySelector('.point-10') },
    { position: new THREE.Vector3(21.2,8.2,-6.3), element: document.querySelector('.point-11') },
    { position: new THREE.Vector3(22,9.7,-7.2), element: document.querySelector('.point-12')},
];
const frustum = new THREE.Frustum();
const cameraViewProjectionMatrix = new THREE.Matrix4();

// Sizes and Resize Handling
const sizes = { width: window.innerWidth, height: window.innerHeight };
window.addEventListener('resize', () => {
    sizes.width = window.innerWidth;
    sizes.height = window.innerHeight;
    camera.aspect = sizes.width / sizes.height;
    camera.updateProjectionMatrix();
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

// Camera and Controls
const camera = new THREE.PerspectiveCamera(85, sizes.width / sizes.height, 0.1, 1000);
camera.position.set(25, 9.5, -5.2);
const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.enableZoom = true;
controls.minDistance = 0;  // Minimum zoom distance
controls.maxDistance = 35;
controls.zoomSpeed = 1.5;
controls.enableDamping = true;
controls.dampingFactor = 0.1;
controls.target.set(24.88, 9.5, -5.3);

// Audio
const listener = new AudioListener();
camera.add(listener);
const sound = new PositionalAudio(listener);
const audioLoader = new AudioLoader();
audioLoader.load('/Khurtsgerel - Botgonii duu.mp3', (buffer) => {
    sound.setBuffer(buffer);
    sound.setRefDistance(25);
    sound.setLoop(true);
    sound.setVolume(2);
});
const morinKhuurPoint = points.find(point => point.element.classList.contains('point-1'));
if (morinKhuurPoint) morinKhuurPoint.sound = sound;

// //Background
textureLoader.load('landscape.jpg', texture => scene.background = texture);

// Event Listeners
let isDragging = false;
let clickTimeout;

// Detect mouse down
canvas.addEventListener('mousedown', () => {
    isDragging = false;
    clickTimeout = setTimeout(() => {
        isDragging = true;
    }, 200); // Wait 200ms before considering it a drag
});

// Detect mouse up
canvas.addEventListener('mouseup', (event) => {
    clearTimeout(clickTimeout);
    if (!isDragging) {
        handleMouseUp(event);
    }
    isDragging = false;
});

// Detect mouse move
canvas.addEventListener('mousemove', (event) => {
    if (!isDragging) {
        isDragging = true;
    }
    onMouseMove(event);
});

// Detect touch start
canvas.addEventListener('touchstart', (event) => {
    isDragging = false;
    clickTimeout = setTimeout(() => {
        isDragging = true;
    }, 200); // Wait 200ms before considering it a drag
}, { passive: true });

// Detect touch end
canvas.addEventListener('touchend', (event) => {
    clearTimeout(clickTimeout);
    if (!isDragging) {
        handleTouch(event);
    }
    isDragging = false;
}, { passive: true });

// Detect touch move
canvas.addEventListener('touchmove', (event) => {
    if (!isDragging) {
        isDragging = true;
    }
    onTouchMove(event);
}, { passive: true });

// Intersection Handler for Mouse
function handleMouseUp(event) {
    mouse.x = (event.clientX / sizes.width) * 2 - 1;
    mouse.y = -(event.clientY / sizes.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(scene.children, true);
    if (intersects.length > 0) {
        handleIntersection(intersects[0].object);
    }
}

// Intersection Handler for Touch
function handleTouch(event) {
    if (event.changedTouches.length > 0) {
        const touch = event.changedTouches[0];
        mouse.x = (touch.clientX / sizes.width) * 2 - 1;
        mouse.y = -(touch.clientY / sizes.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        if (intersects.length > 0) {
            handleIntersection(intersects[0].object);
        }
    }
}

// Mouse Move Handler
function onMouseMove(event) {
    mouse.x = (event.clientX / sizes.width) * 2 - 1;
    mouse.y = -(event.clientY / sizes.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(scene.children, true);
    showPointsOnHover(intersects);
}

// Touch Move Handler
function onTouchMove(event) {
    if (event.touches.length > 0) {
        const touch = event.touches[0];
        mouse.x = (touch.clientX / sizes.width) * 2 - 1;
        mouse.y = -(touch.clientY / sizes.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(scene.children, true);
        showPointsOnHover(intersects);
    }
}

// Updated showPointsOnHover function
function showPointsOnHover(intersects) {
    // Remove visible class from all points
    for (const point of points) {
        if (!point.element) continue; // Ensure the element exists
        point.element.classList.remove('visible');
    }

    if (intersects.length > 0) {
        const intersectedObject = intersects[0].object;
        let displayedPopup = false; // Flag to check if a popup has been displayed

        for (const point of points) {
            if (point.element && point.position.distanceTo(intersectedObject.position) < 0.7) {
                if (!displayedPopup) {
                    point.element.classList.add('visible');
                    const screenPosition = point.position.clone().project(camera);
                    const translateX = screenPosition.x * sizes.width * 0.5;
                    const translateY = -screenPosition.y * sizes.height * 0.5;
                    point.element.style.transform = `translateX(${translateX}px) translateY(${translateY}px)`;
                    displayedPopup = true; // Set the flag to true after displaying a popup
                }
            }
        }
    }
}


function handleIntersection(object) {
    const distanceToBuildingCenter = camera.position.distanceTo(new THREE.Vector3(22.1, 8.1, -6.8));
    let newPosition, newTarget;

    switch (object.name) {
        case "Tulga":
            newPosition = new THREE.Vector3(19.5, 8.55, -6.7);
            newTarget = new THREE.Vector3(20, 8.54, -6.7);
            break;
        case "Morin_Khuur":
            newPosition = new THREE.Vector3(24, 9.3, -7);
            newTarget = new THREE.Vector3(24.1, 9.3, -7.1);
            if (!sound.isPlaying) sound.play();
            else sound.stop();
            break;
        case "Toono":
            newPosition = new THREE.Vector3(24.2, 9.3, -6.9);
            newTarget = new THREE.Vector3(24.1, 9.35, -6.9);
            break;
        case "Avdar":
            newPosition = new THREE.Vector3(23.6, 9.2, -6.4);
            newTarget = new THREE.Vector3(23.7, 9.1, -6.5);
            break;
        case "Khokhuur":
            newPosition = new THREE.Vector3(20.8, 9.5, -7.3);
            newTarget = new THREE.Vector3(20.7, 9.4, -7.6); 
            break;
        case "Dombo":
            newPosition = new THREE.Vector3(21.7,8.8,-6.9);
            newTarget = new THREE.Vector3(21.8, 8.75, -6.85);
            break;
        case "Kheviin_Boov":
            newPosition = new THREE.Vector3(23.25,9.1,-8);
            newTarget = new THREE.Vector3(23.23, 9.06, -7.95);
            break;
        case "Shirmen_Togoo":
            newPosition = new THREE.Vector3(21,9.5,-6);
            newTarget = new THREE.Vector3(20.9,9.45,-5.9);
            break;
        case "Bagana":
            newPosition = new THREE.Vector3(23, 10, -7.5);
            newTarget = new THREE.Vector3(22.9, 10.01, -7.45);
            break;
        case "Door":
            if (distanceToBuildingCenter < 10) {
                newPosition = new THREE.Vector3(-3, 25, -28);
                newTarget = new THREE.Vector3(20.2, 9.4, -4.2);
            } else {
                newPosition = new THREE.Vector3(25, 9.5, -5.2);
                newTarget = new THREE.Vector3(24.88, 9.5, -5.3);
            }
            break;
    }

    if (newPosition && newTarget) {
        // Smooth camera transition
        new TWEEN.Tween(camera.position)
            .to(newPosition, 1000)
            .easing(TWEEN.Easing.Quadratic.InOut)
            .onUpdate(() => {
                camera.position.set(newPosition.x, newPosition.y, newPosition.z);
                controls.update();
            })
            .start();

        // Smooth target transition
        new TWEEN.Tween(controls.target)
            .to(newTarget, 1000)
            .easing(TWEEN.Easing.Quadratic.InOut)
            .onUpdate(() => {
                controls.target.set(newTarget.x, newTarget.y, newTarget.z);
                controls.update();
            })
            .start();
    }
}

// Renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.colorSpace = THREE.SRGBColorSpace;
// renderer.toneMapping = THREE.ReinhardToneMapping;
// renderer.toneMappingExposure = 0.5; // Adjust this value to dim the scene
// // renderer.gammaFactor = 2.2;
// // renderer.gammaOutput = true;
renderer.setSize(sizes.width, sizes.height);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

// Fire and Smoke Setup
const fireMaterial = new THREE.ShaderMaterial({
    vertexShader: fireVertexShader,
    fragmentShader: fireFragmentShader,
    uniforms: {
        uTime: { value: 0.0 },
        uPerlinTexture: { value: perlinTexture }
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
});

const smokeMaterial = new THREE.ShaderMaterial({
    vertexShader: smokeVertexShader,
    fragmentShader: smokeFragmentShader,
    uniforms: {
        uTime: { value: 0.0 },
        uPerlinTexture: { value: perlinTexture }
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false
});

const fireGeometry = new THREE.PlaneGeometry(1, 0.2, 16, 64);
fireGeometry.translate(0, 0.1, 0);
fireGeometry.scale(0.75, 1.2, 0.75);

const smokeGeometry = new THREE.PlaneGeometry(1, 0.5, 16, 64);
smokeGeometry.translate(0, 0.5, 0);
smokeGeometry.scale(0.75, 3, 0.75);

const fire = new THREE.Mesh(fireGeometry, fireMaterial);
fire.position.set(21, 8.5, -6.8);
scene.add(fire);

const smoke = new THREE.Mesh(smokeGeometry, smokeMaterial);
smoke.position.set(21, 9, -6.8);
scene.add(smoke);

// Render loop
const clock = new THREE.Clock();
const tick = () => {
    statsFPS.begin();
    statsMS.begin();
    statsMB.begin();

    const elapsedTime = clock.getElapsedTime();
    fireMaterial.uniforms.uTime.value = elapsedTime;
    smokeMaterial.uniforms.uTime.value = elapsedTime;

    const minY = 8;
    const maxY = 90;
    camera.position.y = Math.max(minY, Math.min(maxY, camera.position.y));

    if (sceneReady) {
        updateFireAndSmokePosition();
    }

    controls.update();
    TWEEN.update(); // <- Add this line to update TWEEN animations

    camera.updateMatrixWorld();
    cameraViewProjectionMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(cameraViewProjectionMatrix);

    renderer.render(scene, camera);

    statsFPS.end();
    statsMS.end();
    statsMB.end();

    requestAnimationFrame(tick);
};
function updateFireAndSmokePosition() {
    if (stones && tulga) {
        const minHeight = Math.min(stones.position.y);
        const maxHeight = tulga.position.y + tulga.geometry.boundingBox.max.y;
        fire.position.set(21, minHeight, -6.8);
        fire.scale.set(0.75, (maxHeight - minHeight) / 5, 0.75);
        smoke.position.set(21, minHeight, -6.8);
        smoke.scale.set(0.75, (maxHeight - minHeight) / 2.5, 0.75);
    }
}

tick();

// Add event listener for clicks
canvas.addEventListener('click', (event) => {
    const mouse = new THREE.Vector2();
    mouse.x = (event.clientX / sizes.width) * 2 - 1;
    mouse.y = -(event.clientY / sizes.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster.intersectObjects(scene.children, true);

    if (intersects.length > 0) {
        const intersectedObject = intersects[0].object;

        if (intersectedObject.name === "Morin_Khuur") {
            if (!sound.isPlaying) {
                sound.play();
            } else {
                sound.stop();
                sound.play();
            }
        }
    }
});

tick();

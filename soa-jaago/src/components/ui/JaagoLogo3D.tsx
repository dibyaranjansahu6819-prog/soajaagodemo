/* eslint-disable react/no-unknown-property */
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import ModelViewer from './ModelViewer';

const LOGO = '/images/jaago-logo.png';
const LAYERS = 34; // thin slices stacked through the depth → a solid-looking extruded logo
const DEPTH = 0.16;

/** Builds a thick, double-sided JAAGO logo from the transparent PNG. */
function buildLogo(tex: THREE.Texture) {
  const img = tex.image as HTMLImageElement;
  const w = 2;
  const h = (w * img.height) / img.width;
  const geo = new THREE.PlaneGeometry(w, h);
  const group = new THREE.Group();

  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const back = tex.clone();
  back.wrapS = THREE.RepeatWrapping;
  back.repeat.x = -1; // read correctly from behind instead of mirrored
  back.needsUpdate = true;

  const face = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.32, metalness: 0.15, side: THREE.FrontSide });
  // the "edge": same artwork, darker and more metallic so the rim reads as solid material
  const edge = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, color: '#8a6a52', roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });

  const front = new THREE.Mesh(geo, face(tex));
  front.position.z = DEPTH / 2;
  group.add(front);

  const rear = new THREE.Mesh(geo, face(back));
  rear.position.z = -DEPTH / 2;
  rear.rotation.y = Math.PI;
  group.add(rear);

  for (let i = 1; i < LAYERS - 1; i++) {
    const m = new THREE.Mesh(geo, edge);
    m.position.z = -DEPTH / 2 + (DEPTH * i) / (LAYERS - 1);
    group.add(m);
  }
  return group;
}

/** Slowly turning 3D JAAGO logo lit by a spotlight from the top-right corner. */
export default function JaagoLogo3D({ className = '' }: { className?: string }) {
  const [logo, setLogo] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let alive = true;
    new THREE.TextureLoader().load(LOGO, (tex) => {
      if (alive) setLogo(buildLogo(tex));
    });
    return () => {
      alive = false;
    };
  }, []);

  return (
    <ModelViewer
      className={className}
      object={logo ?? undefined}
      width="100%"
      height="100%"
      environment="none"
      exposure={1.05}
      intro="spin"
      autoRotate
      autoRotateSpeed={0.45}
      autoRotateDelay={0}
      turntable
      zoom={false}
      hoverTilt={0.08}
      float={0.4}
      shadow={false}
      startAngle={0}
      tilt={4}
      fit={0.9}
      ignoreReducedMotion
    >
      <ambientLight intensity={0.55} />
      {/* key light: spotlight from the top-right corner */}
      <spotLight position={[5, 4.5, 4]} angle={0.5} penumbra={0.65} intensity={4.2} decay={0} color="#fff3dc" />
      {/* cool rim from the left/back so the edge catches light while turning */}
      <directionalLight position={[-4, 1, -3]} intensity={0.9} color="#93c5fd" />
      <directionalLight position={[-2, -1, 4]} intensity={0.35} />
    </ModelViewer>
  );
}

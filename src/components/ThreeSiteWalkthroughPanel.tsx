import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Box, Play, RotateCcw, Eye, Sparkles, Layers, Maximize2 } from 'lucide-react';
import { Project } from '../types/project';
import { ToastTone } from './FeedbackUI';

interface ThreeSiteWalkthroughPanelProps {
  project: Project;
  theme?: 'dark' | 'light';
  onNotify?: (message: string, tone?: ToastTone, title?: string) => void;
}

export const ThreeSiteWalkthroughPanel: React.FC<ThreeSiteWalkthroughPanelProps> = ({
  project,
  theme = 'dark',
  onNotify,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [isRunningAnimation, setIsRunningAnimation] = useState(true);
  const [selectedElement, setSelectedElement] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme === 'dark' ? 0x1c1917 : 0xfafaf9);

    const camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    camera.position.set(15, 12, 18);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(20, 30, 20);
    scene.add(dirLight);

    // Ground Grid Pad
    const gridHelper = new THREE.GridHelper(30, 30, 0x10b981, theme === 'dark' ? 0x44403c : 0xd6d3d1);
    gridHelper.position.y = -0.01;
    scene.add(gridHelper);

    // Base Pad Slab
    const slabGeo = new THREE.BoxGeometry(20, 0.4, 14);
    const slabMat = new THREE.MeshStandardMaterial({
      color: theme === 'dark' ? 0x292524 : 0xe7e5e4,
      roughness: 0.8,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -0.2;
    scene.add(slab);

    // Layout markers and components as 3D structures
    const group = new THREE.Group();
    scene.add(group);

    const markers = project.layout?.markers || [];
    if (markers.length > 0) {
      markers.forEach((m, idx) => {
        const x = (m.x - 10) * 0.9;
        const z = (m.y - 7) * 0.9;
        const h = m.height * 0.6 || 2;
        const w = m.width * 0.8 || 1;

        let color = 0x10b981; // emerald
        if (m.category === 'structural') color = 0xd97706; // amber
        else if (m.category === 'electrical') color = 0x0284c7; // sky
        else if (m.category === 'hardware') color = 0x0d9488; // teal

        const geo = new THREE.BoxGeometry(w, h, w);
        const mat = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.4,
          metalness: 0.2,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, h / 2, z);
        mesh.userData = { id: m.id, label: m.label };
        group.add(mesh);
      });
    } else {
      // Default placeholder pillars
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 === 0 ? 1 : -1) * 6;
        const z = (i < 2 ? 1 : -1) * 4;
        const geo = new THREE.BoxGeometry(1.2, 4, 1.2);
        const mat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, 2, z);
        group.add(mesh);
      }
    }

    let animId: number;
    let angle = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      if (isRunningAnimation) {
        angle += 0.005;
        camera.position.x = Math.cos(angle) * 22;
        camera.position.z = Math.sin(angle) * 22;
        camera.lookAt(0, 1, 0);
      }
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [project, theme, isRunningAnimation]);

  return (
    <div className="space-y-6">
      <div className="bg-paper-50 dark:bg-stone-850/80 border border-paper-300 dark:border-stone-800 rounded-2xl p-6 shadow-sm dark:shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Box className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Interactive 3D Site Walkthrough (WebGL / Three.js)
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">
            Real-time spatial rendering of layout markers, structural framing, and equipment placement for <span className="font-semibold text-stone-900 dark:text-stone-200">{project.name}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsRunningAnimation((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-paper-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 border border-paper-300 dark:border-stone-700 rounded-lg text-xs font-medium transition-colors"
          >
            <Play className={`w-3.5 h-3.5 ${isRunningAnimation ? 'text-emerald-600 dark:text-emerald-400' : ''}`} />
            <span>{isRunningAnimation ? 'Pause Orbit' : 'Resume Orbit'}</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-stone-900 border border-paper-300 dark:border-stone-800 rounded-2xl overflow-hidden shadow-sm">
        <div ref={mountRef} className="w-full h-[480px] bg-stone-950/10 relative" />
        <div className="p-4 bg-paper-100/80 dark:bg-stone-900 border-t border-paper-300 dark:border-stone-800 flex items-center justify-between text-xs text-stone-600 dark:text-stone-400 flex-wrap gap-2">
          <span>Rendering {project.layout?.markers?.length || 4} spatial layout components</span>
          <span className="font-mono text-[11px]">WebGL 2.0 • Directional & Ambient Lighting</span>
        </div>
      </div>
    </div>
  );
};

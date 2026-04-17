import React, { useState, useRef, useEffect, Suspense } from 'react';
import { Upload, Image as ImageIcon, Box, SlidersHorizontal, Trash2, Download, Maximize, RefreshCw } from 'lucide-react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import { OrbitControls, Environment, ContactShadows, Float, Center, useTexture } from '@react-three/drei';
import * as THREE from 'three';

const BG_PRESETS = {
  white: { bg: '#fdfdfd', text: '#111111', sub: '#888888', border: '#e5e5e5' },
  dark: { bg: '#111111', text: '#ffffff', sub: '#aaaaaa', border: '#333333' },
  slate: { bg: '#1e293b', text: '#ffffff', sub: '#94a3b8', border: '#334155' },
  sand: { bg: '#e5e0d8', text: '#222222', sub: '#777777', border: '#d6d1c9' },
};

// 3D Component to render the image
const ImageTo3D = ({ 
  imageUrl, 
  thickness, 
  aspectRatio, 
  autoRotate,
  edgeThreshold,
  bevel,
  layers,
  finish
}: { 
  imageUrl: string, 
  thickness: number, 
  aspectRatio: number,
  autoRotate: boolean,
  edgeThreshold: number,
  bevel: number,
  layers: number,
  finish: 'matte' | 'glossy' | 'metal'
}) => {
  const texture = useTexture(imageUrl);
  const groupRef = useRef<THREE.Group>(null);

  // Set the texture wrap to avoid clamping artifacts
  useEffect(() => {
    if (texture) {
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
    }
  }, [texture]);

  useFrame((state, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.5;
    }
  });

  const width = 8;
  const height = width / aspectRatio;

  const materialProps = React.useMemo(() => {
    switch (finish) {
      case 'metal': return { roughness: 0.3, metalness: 0.8 };
      case 'glossy': return { roughness: 0.1, metalness: 0.1 };
      case 'matte':
      default: return { roughness: 0.9, metalness: 0.0 };
    }
  }, [finish]);

  return (
    <Center>
      <Float speed={1.5} rotationIntensity={0.1} floatIntensity={0.5}>
        <group ref={groupRef} position={[0, 0, -thickness / 2]}>
          {Array.from({ length: layers }).map((_, i) => {
            const t = i / (layers - 1 || 1); // 0 to 1
            const z = t * thickness;
            
            // Authentic geometric bevel: completely flat side-walls with smoothly rounded tip edges
            let scale = 1.0;
            const bevelLimit = Math.max(0.001, bevel); 
            const maxPinch = 0.06; // The absolute maximum inset at the very tip (6% scale reduction)

            if (t < bevelLimit) {
              const progress = t / bevelLimit; // 0 at tip, 1 at flat wall start
              const arc = Math.sqrt(1 - Math.pow(1 - progress, 2)); // Circular arc easing
              scale = 1.0 - maxPinch + (maxPinch * arc);
            } else if (t > 1.0 - bevelLimit) {
              const progress = (1.0 - t) / bevelLimit; 
              const arc = Math.sqrt(1 - Math.pow(1 - progress, 2));
              scale = 1.0 - maxPinch + (maxPinch * arc);
            }

            // Using overlapping BoxGeometries eliminates the 90-degree disappearing gaps completely.
            // 1.1x multiplier ensures boxes visually fuse into one completely solid block with zero gaps.
            const sliceDepth = (thickness / (layers - 1 || 1)) * 1.1;

            return (
              <mesh key={i} position={[0, 0, z]} scale={[scale, scale, 1]} castShadow receiveShadow>
                <boxGeometry args={[width, height, sliceDepth]} />
                <meshStandardMaterial
                  map={texture}
                  transparent={false}
                  alphaTest={edgeThreshold}
                  side={THREE.DoubleSide}
                  {...materialProps}
                />
              </mesh>
            );
          })}
        </group>
      </Float>
    </Center>
  );
};

export default function App() {
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(1);
  const [isHovering, setIsHovering] = useState(false);
  const [thickness, setThickness] = useState(0.8);
  const [edgeThreshold, setEdgeThreshold] = useState(0.6);
  const [bevel, setBevel] = useState(0.08);
  const [layers, setLayers] = useState(120);
  const [autoRotate, setAutoRotate] = useState(true);
  const [finish, setFinish] = useState<'matte' | 'glossy' | 'metal'>('matte');
  const [bgPreset, setBgPreset] = useState<'white' | 'dark' | 'slate' | 'sand'>('white');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeBg = BG_PRESETS[bgPreset];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setAspectRatio(img.width / img.height);
      setFileUrl(url);
    };
    img.src = url;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHovering(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsHovering(true);
  };

  const handleDragLeave = () => {
    setIsHovering(false);
  };

  const resetAll = () => {
    setFileUrl(null);
    setThickness(0.8);
    setEdgeThreshold(0.6);
    setBevel(0.08);
    setLayers(120);
    setAutoRotate(true);
    setFinish('matte');
    setBgPreset('white');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex h-screen w-full bg-[var(--color-bg)] text-[var(--color-text-main)] font-sans selection:bg-[var(--color-border)] overflow-hidden">
      
      {/* Sidebar / Controls */}
      <aside className="w-[300px] h-full border-r border-[var(--color-border)] flex flex-col bg-[var(--color-sidebar)] z-10 shrink-0">
        <div className="px-[24px] pt-[40px] pb-[60px]">
          <h1 className="text-[14px] font-[700] tracking-[2px] uppercase flex items-center gap-3 text-[var(--color-text-main)]">
            <Box className="w-5 h-5 bg-transparent" />
            Dimension
          </h1>
        </div>

        <div className="px-[24px] flex-1 overflow-y-auto">
          {/* Main Content Area in Sidebar */}
          <div className="h-auto flex flex-col mb-[40px]">
            {!fileUrl ? (
              <div 
                className={`border border-dashed ${isHovering ? 'border-[var(--color-text-sub)] bg-[var(--color-canvas-bg)]' : 'border-[#cccccc] hover:border-[var(--color-text-sub)] bg-[var(--color-bg)]'} rounded-[8px] py-[32px] px-[16px] flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 min-h-[140px]`}
                onClick={() => fileInputRef.current?.click()}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
              >
                <div className="mb-2">
                  <Upload className="w-6 h-6 text-[var(--color-text-main)]" strokeWidth={1.5} />
                </div>
                <p className="text-[12px] text-[var(--color-text-sub)] mt-[8px]">
                  Drop image to extrude
                </p>
                <div className="mt-4 flex gap-2">
                  <span className="text-[10px] tracking-[1px] font-sans text-[var(--color-text-sub)] uppercase border border-[var(--color-border)] px-2 py-1 rounded bg-[var(--color-bg)]">PNG</span>
                  <span className="text-[10px] tracking-[1px] font-sans text-[var(--color-text-sub)] uppercase border border-[var(--color-border)] px-2 py-1 rounded bg-[var(--color-bg)]">JPG</span>
                  <span className="text-[10px] tracking-[1px] font-sans text-[var(--color-text-sub)] uppercase border border-[var(--color-border)] px-2 py-1 rounded bg-[var(--color-bg)]">WEBP</span>
                </div>
              </div>
            ) : (
              <div className="relative rounded-[8px] overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg)] group p-2 mb-[16px]">
                <div className="absolute top-4 right-4 bg-white/90 backdrop-blur pb-[2px] px-2 rounded-full text-[10px] uppercase font-sans tracking-[1px] text-[var(--color-text-main)] opacity-0 group-hover:opacity-100 transition-opacity border border-[var(--color-border)] shadow-sm">
                  Source
                </div>
                <img src={fileUrl} alt="Original" className="w-full h-auto object-cover rounded-[4px]" />
              </div>
            )}
          </div>

          {/* Controls Always Visible */}
          <div className="flex flex-col mb-[32px]">
            <div className="flex items-center justify-between mb-[24px]">
              <h3 className="text-[11px] uppercase tracking-[1px] font-normal text-[var(--color-text-sub)] flex items-center gap-2">
                <SlidersHorizontal className="w-3 h-3" />
                Parameters
              </h3>
              <button 
                onClick={resetAll}
                className="text-[11px] uppercase tracking-[1px] cursor-pointer text-[var(--color-text-sub)] hover:text-[var(--color-text-main)] transition-colors border-none bg-transparent font-normal"
              >
                Reset
              </button>
            </div>

            {/* Canvas Background Presets */}
            <div className="flex flex-col mb-[32px]">
              <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)] mb-[12px]">Canvas Environment</label>
              <div className="flex gap-[8px]">
                {Object.entries(BG_PRESETS).map(([id, preset]) => (
                  <button
                    key={id}
                    onClick={() => setBgPreset(id as any)}
                    className={`w-[28px] h-[28px] rounded-full cursor-pointer transition-all ${bgPreset === id ? 'ring-2 ring-black ring-offset-2' : ''}`}
                    style={{ backgroundColor: preset.bg, border: `1px solid ${preset.border}` }}
                    title={id}
                  />
                ))}
              </div>
            </div>

            {/* Material Finish */}
            <div className="flex flex-col mb-[32px]">
              <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)] mb-[12px]">Material Finish</label>
              <div className="flex bg-[#f5f5f5] p-1 rounded-[6px] border border-[var(--color-border)]">
                <button
                  onClick={() => setFinish('matte')}
                  className={`flex-1 py-[8px] text-[11px] font-[500] rounded-[4px] border-none cursor-pointer transition-all ${finish === 'matte' ? 'bg-white shadow-sm text-black' : 'bg-transparent text-[#888]'}`}
                >
                  Matte
                </button>
                <button
                  onClick={() => setFinish('glossy')}
                  className={`flex-1 py-[8px] text-[11px] font-[500] rounded-[4px] border-none cursor-pointer transition-all ${finish === 'glossy' ? 'bg-white shadow-sm text-black' : 'bg-transparent text-[#888]'}`}
                >
                  Glossy
                </button>
                <button
                  onClick={() => setFinish('metal')}
                  className={`flex-1 py-[8px] text-[11px] font-[500] rounded-[4px] border-none cursor-pointer transition-all ${finish === 'metal' ? 'bg-white shadow-sm text-black' : 'bg-transparent text-[#888]'}`}
                >
                  Metallic
                </button>
              </div>
            </div>

            {/* Thickness Slider */}
            <div className="flex flex-col mb-[24px]">
              <div className="flex justify-between items-center mb-[12px]">
                <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)]">Thickness</label>
                <span className="text-[11px] font-[500] text-[var(--color-text-main)]">{thickness.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="0.1" max="3.0" step="0.05" value={thickness}
                onChange={(e) => setThickness(parseFloat(e.target.value))}
                className="w-full h-[2px] bg-[#e0e0e0] appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-[12px] [&::-webkit-slider-thumb]:h-[12px] [&::-webkit-slider-thumb]:bg-[var(--color-accent)] [&::-webkit-slider-thumb]:border-none [&::-webkit-slider-thumb]:rounded-full mb-[8px]"
              />
            </div>

            {/* Edge Threshold Slider */}
            <div className="flex flex-col mb-[24px]">
              <div className="flex justify-between items-center mb-[12px]">
                <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)]">Alpha Cutoff</label>
                <span className="text-[11px] font-[500] text-[var(--color-text-main)]">{edgeThreshold.toFixed(2)}</span>
              </div>
              <input 
                type="range" min="0.01" max="0.99" step="0.01" value={edgeThreshold}
                onChange={(e) => setEdgeThreshold(parseFloat(e.target.value))}
                className="w-full h-[2px] bg-[#e0e0e0] appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-[12px] [&::-webkit-slider-thumb]:h-[12px] [&::-webkit-slider-thumb]:bg-[var(--color-accent)] [&::-webkit-slider-thumb]:border-none [&::-webkit-slider-thumb]:rounded-full mb-[8px]"
              />
              <p className="text-[10px] text-[var(--color-text-sub)] mt-1">Adjust to remove messy fringes borders from transparent images.</p>
            </div>

            {/* Edge Rounding Slider */}
            <div className="flex flex-col mb-[24px]">
              <div className="flex justify-between items-center mb-[12px]">
                <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)]">Smooth Edge Bevel</label>
                <span className="text-[11px] font-[500] text-[var(--color-text-main)]">{Math.round(bevel * 500)}%</span>
              </div>
              <input 
                type="range" min="0" max="0.2" step="0.01" value={bevel}
                onChange={(e) => setBevel(parseFloat(e.target.value))}
                className="w-full h-[2px] bg-[#e0e0e0] appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-[12px] [&::-webkit-slider-thumb]:h-[12px] [&::-webkit-slider-thumb]:bg-[var(--color-accent)] [&::-webkit-slider-thumb]:border-none [&::-webkit-slider-thumb]:rounded-full mb-[8px]"
              />
            </div>

            {/* Quality Slider */}
            <div className="flex flex-col mb-[32px]">
              <div className="flex justify-between items-center mb-[12px]">
                <label className="text-[11px] uppercase tracking-[1px] text-[var(--color-text-sub)]">Layer Quality</label>
                <span className="text-[11px] font-[500] text-[var(--color-text-main)]">{layers}</span>
              </div>
              <input 
                type="range" min="20" max="250" step="10" value={layers}
                onChange={(e) => setLayers(parseInt(e.target.value))}
                className="w-full h-[2px] bg-[#e0e0e0] appearance-none cursor-pointer outline-none [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-[12px] [&::-webkit-slider-thumb]:h-[12px] [&::-webkit-slider-thumb]:bg-[var(--color-accent)] [&::-webkit-slider-thumb]:border-none [&::-webkit-slider-thumb]:rounded-full mb-[8px]"
              />
            </div>

            {/* Toggles */}
            <div className="flex flex-col gap-[12px]">
              <label className="flex items-center justify-between cursor-pointer bg-[var(--color-bg)] p-[12px] rounded-[4px] border border-[var(--color-border)]">
                <span className="text-[13px] text-[var(--color-text-main)] font-[500]">Auto Rotate</span>
                <div className={`w-[32px] h-[16px] rounded-full relative transition-colors ${autoRotate ? 'bg-[var(--color-accent)]' : 'bg-[#e0e0e0]'}`}>
                  <div className={`absolute top-[2px] left-[2px] w-[12px] h-[12px] rounded-full bg-white transition-transform ${autoRotate ? 'translate-x-[16px]' : 'translate-x-0'}`}></div>
                </div>
                <input type="checkbox" className="hidden" checked={autoRotate} onChange={(e) => setAutoRotate(e.target.checked)} />
              </label>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-[24px] pb-[40px] pt-4 mt-auto border-t border-[transparent]">
          <button 
            onClick={resetAll}
            disabled={!fileUrl}
            className={`w-full py-[14px] flex items-center justify-center gap-2 text-[13px] font-[500] text-white rounded-[4px] border-none transition-all ${
              fileUrl ? 'bg-[var(--color-accent)] hover:opacity-90 cursor-pointer' : 'bg-[#cccccc] cursor-not-allowed opacity-50'
            }`}
          >
            <Trash2 className="w-[14px] h-[14px]" />
            Clear Workspace
          </button>
        </div>
      </aside>

      {/* Main Canvas Area */}
      <main style={{ backgroundColor: activeBg.bg }} className="flex-1 relative flex flex-col items-center justify-center overflow-hidden transition-colors duration-500">
        
        {fileUrl ? (
          <div className="w-full h-full relative z-10 cursor-move">
            <Canvas camera={{ position: [0, 0, 10], fov: 60 }} shadows>
              <ambientLight intensity={bgPreset === 'white' ? 1.6 : 0.8} />
              
              <directionalLight 
                position={[5, 10, 8]} 
                intensity={1.0} 
                castShadow 
                shadow-bias={-0.001}
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
              />
              <directionalLight 
                position={[-5, 5, -8]} 
                intensity={0.5} 
              />
              
              <Suspense fallback={null}>
                <ImageTo3D 
                  imageUrl={fileUrl} 
                  thickness={thickness} 
                  aspectRatio={aspectRatio}
                  autoRotate={autoRotate}
                  edgeThreshold={edgeThreshold}
                  bevel={bevel}
                  layers={layers}
                  finish={finish}
                />
                
                <Environment preset="city" />
                <ContactShadows position={[0, -6, 0]} opacity={bgPreset === 'dark' ? 0.8 : 0.3} scale={20} blur={2.5} far={10} color={bgPreset === 'dark' ? '#000000' : '#111111'} />
              </Suspense>

              <OrbitControls 
                enablePan={true} 
                minDistance={3} 
                maxDistance={25}
                dampingFactor={0.05}
              />
            </Canvas>

            {/* Overlay HUD matching the design */}
            <div className="absolute top-[40px] left-[40px] right-[40px] pointer-events-none flex justify-between items-center">
              <div className="text-[11px] px-[12px] py-[4px] bg-[#e8f5e9] text-[#2e7d32] rounded-[100px] font-[600]">
                Active: Volumetric_Logo.mesh
              </div>
              <div className="flex gap-[16px] pointer-events-auto">
                <button style={{ color: activeBg.sub }} className="bg-transparent border-none text-[12px] font-sans px-0 py-0 cursor-pointer">Orbit</button>
                <button style={{ color: activeBg.text }} className="bg-transparent border-none text-[12px] font-bold font-sans px-0 py-0 cursor-pointer">Pan</button>
                <button style={{ color: activeBg.sub }} className="bg-transparent border-none text-[12px] font-sans px-0 py-0 cursor-pointer">Zoom</button>
              </div>
            </div>

            <div className="absolute bottom-[40px] left-[40px] pointer-events-none">
              <p style={{ color: activeBg.sub }} className="text-[12px]">
                source_image &rarr; 3D_Logo_Extrusion
              </p>
            </div>
            
          </div>
        ) : (
          <div className="relative z-10 flex flex-col items-center justify-center text-[var(--color-text-sub)] pointer-events-none">
            <Box className="w-[80px] h-[80px] mb-[24px] opacity-[0.05]" strokeWidth={1} />
            <p className="font-sans text-[12px] text-[var(--color-text-sub)]">Drop image to extrude</p>
          </div>
        )}

      </main>

      <input 
        type="file" 
        accept="image/png, image/jpeg, image/webp" 
        className="hidden" 
        ref={fileInputRef} 
        onChange={handleFileChange} 
      />
    </div>
  );
}


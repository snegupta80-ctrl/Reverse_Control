import { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';

const CONSTANTS = {
  FIELD_SIZE: 1000,
  PLAYER_SIZE: 40, // equivalent spatial size for collision
  OBSTACLE_SIZE: 30,
  BASE_SPEED: 4,
  MAX_SPEED: 12,
  SPAWN_RATE: 1000, // ms
};

function App() {
  const [gameState, setGameState] = useState('START'); // START, PLAYING, GAME_OVER
  const [score, setScore] = useState(0);
  const [isReversed, setIsReversed] = useState(false);
  const [glitchActive, setGlitchActive] = useState(false);

  // Use refs for game loop mutable state to avoid react re-render closures
  const playerRef = useRef({ x: 500, y: 500 });
  const obstaclesRef = useRef([]);
  const keysRef = useRef({ ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false, w: false, a: false, s: false, d: false });
  const gameLoopRef = useRef(null);
  const lastTimeRef = useRef(0);
  const spawnTimerRef = useRef(0);
  const reverseTimerRef = useRef(0);
  const speedMultiplierRef = useRef(1);
  const isReversedRef = useRef(false);

  const handleKeyDown = useCallback((e) => {
    if (keysRef.current.hasOwnProperty(e.key) || ['w', 'a', 's', 'd'].includes(e.key.toLowerCase())) {
      keysRef.current[e.key] = true;
    }
  }, []);

  const handleKeyUp = useCallback((e) => {
    if (keysRef.current.hasOwnProperty(e.key) || ['w', 'a', 's', 'd'].includes(e.key.toLowerCase())) {
      keysRef.current[e.key] = false;
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleKeyDown, handleKeyUp]);

  // Touch controls emulation
  const handleTouchStart = (dir) => { keysRef.current[dir] = true; };
  const handleTouchEnd = (dir) => { keysRef.current[dir] = false; };

  const startGame = () => {
    setGameState('PLAYING');
    setScore(0);
    setIsReversed(false);
    setGlitchActive(false);
    
    playerRef.current = { x: 500, y: 500 };
    obstaclesRef.current = [];
    isReversedRef.current = false;
    speedMultiplierRef.current = 1;
    lastTimeRef.current = performance.now();
    spawnTimerRef.current = 0;
    
    // Set next reversal time (between 5 and 10 seconds)
    reverseTimerRef.current = performance.now() + 5000 + Math.random() * 5000;
    
    if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    gameLoopRef.current = requestAnimationFrame(gameLoop);
  };

  const spawnObstacle = () => {
    const side = Math.floor(Math.random() * 4); // 0: top, 1: right, 2: bottom, 3: left
    let x, y, vx, vy;
    const speed = (CONSTANTS.BASE_SPEED + Math.random() * 2) * speedMultiplierRef.current;
    
    // Slight target toward center
    const targetX = 200 + Math.random() * 600;
    const targetY = 200 + Math.random() * 600;

    if (side === 0) { x = Math.random() * 1000; y = -50; }
    else if (side === 1) { x = 1050; y = Math.random() * 1000; }
    else if (side === 2) { x = Math.random() * 1000; y = 1050; }
    else { x = -50; y = Math.random() * 1000; }

    const angle = Math.atan2(targetY - y, targetX - x);
    vx = Math.cos(angle) * speed;
    vy = Math.sin(angle) * speed;

    obstaclesRef.current.push({ id: Math.random().toString(36), x, y, vx, vy });
  };

  const triggerReverse = () => {
    isReversedRef.current = !isReversedRef.current;
    setIsReversed(isReversedRef.current);
    
    // Optional glitch/flash
    setGlitchActive(true);
    setTimeout(() => setGlitchActive(false), 150);

    // Schedule next reverse between 4s and 12s
    reverseTimerRef.current = performance.now() + 4000 + Math.random() * 8000;
  };

  const gameLoop = (time) => {
    if (gameState !== 'PLAYING') return;
    
    const deltaTime = time - lastTimeRef.current;
    lastTimeRef.current = time;

    // Movement
    let dx = 0; let dy = 0;
    const k = keysRef.current;
    
    // Virtual directions
    let up = k.ArrowUp || k.w;
    let down = k.ArrowDown || k.s;
    let left = k.ArrowLeft || k.a;
    let right = k.ArrowRight || k.d;

    if (isReversedRef.current) {
      [up, down] = [down, up];
      [left, right] = [right, left];
    }

    if (up) dy -= 1;
    if (down) dy += 1;
    if (left) dx -= 1;
    if (right) dx += 1;

    // Normalize diagonal speed
    if (dx !== 0 && dy !== 0) {
      const length = Math.sqrt(dx * dx + dy * dy);
      dx /= length;
      dy /= length;
    }

    const currentSpeed = 5 * (deltaTime / 16); // Normalize to 60fps roughly
    playerRef.current.x += dx * currentSpeed;
    playerRef.current.y += dy * currentSpeed;

    // Boundaries
    const limit = CONSTANTS.FIELD_SIZE;
    const pSize = CONSTANTS.PLAYER_SIZE / 2;
    if (playerRef.current.x < pSize) playerRef.current.x = pSize;
    if (playerRef.current.x > limit - pSize) playerRef.current.x = limit - pSize;
    if (playerRef.current.y < pSize) playerRef.current.y = pSize;
    if (playerRef.current.y > limit - pSize) playerRef.current.y = limit - pSize;

    // Update Obstacles
    obstaclesRef.current.forEach(obs => {
      obs.x += obs.vx * (deltaTime / 16);
      obs.y += obs.vy * (deltaTime / 16);
    });

    // Cleanup offscreen obstacles
    obstaclesRef.current = obstaclesRef.current.filter(obs => 
      obs.x > -100 && obs.x < limit + 100 && obs.y > -100 && obs.y < limit + 100
    );

    // Collision Detection
    for (const obs of obstaclesRef.current) {
      const dist = Math.hypot(playerRef.current.x - obs.x, playerRef.current.y - obs.y);
      if (dist < (CONSTANTS.PLAYER_SIZE / 2 + CONSTANTS.OBSTACLE_SIZE / 2) - 5) {
        // -5 provides a slight forgiveness buffer
        setGameState('GAME_OVER');
        return; // Halt loop
      }
    }

    // Mechanics Logic
    spawnTimerRef.current += deltaTime;
    const currentSpawnRate = Math.max(200, CONSTANTS.SPAWN_RATE - (score * 15)); // gets faster
    if (spawnTimerRef.current > currentSpawnRate) {
      spawnObstacle();
      spawnTimerRef.current = 0;
    }

    if (time > reverseTimerRef.current) {
      triggerReverse();
    }

    // Increase difficulty
    speedMultiplierRef.current = Math.min(2.5, 1 + (score / 100));

    // Force re-render for UI updates but sync it carefully
    // Since we're rendering positions via inline styles, we need to tie state updates to frames.
    // To avoid excessive react overhead, we'll manually mutate DOM if needed, but for simplicity:
    setScore(s => s + deltaTime / 1000); 

    // Re-queue
    if (gameState === 'PLAYING') {
      gameLoopRef.current = requestAnimationFrame(gameLoop);
    }
  };

  useEffect(() => {
    if (gameState === 'PLAYING') {
      gameLoopRef.current = requestAnimationFrame(gameLoop);
    }
    return () => {
      if (gameLoopRef.current) cancelAnimationFrame(gameLoopRef.current);
    }
  }, [gameState]);

  return (
    <div className={`app-container ${glitchActive ? 'glitch-effect' : ''}`}>
      <div className={`screen-flash ${glitchActive ? 'active' : ''}`} />

      {gameState === 'PLAYING' && (
        <div className="game-header">
          <div className="score">{Math.floor(score)}</div>
        </div>
      )}

      {/* Main Game rendering area */}
      <div className="game-board" id="board">
        {gameState === 'PLAYING' && (
          <>
            <div 
              className={`player ${isReversed ? 'reversed' : ''}`}
              style={{
                left: `${(playerRef.current.x / CONSTANTS.FIELD_SIZE) * 100}%`,
                top: `${(playerRef.current.y / CONSTANTS.FIELD_SIZE) * 100}%`,
              }}
            />
            {obstaclesRef.current.map(obs => (
              <div 
                key={obs.id}
                className="obstacle"
                style={{
                  left: `${(obs.x / CONSTANTS.FIELD_SIZE) * 100}%`,
                  top: `${(obs.y / CONSTANTS.FIELD_SIZE) * 100}%`,
                }}
              />
            ))}

            {/* Hidden Touch Layout for mobile overlay overlay */}
            <div className="touch-controls">
              <div className="touch-up" onTouchStart={(e) => { e.preventDefault(); handleTouchStart('ArrowUp'); }} onTouchEnd={(e) => { e.preventDefault(); handleTouchEnd('ArrowUp'); }}></div>
              <div className="touch-left" onTouchStart={(e) => { e.preventDefault(); handleTouchStart('ArrowLeft'); }} onTouchEnd={(e) => { e.preventDefault(); handleTouchEnd('ArrowLeft'); }}></div>
              <div className="touch-right" onTouchStart={(e) => { e.preventDefault(); handleTouchStart('ArrowRight'); }} onTouchEnd={(e) => { e.preventDefault(); handleTouchEnd('ArrowRight'); }}></div>
              <div className="touch-down" onTouchStart={(e) => { e.preventDefault(); handleTouchStart('ArrowDown'); }} onTouchEnd={(e) => { e.preventDefault(); handleTouchEnd('ArrowDown'); }}></div>
            </div>
          </>
        )}
      </div>

      {gameState === 'START' && (
        <div className="menu-overlay">
          <h1 className="title">REVERSE <span className="highlight">CONTROL</span></h1>
          <p className="subtitle">Avoid obstacles. Beware, your controls will betray you without warning.</p>
          <button className="btn" onClick={startGame}>Initialize</button>
        </div>
      )}

      {gameState === 'GAME_OVER' && (
        <div className="menu-overlay">
          <h1 className="title" style={{ color: 'var(--neon-red)', textShadow: 'var(--glow-red)' }}>SYSTEM FAILURE</h1>
          <div className="final-score">Survival Time: {Math.floor(score)}s</div>
          <button className="btn" onClick={startGame}>Reboot</button>
        </div>
      )}
    </div>
  );
}

export default App;

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BuildPanel } from './components/BuildPanel';
import { EmoteWheel } from './components/EmoteWheel';
import { GameHud } from './components/GameHud';
import { InventoryModal } from './components/InventoryModal';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { PhotoModeBar } from './components/PhotoModeBar';
import { RotateHint } from './components/RotateHint';
import { Smartphone } from './components/Smartphone';
import { TitleOverlay } from './components/TitleOverlay';
import { GameAudio } from './game/audio';
import { UltraSurvivalEngine } from './game/engine';
import { GlobalNetworkClient, savePlayerName } from './game/network';
import type {
  WeatherType,
} from '../server/types';
import type {
  CallState,
  GamePhase,
  GameSettings,
  HudSnapshot,
  MultiplayerSnapshot,
  PhotoSettings,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  hunger: 92,
  thirst: 90,
  oxygen: 100,
  inWater: false,
  underwater: false,
  climbing: false,
  ridingHorse: false,
  inBoat: false,
  fishingState: 'idle',
  x: 0,
  y: 5,
  z: 22,
  yaw: Math.PI,
  hotbarIdx: 0,
  activeBuild: 'wood_wall',
  buildMode: false,
  selectedCrop: 'wheat',
  prompt: null,
  toast: null,
  fps: 60,
  pingMs: 0,
  connected: false,
  inCave: false,
  nearSurface: 'grass',
  horseStamina: 100,
  hasPet: false,
  hasLantern: false,
  lanternOn: false,
  onlineCount: 0,
  level: 1,
  xpProgress: 0,
  capturedBases: 0,
};

const INITIAL_SETTINGS: GameSettings = {
  lang: 'uz',
  quality: 'high',
  cameraMode: 'third',
  sensitivity: 1.0,
  muted: false,
  voiceEnabled: false,
  voiceVolume: 0.9,
  pushToTalk: false,
};

const INITIAL_PHOTO: PhotoSettings = {
  active: false,
  fov: 58,
  exposure: 1.12,
  contrast: 1.04,
  saturation: 1.08,
  vignette: 0.25,
  recording: false,
};

const INITIAL_CALL: CallState = {
  status: 'idle',
  peerId: null,
  peerName: null,
  muted: false,
  speakerOn: true,
  error: null,
  startedAt: 0,
};

const INITIAL_MP: MultiplayerSnapshot = {
  playerId: '',
  profile: null,
  meta: {
    worldTimeHours: 10.5,
    dayCount: 1,
    season: 'summer',
    weather: 'clear',
    windIntensity: 0.35,
    temperatureC: 24,
  },
  serverStats: {
    onlineCount: 0,
    maxCapacity: 100,
    nearbyCount: 0,
    friendsOnline: 0,
    serverName: 'GLOBAL SURVIVAL',
  },
  players: [],
  structures: [],
  farmPlots: [],
  outposts: [],
  hiredGuards: [],
  chats: [],
  friendRequests: [],
  clans: [],
  market: [],
  tradeHistory: [],
  allProfiles: [],
  unreadChats: 0,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<UltraSurvivalEngine | null>(null);
  const networkRef = useRef<GlobalNetworkClient | null>(null);
  const audioRef = useRef<GameAudio | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mp, setMp] = useState<MultiplayerSnapshot>(INITIAL_MP);
  const [wsConnected, setWsConnected] = useState(false);
  const [callState, setCallState] = useState<CallState>(INITIAL_CALL);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [bagOpen, setBagOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [photoSettings, setPhotoSettings] = useState<PhotoSettings>(INITIAL_PHOTO);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [weatherPreview, setWeatherPreview] = useState<WeatherType | null>(null);

  const phaseRef = useRef<GamePhase>(phase);
  const phoneOpenRef = useRef(phoneOpen);
  const bagOpenRef = useRef(bagOpen);
  const emoteOpenRef = useRef(emoteOpen);
  const photoRef = useRef(photoSettings);
  const buildModeRef = useRef(hud.buildMode);

  phaseRef.current = phase;
  phoneOpenRef.current = phoneOpen;
  bagOpenRef.current = bagOpen;
  emoteOpenRef.current = emoteOpen;
  photoRef.current = photoSettings;
  buildModeRef.current = hud.buildMode;

  const updatePhase = useCallback((next: GamePhase) => {
    setPhase(next);
    document.body.dataset.state = next;
    engineRef.current?.setPhase(next);
  }, []);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.setSettings(next);
  }, []);

  const updatePhoto = useCallback((next: PhotoSettings) => {
    setPhotoSettings(next);
    engineRef.current?.setPhotoSettings(next);
  }, []);

  const updateWeatherPreview = useCallback((next: WeatherType | null) => {
    setWeatherPreview(next);
    engineRef.current?.setWeatherPreview(next);
  }, []);

  const showTempNotice = useCallback((text: string) => {
    setPhotoNotice(text);
    window.setTimeout(() => {
      setPhotoNotice((prev) => (prev === text ? null : prev));
    }, 2600);
  }, []);

  // Mount GameAudio, GlobalNetworkClient, and UltraSurvivalEngine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new GameAudio();
    audioRef.current = audio;

    const network = new GlobalNetworkClient((signal) => {
      if (signal === 'incoming') {
        audio.startRingtone();
        setPhoneOpen(true);
      } else {
        audio.stopRingtone();
      }
    });
    networkRef.current = network;

    const syncMp = () => {
      setMp({
        ...network.state,
        players: [...network.state.players],
        structures: [...network.state.structures],
        farmPlots: [...network.state.farmPlots],
        outposts: [...network.state.outposts],
        hiredGuards: [...network.state.hiredGuards],
        chats: [...network.state.chats],
        friendRequests: [...network.state.friendRequests],
        clans: [...network.state.clans],
        market: [...network.state.market],
        tradeHistory: [...network.state.tradeHistory],
        allProfiles: [...network.state.allProfiles],
      });
      setCallState({ ...network.callState });
      setWsConnected(network.connected);
    };
    syncMp();
    const unsubNet = network.subscribe(syncMp);

    const engine = new UltraSurvivalEngine(container, network, audio, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.setSettings(INITIAL_SETTINGS);

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      document.body.dataset.state = 'playing';
      setPhase('playing');
      engine.setPhase('playing');
    } else {
      document.body.dataset.state = 'title';
      engine.setPhase('title');
    }

    return () => {
      unsubNet();
      audio.stopRingtone();
      engine.dispose();
      network.dispose();
      engineRef.current = null;
      networkRef.current = null;
      audioRef.current = null;
    };
  }, []);

  // Keep network unread counter in sync with smartphone open state
  useEffect(() => {
    networkRef.current?.setPhoneOpen(phoneOpen);
  }, [phoneOpen]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      if (typing) {
        if (e.code === 'Escape') {
          target.blur();
          if (phoneOpenRef.current) setPhoneOpen(false);
          else if (bagOpenRef.current) setBagOpen(false);
        }
        return;
      }

      if (phaseRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          const active = document.activeElement as HTMLElement | null;
          active?.blur();
          audioRef.current?.unlock();
          updatePhase('playing');
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (photoRef.current.active) {
          if (photoRef.current.recording) {
            engineRef.current?.stopRecording();
          }
          updatePhoto({ ...photoRef.current, active: false, recording: false });
          return;
        }
        if (emoteOpenRef.current) {
          setEmoteOpen(false);
          return;
        }
        if (bagOpenRef.current) {
          setBagOpen(false);
          return;
        }
        if (phoneOpenRef.current) {
          setPhoneOpen(false);
          return;
        }
        if (buildModeRef.current) {
          engineRef.current?.toggleBuildMode(false);
          return;
        }
        updatePhase(phaseRef.current === 'paused' ? 'playing' : 'paused');
        return;
      }

      if (e.code === 'KeyP') {
        e.preventDefault();
        if (photoRef.current.active) return;
        updatePhase(phaseRef.current === 'paused' ? 'playing' : 'paused');
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (e.code === 'KeyI') {
        e.preventDefault();
        setPhoneOpen(false);
        setEmoteOpen(false);
        setBagOpen((v) => !v);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        setBagOpen(false);
        setEmoteOpen(false);
        setPhoneOpen((v) => !v);
      } else if (e.code === 'KeyG') {
        e.preventDefault();
        setBagOpen(false);
        setPhoneOpen(false);
        setEmoteOpen(false);
        const nextActive = !photoRef.current.active;
        if (!nextActive && photoRef.current.recording) {
          engineRef.current?.stopRecording();
        }
        updatePhoto({ ...photoRef.current, active: nextActive, recording: false });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [updatePhase, updatePhoto]);

  const handleStartGame = useCallback(
    (playerName: string) => {
      if (playerName) {
        savePlayerName(playerName);
        networkRef.current?.sendUpdateProfile(playerName);
      }
      audioRef.current?.unlock();
      (document.activeElement as HTMLElement | null)?.blur();
      updatePhase('playing');
    },
    [updatePhase],
  );

  const handleToggleLang = useCallback(() => {
    updateSettings({ ...settings, lang: settings.lang === 'uz' ? 'en' : 'uz' });
  }, [settings, updateSettings]);

  const handleCapturePhoto = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const dataUrl = engine.captureScreenshot();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `ultra-survival-${Date.now()}.png`;
    a.click();
    showTempNotice(settings.lang === 'uz' ? 'Surat saqlandi!' : 'Photo saved!');
  }, [settings.lang, showTempNotice]);

  const handleToggleRecord = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (photoSettings.recording) {
      engine.stopRecording();
      updatePhoto({ ...photoSettings, recording: false });
      showTempNotice(settings.lang === 'uz' ? 'Video saqlandi!' : 'Video saved!');
    } else {
      const ok = engine.startRecording();
      if (ok) {
        updatePhoto({ ...photoSettings, recording: true });
      } else {
        showTempNotice(
          settings.lang === 'uz'
            ? 'Brauzer video yozuvni qo\'llab-quvvatlamaydi'
            : 'Video recording is not supported in this browser',
        );
      }
    }
  }, [photoSettings, settings.lang, showTempNotice, updatePhoto]);

  const handleExitPhoto = useCallback(() => {
    if (photoSettings.recording) {
      engineRef.current?.stopRecording();
    }
    updatePhoto({ ...photoSettings, active: false, recording: false });
  }, [photoSettings, updatePhoto]);

  const overlayOpen = phoneOpen || bagOpen || emoteOpen || photoSettings.active;

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#0a1612]">
      {/* Isolated WebGL canvas mount point */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Subtle Photo Mode vignette */}
      {photoSettings.active && photoSettings.vignette > 0 && (
        <div
          className="fixed inset-0 z-[5] pointer-events-none"
          style={{
            background: `radial-gradient(circle, rgba(0,0,0,0) 52%, rgba(0,0,0,${Math.min(0.85, photoSettings.vignette)}) 100%)`,
          }}
        />
      )}

      {photoNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 hud-surface-warm rounded-xl px-4 py-2 text-xs font-semibold text-amber-200 pointer-events-none animate-modal-in">
          {photoNotice}
        </div>
      )}

      {phase === 'title' && (
        <TitleOverlay
          lang={settings.lang}
          connected={wsConnected}
          mp={mp}
          onStart={handleStartGame}
          onToggleLang={handleToggleLang}
        />
      )}

      {phase === 'playing' && !photoSettings.active && (
        <>
          <GameHud
            lang={settings.lang}
            hud={hud}
            mp={mp}
            weatherPreview={weatherPreview}
            muted={settings.muted}
            cameraMode={settings.cameraMode}
            onSelectHotbar={(idx) => engineRef.current?.setHotbar(idx)}
            onOpenPhone={() => {
              setBagOpen(false);
              setEmoteOpen(false);
              setPhoneOpen(true);
            }}
            onOpenBag={() => {
              setPhoneOpen(false);
              setEmoteOpen(false);
              setBagOpen(true);
            }}
            onToggleBuild={() => engineRef.current?.toggleBuildMode()}
            onOpenEmote={() => {
              setPhoneOpen(false);
              setBagOpen(false);
              setEmoteOpen(true);
            }}
            onOpenPhoto={() => {
              setPhoneOpen(false);
              setBagOpen(false);
              setEmoteOpen(false);
              updatePhoto({ ...photoSettings, active: true });
            }}
            onOpenPause={() => updatePhase('paused')}
            onToggleMute={() => updateSettings({ ...settings, muted: !settings.muted })}
            onToggleCamera={() =>
              updateSettings({
                ...settings,
                cameraMode: settings.cameraMode === 'third' ? 'first' : 'third',
              })
            }
            onToggleLantern={() => engineRef.current?.toggleLantern()}
            onFarmAction={(act) => engineRef.current?.farmQuickAction(act)}
          />

          {!overlayOpen && (
            <MobileControls
              lang={settings.lang}
              hud={hud}
              onJoystick={(x, y) => engineRef.current?.setJoystick(x, y)}
              onAction={() => engineRef.current?.triggerPrimaryAction()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onJump={() => engineRef.current?.triggerJump()}
              onSprint={(active) => engineRef.current?.setSprintTouch(active)}
              onCrouch={() => engineRef.current?.toggleCrouch()}
              onToggleBuild={() => engineRef.current?.toggleBuildMode()}
              onOpenEmote={() => setEmoteOpen(true)}
              onSwimVert={(dir) => engineRef.current?.setSwimVertical(dir)}
            />
          )}

          {hud.buildMode && !phoneOpen && !bagOpen && !emoteOpen && (
            <BuildPanel
              lang={settings.lang}
              activeBuild={hud.activeBuild}
              onSelect={(piece) => engineRef.current?.setActiveBuildPiece(piece)}
              onRotate={() => engineRef.current?.rotateBuildPreview()}
              onPlace={() => engineRef.current?.placeActiveBuild()}
              onClose={() => engineRef.current?.toggleBuildMode(false)}
            />
          )}
        </>
      )}

      {phase === 'playing' && emoteOpen && (
        <EmoteWheel
          lang={settings.lang}
          onSelect={(emote) => engineRef.current?.triggerEmote(emote)}
          onClose={() => setEmoteOpen(false)}
        />
      )}

      {phase === 'playing' && bagOpen && (
        <InventoryModal
          lang={settings.lang}
          mp={mp}
          selectedCrop={hud.selectedCrop}
          lanternOn={hud.lanternOn}
          onSelectCrop={(crop) => engineRef.current?.setSelectedCrop(crop)}
          onCraft={(recipeId) => networkRef.current?.sendCraft(recipeId)}
          onConsume={(itemId) => engineRef.current?.consumeFoodItem(itemId)}
          onToggleLantern={() => engineRef.current?.toggleLantern()}
          onUpgradeStat={(stat) => engineRef.current?.upgradeStat(stat)}
          onAdoptPet={(type, name) => networkRef.current?.sendAdoptPet(type, name)}
          onClose={() => setBagOpen(false)}
        />
      )}

      {phase === 'playing' && phoneOpen && networkRef.current && (
        <Smartphone
          mp={mp}
          hud={hud}
          callState={callState}
          settings={settings}
          network={networkRef.current}
          weatherPreview={weatherPreview}
          onSetWeatherPreview={updateWeatherPreview}
          onUpdateSettings={updateSettings}
          onRallyRaid={(outpostId) => engineRef.current?.rallyRaidOutpost(outpostId)}
          onOpenPhoto={() => {
            setPhoneOpen(false);
            updatePhoto({ ...photoSettings, active: true });
          }}
          onClose={() => setPhoneOpen(false)}
        />
      )}

      {phase === 'playing' && photoSettings.active && (
        <PhotoModeBar
          lang={settings.lang}
          settings={photoSettings}
          onChange={updatePhoto}
          onCapture={handleCapturePhoto}
          onToggleRecord={handleToggleRecord}
          onClose={handleExitPhoto}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          lang={settings.lang}
          hud={hud}
          onResume={() => updatePhase('playing')}
          onRespawn={() => {
            engineRef.current?.respawnPlayer();
            updatePhase('playing');
          }}
          onTitle={() => {
            setPhoneOpen(false);
            setBagOpen(false);
            setEmoteOpen(false);
            updateWeatherPreview(null);
            updatePhoto({ ...photoSettings, active: false, recording: false });
            updatePhase('title');
          }}
        />
      )}

      <RotateHint lang={settings.lang} />
    </div>
  );
}

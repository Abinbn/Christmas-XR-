import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import * as xb from 'xrblocks';
import {HolidayAudioEngine} from './audio/HolidayAudioEngine.ts';
import {
  createStarterRoomState,
  INSTRUCTION_PAPERS,
  ROOM_LIGHTING_MODES,
  STORAGE_AUDIO_PREFS_KEY,
  STORAGE_TUTORIAL_SEEN_KEY,
  THEME_CONFIGS,
} from './constants.ts';
import {CabinEnvironment} from './environment/CabinEnvironment.ts';
import {ChristmasTree} from './environment/ChristmasTree.ts';
import {DiningSet} from './environment/DiningSet.ts';
import {FIRE_INTENSITY_LABELS, Fireplace} from './environment/Fireplace.ts';
import {OrnamentBox} from './environment/OrnamentBox.ts';
import {SparkleSystem} from './fx/SparkleSystem.ts';
import {getDeviceProfile} from './perf/deviceProfile.ts';
import {OrnamentFactory} from './ornaments/OrnamentFactory.ts';
import {OrnamentManager} from './ornaments/OrnamentManager.ts';
import {PlayerLocomotion} from './player/PlayerLocomotion.ts';
import {
  buildShareUrl,
  decodeRoomCode,
  encodeRoomCode,
  getCuratedShowcaseRooms,
  getRoomCodeFromCurrentUrl,
  loadSavedRooms,
  saveRoomToLocalGallery,
} from './storage/RoomCodec.ts';
import {createProceduralTextureSet, ProceduralTextureSet} from './textures.ts';
import {
  HolidayRoomState,
  HolidayThemeId,
  LightPattern,
  OrnamentKind,
  RoomLightingMode,
  SavedRoomEntry,
  TopperKind,
} from './types.ts';
import {HolidayStudioUI} from './ui/HolidayStudioUI.ts';
import {HudOverlay} from './ui/HudOverlay.ts';
import {LeftSettingsPopup} from './ui/LeftSettingsPopup.ts';

function detectSoftwareGl(renderer: xb.SupportedRenderer): boolean {
  try {
    const gl = (renderer as THREE.WebGLRenderer).getContext?.();
    if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HolidaySandbox extends xb.Script {
  private textures!: ProceduralTextureSet;
  private cabin!: CabinEnvironment;
  private tree!: ChristmasTree;
  private fireplace!: Fireplace;
  private ornamentBox!: OrnamentBox;
  private diningSet!: DiningSet;
  private sparkles!: SparkleSystem;
  private factory!: OrnamentFactory;
  private ornamentManager!: OrnamentManager;
  private audio = new HolidayAudioEngine();
  private locomotion!: PlayerLocomotion;
  private studioUI!: HolidayStudioUI;
  private leftSettings!: LeftSettingsPopup;
  private hud!: HudOverlay;

  private envTexture: THREE.Texture | null = null;
  private frameEmaMs = 16;
  private perfCheckSeconds = 0;
  private tutorialTimers: ReturnType<typeof setTimeout>[] = [];
  private vrFog = new THREE.FogExp2(0x162235, 0.042);
  private vrBgColor = new THREE.Color(0x162235);
  private hemiLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;

  private roomName = 'My Alpine Hearth';
  private activeTheme: HolidayThemeId = 'classic';
  private activeTopper: TopperKind = 'star';
  private activeLightMode: LightPattern = 'twinkle';
  private activeRoomLighting: RoomLightingMode = 'cabin_full';
  private lightBrightness = 0.85;
  private isARMode = false;

  init() {
    this.textures = createProceduralTextureSet();
    this.setupLightingAndEnvironment();

    this.locomotion = new PlayerLocomotion(() => {
      this.syncAllUI();
    });

    this.cabin = new CabinEnvironment(this.textures);
    this.tree = new ChristmasTree();
    this.fireplace = new Fireplace(this.textures, (level, worldPos) => {
      this.audio.unlock();
      this.sparkles.emitBurst(worldPos, 0xff9a3c, 16 + level * 8);
      this.audio.playSparkleChime(worldPos);
      const label = FIRE_INTENSITY_LABELS[level] ?? 'Crackling Hearth';
      this.hud?.showToast(`Fireplace: ${label}`);
      this.studioUI?.setStatus(`Fireplace stoked to ${label}!`);
    });

    this.ornamentBox = new OrnamentBox(this.textures, (opened, firstTime, worldPos) => {
      this.audio.unlock();
      this.sparkles.emitBurst(worldPos, THEME_CONFIGS[this.activeTheme].sparkleColor, opened ? 24 : 10);
      this.audio.playSparkleChime(worldPos);
      if (firstTime) {
        const pts = this.ornamentBox.getInteriorSpawnWorldPositions(8);
        this.ornamentManager.spawnBoxAssortment(this.activeTheme, pts);
        this.hud?.showToast('Crate unboxed! Drag ornaments onto any branch or into stockings.');
        this.studioUI?.setStatus('Unboxed 8 ornaments! Grab and drag them anywhere onto the tree.');
      } else {
        this.studioUI?.setStatus(opened ? 'Ornament crate opened.' : 'Ornament crate closed.');
      }
    });

    this.diningSet = new DiningSet(
      this.textures,
      (seat) => {
        this.audio.unlock();
        if (this.locomotion.getPose() === 'sitting') {
          this.locomotion.standUp();
          this.hud?.showToast('Stood up from dining chair.');
        } else {
          this.locomotion.sitAt(seat.seatWorldPos, seat.lookTargetWorldPos);
          this.hud?.showToast('Seated at dining table — press F or Space to stand.');
        }
      },
      (paperIdx) => {
        this.audio.unlock();
        this.hud?.showPaper(paperIdx);
        const title = INSTRUCTION_PAPERS[paperIdx]?.title ?? 'Cabin Guide';
        this.studioUI?.setStatus(`Reading guide paper: ${title}`);
      }
    );

    this.sparkles = new SparkleSystem(getDeviceProfile().sparklePoolSize);
    this.factory = new OrnamentFactory(this.textures);

    this.ornamentManager = new OrnamentManager(
      this.factory,
      this.sparkles,
      this.audio,
      () => this.syncAllUI(),
      (msg) => {
        this.studioUI?.setStatus(msg);
        this.hud?.showToast(msg);
      },
      (litCount) => {
        this.fireplace.setLitCandleCount(litCount);
      }
    );

    this.add(
      this.cabin,
      this.tree,
      this.fireplace,
      this.ornamentBox,
      this.diningSet,
      this.sparkles,
      this.ornamentManager
    );

    const treeAnchors = this.tree.getAnchorsWorld();
    const mantelAnchors = this.fireplace.getAnchorsWorld();
    this.ornamentManager.setAnchors(treeAnchors, mantelAnchors);
    this.ornamentManager.setPlacementTargets({
      treeMeshes: this.tree.getRayTargets(),
      mantelMeshes: this.fireplace.getRayTargets(),
      tableMeshes: this.diningSet.getTableRayTargets(),
      clampOutOfChimney: (pos, radius) => this.fireplace.clampWorldOutOfChimney(pos, radius),
    });
    this.audio.setFirePosition(this.fireplace.getFireWorldPosition());

    this.loadAudioPrefs();
    this.setupUI();
    this.loadInitialRoom();
    this.applyXRMode(false);
    this.setRoomLightingMode(this.activeRoomLighting);
    this.maybeShowFirstRunTutorial();
  }

  /**
   * One-time, three-step onboarding toast sequence. Pinch-to-grab is the
   * core gesture but is not discoverable on its own, so spell it out
   * (with the desktop click-drag equivalent) exactly once per browser.
   */
  private maybeShowFirstRunTutorial() {
    try {
      if (localStorage.getItem(STORAGE_TUTORIAL_SEEN_KEY)) return;
      localStorage.setItem(STORAGE_TUTORIAL_SEEN_KEY, '1');
    } catch {
      return; // storage unavailable (private mode…) — skip rather than nag every load
    }
    const steps: {at: number; text: string}[] = [
      {
        at: 1200,
        text: '👋 Welcome to Christmas XR! Pinch thumb + index finger — or click-drag — to grab an ornament.',
      },
      {
        at: 8400,
        text: 'Release on a branch to hang it (ornaments swing with real physics). Candles belong on the mantel.',
      },
      {
        at: 15600,
        text: 'Drag to look around · WASD to move · F to sit at the table. Love your tree? Share it with "Share & Gallery Code".',
      },
    ];
    for (const step of steps) {
      const timer = setTimeout(() => this.hud?.showToast(step.text, 6800), step.at);
      this.tutorialTimers.push(timer);
    }
  }

  /**
   * Runtime backstop for handsets/headset browsers that still miss their
   * frame budget: if the smoothed frame time stays above ~26 ms, step the
   * pixel ratio down (floor 1). Paused while presenting in XR — there the
   * headset runtime owns the framebuffer scale and comfort rules.
   */
  private adaptPixelRatio(dt: number) {
    this.frameEmaMs = this.frameEmaMs * 0.95 + dt * 1000 * 0.05;
    this.perfCheckSeconds += dt;
    if (this.perfCheckSeconds < 2.5) return;
    this.perfCheckSeconds = 0;
    if (this.frameEmaMs <= 26) return;
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    if (!renderer || renderer.xr?.isPresenting) return;
    const current = renderer.getPixelRatio();
    if (current > 1) renderer.setPixelRatio(Math.max(1, current - 0.25));
  }

  private setupLightingAndEnvironment() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl(renderer);
    const profile = getDeviceProfile();

    if ('toneMapping' in renderer) {
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : profile.maxPixelRatio)
      );
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.shadowMap.type = THREE.BasicShadowMap;
      const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() ?? 4;
      this.textures.applyAnisotropy(isSoftwareGl ? 1 : Math.min(maxAniso, profile.maxAnisotropy));

      const pmrem = new THREE.PMREMGenerator(renderer);
      this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      xb.core.scene.environment = this.envTexture;
      pmrem.dispose();
    }

    const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x6b432b, 1.55);
    this.hemiLight = hemi;
    this.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe4be, 1.95);
    keyLight.position.set(-1.6, 3.4, 2.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 10;
    keyLight.shadow.camera.left = -2.8;
    keyLight.shadow.camera.right = 2.8;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -2.8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.keyLight = keyLight;
    this.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x98c4ff, 0.85);
    rimLight.position.set(-2.4, 2.2, -2.5);
    this.rimLight = rimLight;
    this.add(rimLight);
  }

  private setupUI() {
    this.studioUI = new HolidayStudioUI({
      onSelectTheme: (theme, restyleExisting) => {
        this.audio.unlock();
        this.setTheme(theme, restyleExisting);
      },
      onSelectTopper: (topper) => {
        this.audio.unlock();
        this.setTopper(topper);
      },
      onSpawnOrnament: (kind) => {
        this.audio.unlock();
        this.spawnOrnament(kind);
      },
      onClearOrnaments: () => {
        this.audio.unlock();
        this.ornamentManager.clearAll(true);
        this.studioUI.setStatus('Cleared ornaments. Tap any ornament or unbox the crate!');
      },
      onResetStarter: () => {
        this.audio.unlock();
        const starter = createStarterRoomState(this.activeTheme);
        this.applyRoomState(starter, 'Loaded classic starter arrangement.');
      },
      onSelectLightMode: (mode) => {
        this.audio.unlock();
        this.setLightSettings(mode, this.lightBrightness);
      },
      onSelectRoomLighting: (mode) => {
        this.audio.unlock();
        this.setRoomLightingMode(mode);
      },
      onBrightnessChange: (val) => {
        this.audio.unlock();
        this.setLightSettings(this.activeLightMode, val);
      },
      onToggleMusic: (enabled) => {
        this.audio.unlock();
        this.audio.setMusicEnabled(enabled);
        this.saveAudioPrefs();
        this.syncAllUI();
        this.studioUI.setStatus(
          enabled
            ? `Playing carol chimes: ${this.audio.getCurrentTrackTitle()}`
            : 'Carol music muted.'
        );
      },
      onNextTrack: () => {
        this.audio.unlock();
        this.audio.setMusicEnabled(true);
        const title = this.audio.nextCarolTrack();
        this.studioUI.setAudioState(true, this.audio.isSfxEnabled(), this.audio.getMasterVolume());
        this.syncAllUI();
        this.studioUI.setStatus(`Now playing: ${title}`);
      },
      onToggleSfx: (enabled) => {
        this.audio.unlock();
        this.audio.setSfxEnabled(enabled);
        this.saveAudioPrefs();
        this.studioUI.setStatus(
          enabled ? 'Spatial hearth & glass chimes enabled.' : 'Spatial SFX muted.'
        );
      },
      onVolumeChange: (val) => {
        this.audio.unlock();
        this.audio.setMasterVolume(val);
        this.saveAudioPrefs();
      },
      onToggleXRMode: () => {
        this.audio.unlock();
        this.applyXRMode(!this.isARMode);
      },
      onSaveRoom: () => {
        this.audio.unlock();
        const shareUrl = this.saveAndBuildShareLink();
        this.leftSettings.setShareLinkPreview(shareUrl);
        this.leftSettings.showFeedback('Saved to local gallery & copied share link!');
        this.studioUI.setStatus(`Saved "${this.roomName}" to your gallery!`);
      },
      onCopyShareLink: () => {
        this.audio.unlock();
        const shareUrl = buildShareUrl(encodeRoomCode(this.exportRoomState()));
        this.leftSettings.setShareLinkPreview(shareUrl);
        void navigator.clipboard?.writeText(shareUrl).catch(() => {});
        this.studioUI.setStatus('Share link copied! Open left Settings to view or paste codes.');
      },
      onOpenShareDrawer: () => {
        this.audio.unlock();
        this.leftSettings.setOpen(true);
        this.studioUI.setStatus('Settings popup opened on the left side.');
      },
      onCapturePostcard: () => {
        this.audio.unlock();
        this.downloadPostcard();
      },
      onLoadGalleryEntry: (entry) => {
        this.audio.unlock();
        const decoded = decodeRoomCode(entry.code);
        if (decoded) {
          this.applyRoomState(decoded, `Loaded "${entry.name}" by ${entry.author}`);
        }
      },
    });
    this.add(this.studioUI);

    this.leftSettings = new LeftSettingsPopup({
      getRoomName: () => this.roomName,
      onRoomNameChange: (name) => {
        this.roomName = name || 'My Alpine Hearth';
      },
      onToggleMusic: (enabled) => {
        this.audio.unlock();
        this.audio.setMusicEnabled(enabled);
        this.saveAudioPrefs();
        this.studioUI.setAudioState(enabled, this.audio.isSfxEnabled(), this.audio.getMasterVolume());
        this.syncAllUI();
      },
      onNextTrack: () => {
        this.audio.unlock();
        this.audio.setMusicEnabled(true);
        const title = this.audio.nextCarolTrack();
        this.saveAudioPrefs();
        this.studioUI.setAudioState(true, this.audio.isSfxEnabled(), this.audio.getMasterVolume());
        this.syncAllUI();
        return title;
      },
      onToggleSfx: (enabled) => {
        this.audio.unlock();
        this.audio.setSfxEnabled(enabled);
        this.saveAudioPrefs();
        this.studioUI.setAudioState(this.audio.isMusicEnabled(), enabled, this.audio.getMasterVolume());
        this.syncAllUI();
      },
      onVolumeChange: (val) => {
        this.audio.unlock();
        this.audio.setMasterVolume(val);
        this.saveAudioPrefs();
        this.studioUI.setAudioState(this.audio.isMusicEnabled(), this.audio.isSfxEnabled(), val);
      },
      onToggleXRMode: () => {
        this.audio.unlock();
        this.applyXRMode(!this.isARMode);
        return this.isARMode;
      },
      onSelectTheme: (theme) => {
        this.audio.unlock();
        this.setTheme(theme, true);
      },
      onSelectLightMode: (mode) => {
        this.audio.unlock();
        this.setLightSettings(mode, this.lightBrightness);
      },
      onSelectRoomLighting: (mode) => {
        this.audio.unlock();
        this.setRoomLightingMode(mode);
      },
      onUnboxOrRefill: () => {
        this.audio.unlock();
        this.unboxOrRefillCrate();
      },
      onToggleSitChair: () => {
        this.audio.unlock();
        this.toggleSitAtTable();
      },
      onSaveCurrent: () => this.saveAndBuildShareLink(),
      onImportCode: (raw) => {
        this.audio.unlock();
        const decoded = decodeRoomCode(raw);
        if (!decoded) return false;
        this.applyRoomState(decoded, `Loaded shared space "${decoded.name}"!`);
        return true;
      },
      onDownloadPostcard: () => {
        this.audio.unlock();
        this.downloadPostcard();
      },
    });

    this.hud = new HudOverlay({
      onToggleCrouch: () => {
        this.audio.unlock();
        this.locomotion.toggleCrouch();
      },
      onJump: () => {
        this.audio.unlock();
        this.locomotion.jump();
      },
      onToggleSit: () => {
        this.audio.unlock();
        this.toggleSitAtTable();
      },
      onCycleRoomLighting: () => {
        this.audio.unlock();
        const idx = ROOM_LIGHTING_MODES.findIndex((m) => m.mode === this.activeRoomLighting);
        const next = ROOM_LIGHTING_MODES[(idx + 1) % ROOM_LIGHTING_MODES.length];
        this.setRoomLightingMode(next.mode);
      },
    });

    this.studioUI.setAudioState(
      this.audio.isMusicEnabled(),
      this.audio.isSfxEnabled(),
      this.audio.getMasterVolume()
    );
    this.refreshGallery();
  }

  private unboxOrRefillCrate() {
    if (!this.ornamentBox.isOpened()) {
      this.ornamentBox.setOpened(true);
    } else {
      const pts = this.ornamentBox.getInteriorSpawnWorldPositions(6);
      this.ornamentManager.spawnBoxAssortment(this.activeTheme, pts);
      const center = this.ornamentBox.getBoxWorldCenter();
      this.sparkles.emitBurst(center, THEME_CONFIGS[this.activeTheme].sparkleColor, 20);
      this.audio.playSparkleChime(center);
      this.hud?.showToast('Refilled cardboard crate with 6 fresh ornaments!');
    }
  }

  private toggleSitAtTable() {
    if (this.locomotion.getPose() === 'sitting') {
      this.locomotion.standUp();
      this.hud?.showToast('Stood up from dining chair.');
    } else {
      const seat = this.diningSet.getChairSeat(0);
      this.locomotion.sitAt(seat.seatWorldPos, seat.lookTargetWorldPos);
      this.hud?.showToast('Seated at dining table — press F or Space to stand.');
    }
  }

  private loadInitialRoom() {
    const urlCode = getRoomCodeFromCurrentUrl();
    if (urlCode) {
      const decoded = decodeRoomCode(urlCode);
      if (decoded) {
        this.applyRoomState(decoded, `Opened shared room "${decoded.name}"!`);
        return;
      }
    }
    const starter = createStarterRoomState('classic');
    this.applyRoomState(
      starter,
      'Unbox the crate, touch candle tips to light, or click chairs/papers!'
    );
  }

  private setTheme(theme: HolidayThemeId, restyleExisting: boolean) {
    this.activeTheme = theme;
    this.tree.applyThemeColors(theme);
    this.fireplace.applyThemeColors(theme);
    if (restyleExisting) {
      this.ornamentManager.rethemeAll(theme);
    }
    this.syncAllUI();
    this.studioUI.setStatus(`Theme set to ${THEME_CONFIGS[theme].label}.`);
  }

  private setTopper(topper: TopperKind) {
    this.activeTopper = topper;
    this.tree.setTopper(topper);
    const topperWorld = new THREE.Vector3(0, 2.1, 0).add(this.tree.position);
    this.sparkles.emitBurst(topperWorld, THEME_CONFIGS[this.activeTheme].sparkleColor, 30);
    this.audio.playSparkleChime(topperWorld);
    this.syncAllUI();
    this.studioUI.setStatus(`Crowned tree with ${topper} topper!`);
  }

  private spawnOrnament(kind: OrnamentKind) {
    this.ornamentManager.spawnOrnament(kind, this.activeTheme);
    this.studioUI.setStatus(`Added ${kind.replace('_', ' ')} — drag anywhere to place!`);
  }

  private setLightSettings(mode: LightPattern, brightness: number) {
    this.activeLightMode = mode;
    this.lightBrightness = brightness;
    this.tree.setLightSettings(mode, brightness);
    this.fireplace.setLightSettings(mode, brightness);
    this.syncAllUI();
  }

  private setRoomLightingMode(mode: RoomLightingMode) {
    this.activeRoomLighting = mode;
    this.cabin.setLightingMode(mode);
    this.fireplace.setRoomLightingMode(mode);

    if (this.hemiLight && this.keyLight && this.rimLight) {
      if (mode === 'cabin_full') {
        this.hemiLight.intensity = 1.55;
        this.keyLight.intensity = 1.95;
        this.rimLight.intensity = 0.85;
      } else if (mode === 'hanging_lamp') {
        this.hemiLight.intensity = 0.68;
        this.keyLight.intensity = 0.42;
        this.rimLight.intensity = 0.45;
      } else {
        // Candlelight & Fireplace glow only
        this.hemiLight.intensity = 0.36;
        this.keyLight.intensity = 0.14;
        this.rimLight.intensity = 0.48;
      }
    }

    const label = ROOM_LIGHTING_MODES.find((r) => r.mode === mode)?.label ?? mode;
    this.hud?.showToast(`Room Lighting: ${label}`);
    this.studioUI?.setStatus(`Room lighting set to ${label}.`);
    this.syncAllUI();
  }

  private applyXRMode(isAR: boolean) {
    this.isARMode = isAR;
    this.cabin.setPassthroughMode(isAR);

    if (isAR) {
      xb.core.scene.fog = null;
      xb.core.scene.background = null;
      this.studioUI.setStatus('AR Passthrough active — decorating in your real room.');
    } else {
      xb.core.scene.fog = this.vrFog;
      xb.core.scene.background = this.vrBgColor;
      this.studioUI.setStatus('Alpine Cabin VR active.');
    }

    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    if (renderer?.shadowMap?.enabled) {
      renderer.shadowMap.needsUpdate = true;
    }
    this.syncAllUI();
  }

  private exportRoomState(): HolidayRoomState {
    return {
      version: 1,
      name: this.roomName,
      theme: this.activeTheme,
      topper: this.activeTopper,
      lightMode: this.activeLightMode,
      lightBrightness: this.lightBrightness,
      roomLighting: this.activeRoomLighting,
      ornaments: this.ornamentManager.exportOrnaments(),
    };
  }

  private applyRoomState(state: HolidayRoomState, statusMessage: string) {
    this.roomName = state.name;
    this.activeTheme = state.theme;
    this.activeTopper = state.topper;
    this.activeLightMode = state.lightMode;
    this.lightBrightness = state.lightBrightness;
    this.activeRoomLighting = state.roomLighting ?? 'cabin_full';

    this.tree.applyThemeColors(state.theme);
    this.fireplace.applyThemeColors(state.theme);
    this.tree.setTopper(state.topper);
    this.tree.setLightSettings(state.lightMode, state.lightBrightness);
    this.fireplace.setLightSettings(state.lightMode, state.lightBrightness);
    this.ornamentManager.loadOrnaments(state.ornaments);
    this.setRoomLightingMode(this.activeRoomLighting);

    this.syncAllUI();
    this.studioUI.setStatus(statusMessage);
  }

  private saveAndBuildShareLink(): string {
    const state = this.exportRoomState();
    const entry = saveRoomToLocalGallery(state);
    this.refreshGallery();
    const shareUrl = buildShareUrl(entry.code);
    void navigator.clipboard?.writeText(shareUrl).catch(() => {});
    return shareUrl;
  }

  private refreshGallery() {
    const saved = loadSavedRooms();
    const showcase = getCuratedShowcaseRooms();
    const combined = [...saved.slice(0, 2), ...showcase].slice(0, 6);
    this.studioUI.updateGalleryEntries(combined);
  }

  private syncAllUI() {
    const pose = this.locomotion?.getPose() ?? 'standing';
    this.studioUI?.syncState({
      theme: this.activeTheme,
      topper: this.activeTopper,
      lightMode: this.activeLightMode,
      roomLighting: this.activeRoomLighting,
      lightBrightness: this.lightBrightness,
      ornamentCount: this.ornamentManager.getCount(),
      isAR: this.isARMode,
      trackTitle: this.audio.getCurrentTrackTitle(),
    });
    this.leftSettings?.syncState({
      musicOn: this.audio.isMusicEnabled(),
      sfxOn: this.audio.isSfxEnabled(),
      volume: this.audio.getMasterVolume(),
      trackTitle: this.audio.getCurrentTrackTitle(),
      isAR: this.isARMode,
      theme: this.activeTheme,
      lightMode: this.activeLightMode,
      roomLighting: this.activeRoomLighting,
      pose,
      roomName: this.roomName,
    });
    this.hud?.syncPose(pose);
    this.hud?.syncRoomLighting(this.activeRoomLighting);
  }

  private downloadPostcard() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer;
    if (!renderer || !renderer.domElement) return;

    try {
      renderer.render(xb.core.scene, xb.core.camera);
      const srcCanvas = renderer.domElement;

      const out = document.createElement('canvas');
      out.width = 1280;
      out.height = 720;
      const ctx = out.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#13241a';
      ctx.fillRect(0, 0, out.width, out.height);

      const pad = 26;
      const drawW = out.width - pad * 2;
      const drawH = out.height - pad * 2 - 58;
      ctx.drawImage(srcCanvas, pad, pad, drawW, drawH);

      ctx.strokeStyle = '#e5b84b';
      ctx.lineWidth = 4;
      ctx.strokeRect(pad, pad, drawW, drawH);

      ctx.fillStyle = '#f8f2e4';
      ctx.font = 'bold 28px "Google Sans", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`Season's Greetings from "${this.roomName}"`, pad + 8, out.height - 26);

      ctx.fillStyle = '#e5b84b';
      ctx.font = '600 18px "Google Sans", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `Christmas XR • ${THEME_CONFIGS[this.activeTheme].label} • ${this.ornamentManager.getCount()} Ornaments`,
        out.width - pad - 8,
        out.height - 28
      );

      const link = document.createElement('a');
      link.download = `hearth-and-pine-postcard.png`;
      link.href = out.toDataURL('image/png');
      link.click();
      this.studioUI.setStatus('Festive postcard PNG downloaded for sharing!');
    } catch {
      this.studioUI.setStatus('Postcard capture unavailable in current XR view.');
    }
  }

  private loadAudioPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_AUDIO_PREFS_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as {music?: boolean; sfx?: boolean; volume?: number};
      if (typeof p.music === 'boolean') this.audio.setMusicEnabled(p.music);
      if (typeof p.sfx === 'boolean') this.audio.setSfxEnabled(p.sfx);
      if (typeof p.volume === 'number') this.audio.setMasterVolume(p.volume);
    } catch {
      // ignore
    }
  }

  private saveAudioPrefs() {
    try {
      localStorage.setItem(
        STORAGE_AUDIO_PREFS_KEY,
        JSON.stringify({
          music: this.audio.isMusicEnabled(),
          sfx: this.audio.isSfxEnabled(),
          volume: this.audio.getMasterVolume(),
        })
      );
    } catch {
      // ignore
    }
  }

  onKeyDown(event: xb.KeyEvent) {
    if (event.code === 'KeyF') {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
        this.toggleSitAtTable();
        return;
      }
    }
    this.locomotion?.handleKeyDown(event.code);
  }

  onKeyUp(event: xb.KeyEvent) {
    this.locomotion?.handleKeyUp(event.code);
  }

  onSelectStart() {
    this.audio.unlock();
  }

  update() {
    const dt = Math.min(xb.getDeltaTime() || 0.016, 0.05);
    this.adaptPixelRatio(dt);
    const elapsed = xb.getElapsedTime();

    this.locomotion.update(dt, this.isARMode);
    this.cabin.update(dt, elapsed);
    this.tree.update(elapsed);
    this.fireplace.update(elapsed);
    this.ornamentBox.update(dt);
    this.ornamentManager.step(dt, elapsed);
    this.sparkles.update(dt, elapsed);
    this.audio.update(xb.core.camera);
  }

  dispose() {
    for (const timer of this.tutorialTimers) clearTimeout(timer);
    this.tutorialTimers = [];
    this.audio.dispose();
    this.leftSettings?.dispose();
    this.hud?.dispose();
    this.cabin?.dispose();
    this.tree?.dispose();
    this.fireplace?.dispose();
    this.ornamentBox?.dispose();
    this.diningSet?.dispose();
    this.sparkles?.dispose();
    this.factory?.dispose();
    this.textures?.dispose();
    this.envTexture?.dispose();
  }
}

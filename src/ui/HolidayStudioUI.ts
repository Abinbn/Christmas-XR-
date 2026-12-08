import * as xb from 'xrblocks';
import {
  LIGHT_PATTERNS,
  ORNAMENT_CATALOG,
  ROOM_LIGHTING_MODES,
  STUDIO_CARD_POS,
  STUDIO_CARD_YAW,
  THEME_CONFIGS,
  TOPPER_CATALOG,
} from '../constants.ts';
import {
  HolidayThemeId,
  LightPattern,
  OrnamentKind,
  RoomLightingMode,
  SavedRoomEntry,
  TopperKind,
} from '../types.ts';

export interface StudioCallbacks {
  onSelectTheme: (theme: HolidayThemeId, restyleExisting: boolean) => void;
  onSelectTopper: (topper: TopperKind) => void;
  onSpawnOrnament: (kind: OrnamentKind) => void;
  onClearOrnaments: () => void;
  onResetStarter: () => void;
  onSelectLightMode: (mode: LightPattern) => void;
  onSelectRoomLighting: (mode: RoomLightingMode) => void;
  onBrightnessChange: (value: number) => void;
  onToggleMusic: (enabled: boolean) => void;
  onNextTrack: () => void;
  onToggleSfx: (enabled: boolean) => void;
  onVolumeChange: (value: number) => void;
  onToggleXRMode: () => void;
  onSaveRoom: () => void;
  onCopyShareLink: () => void;
  onOpenShareDrawer: () => void;
  onCapturePostcard: () => void;
  onLoadGalleryEntry: (entry: SavedRoomEntry) => void;
}

type StudioTab = 'decorate' | 'lights' | 'gallery';

const ACTIVE_BTN_BG = '#e5b84b';
const ACTIVE_BTN_FG = '#181410';
const IDLE_BTN_BG = 'rgba(255, 255, 255, 0.1)';
const IDLE_BTN_FG = '#f0f1f5';
const SUBPANEL_BG = 'rgba(255, 255, 255, 0.055)';

export class HolidayStudioUI extends xb.Script {
  readonly card: xb.UICard;
  private activeTab: StudioTab = 'decorate';

  private tabButtons: Record<StudioTab, xb.UIButton>;
  private tabPanels: Record<StudioTab, xb.UIPanel>;

  private themeButtons: Record<HolidayThemeId, xb.UIButton>;
  private topperButtons: Record<TopperKind, xb.UIButton>;
  private lightModeButtons: Record<LightPattern, xb.UIButton>;
  private roomLightingButtons: Record<RoomLightingMode, xb.UIButton>;

  private brightnessSlider: xb.UISlider;
  private brightnessLabel: xb.UIText;
  private volumeSlider: xb.UISlider;
  private volumeLabel: xb.UIText;
  private musicToggle: xb.UIToggle;
  private sfxToggle: xb.UIToggle;
  private trackButton: xb.UIButton;
  private xrModeButton: xb.UIButton;

  private statusText: xb.UIText;
  private countBadge: xb.UIText;

  private gallerySlots: {button: xb.UIButton; entry: SavedRoomEntry | null}[] = [];

  constructor(private callbacks: StudioCallbacks) {
    super();
    this.name = 'Holiday Decorator Studio Card';

    this.countBadge = new xb.UIText({
      text: '15 items • Classic',
      style: {
        fontSize: 15,
        color: '#e5b84b',
        textAlign: 'right',
      },
    });

    this.statusText = new xb.UIText({
      text: 'Unbox the crate on the left, or drag any ornament onto the tree & stockings.',
      style: {
        width: '100%',
        fontSize: 14,
        lineHeight: 1.3,
        color: '#c9cdd6',
        textAlign: 'center',
      },
    });

    this.tabButtons = {
      decorate: this.makePillButton('Decorate', 'auto_awesome', () =>
        this.switchTab('decorate')
      ),
      lights: this.makePillButton('Lights & Audio', 'wb_twilight', () =>
        this.switchTab('lights')
      ),
      gallery: this.makePillButton('Gallery', 'collections', () =>
        this.switchTab('gallery')
      ),
    };

    // --- TAB 1: DECORATE ---
    this.themeButtons = {
      classic: this.makePillButton('Classic', undefined, () =>
        this.callbacks.onSelectTheme('classic', true)
      ),
      winter: this.makePillButton('Winter', undefined, () =>
        this.callbacks.onSelectTheme('winter', true)
      ),
      whimsical: this.makePillButton('Whimsical', undefined, () =>
        this.callbacks.onSelectTheme('whimsical', true)
      ),
    };

    this.topperButtons = {
      star: this.makePillButton('Star', 'star', () =>
        this.callbacks.onSelectTopper('star')
      ),
      crystal: this.makePillButton('Crystal', 'diamond', () =>
        this.callbacks.onSelectTopper('crystal')
      ),
      ribbon: this.makePillButton('Bow', 'redeem', () =>
        this.callbacks.onSelectTopper('ribbon')
      ),
    };

    const ornRow1 = ORNAMENT_CATALOG.slice(0, 5).map((item) =>
      this.makeOrnamentSpawnButton(item.kind, item.label, item.icon)
    );
    const ornRow2 = ORNAMENT_CATALOG.slice(5, 10).map((item) =>
      this.makeOrnamentSpawnButton(item.kind, item.label, item.icon)
    );

    const decoratePanel = new xb.UIPanel({
      style: {width: '100%', flexDirection: 'column', gap: 10},
      children: [
        this.sectionLabel('Theme Collection (Restyles Tree & Lights)'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 8},
          children: [
            this.themeButtons.classic,
            this.themeButtons.winter,
            this.themeButtons.whimsical,
          ],
        }),
        this.sectionLabel('Tree Topper'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 8},
          children: TOPPER_CATALOG.map((t) => this.topperButtons[t.kind]),
        }),
        this.sectionLabel('Add Ornaments & Mantel Decor'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: ornRow1,
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: ornRow2,
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 8},
          children: [
            this.makeActionButton('Starter Tree', 'restart_alt', () =>
              this.callbacks.onResetStarter()
            ),
            this.makeActionButton('Clear All', 'delete_outline', () =>
              this.callbacks.onClearOrnaments()
            ),
          ],
        }),
      ],
    });

    // --- TAB 2: LIGHTS & AUDIO ---
    this.roomLightingButtons = {
      cabin_full: this.makePillButton('Full Room', undefined, () =>
        this.callbacks.onSelectRoomLighting('cabin_full')
      ),
      hanging_lamp: this.makePillButton('Lamp', undefined, () =>
        this.callbacks.onSelectRoomLighting('hanging_lamp')
      ),
      candle_hearth: this.makePillButton('Candlelight', undefined, () =>
        this.callbacks.onSelectRoomLighting('candle_hearth')
      ),
    };

    this.lightModeButtons = {
      twinkle: this.makePillButton('Twinkle', undefined, () =>
        this.callbacks.onSelectLightMode('twinkle')
      ),
      steady: this.makePillButton('Steady', undefined, () =>
        this.callbacks.onSelectLightMode('steady')
      ),
      chase: this.makePillButton('Chase', undefined, () =>
        this.callbacks.onSelectLightMode('chase')
      ),
      hearth: this.makePillButton('Hearth', undefined, () =>
        this.callbacks.onSelectLightMode('hearth')
      ),
    };

    this.brightnessLabel = new xb.UIText({
      text: '85%',
      style: {fontSize: 16, fontWeight: 'bold', color: '#f0f1f5'},
    });
    this.brightnessSlider = new xb.UISlider({
      ariaLabel: 'Fairy light brightness',
      min: 0.1,
      max: 1,
      step: 0.05,
      value: 0.85,
      style: {width: '100%', height: 34},
      onInput: (val) => {
        this.brightnessLabel.text = `${Math.round(val * 100)}%`;
        this.callbacks.onBrightnessChange(val);
      },
    });

    this.musicToggle = new xb.UIToggle({
      ariaLabel: 'Carol music box',
      checked: true,
      onChange: (checked) => this.callbacks.onToggleMusic(checked),
    });

    this.sfxToggle = new xb.UIToggle({
      ariaLabel: 'Spatial hearth & chimes',
      checked: true,
      onChange: (checked) => this.callbacks.onToggleSfx(checked),
    });

    this.trackButton = this.makeActionButton('Carol: Jingle Bells', 'music_note', () =>
      this.callbacks.onNextTrack()
    );

    this.volumeLabel = new xb.UIText({
      text: '72%',
      style: {fontSize: 16, fontWeight: 'bold', color: '#f0f1f5'},
    });
    this.volumeSlider = new xb.UISlider({
      ariaLabel: 'Master audio volume',
      min: 0,
      max: 1,
      step: 0.05,
      value: 0.72,
      style: {width: '100%', height: 34},
      onInput: (val) => {
        this.volumeLabel.text = `${Math.round(val * 100)}%`;
        this.callbacks.onVolumeChange(val);
      },
    });

    this.xrModeButton = this.makeActionButton('Switch to AR Passthrough', 'view_in_ar', () =>
      this.callbacks.onToggleXRMode()
    );

    const lightsPanel = new xb.UIPanel({
      visible: false,
      style: {width: '100%', flexDirection: 'column', gap: 10},
      children: [
        this.sectionLabel('Cabin Room Lighting'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: ROOM_LIGHTING_MODES.map((rm) => this.roomLightingButtons[rm.mode]),
        }),
        this.sectionLabel('Fairy Light Animation'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 6},
          children: LIGHT_PATTERNS.map((lp) => this.lightModeButtons[lp.mode]),
        }),
        new xb.UIPanel({
          style: {
            width: '100%',
            padding: 12,
            borderRadius: 14,
            backgroundColor: SUBPANEL_BG,
            flexDirection: 'column',
            gap: 6,
          },
          children: [
            new xb.UIPanel({
              style: {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({text: 'Light Brightness', style: {fontSize: 16}}),
                this.brightnessLabel,
              ],
            }),
            this.brightnessSlider,
          ],
        }),
        this.sectionLabel('Spatial Holiday Audio'),
        new xb.UIPanel({
          style: {
            width: '100%',
            padding: 12,
            borderRadius: 14,
            backgroundColor: SUBPANEL_BG,
            flexDirection: 'column',
            gap: 8,
          },
          children: [
            new xb.UIPanel({
              style: {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({text: 'Carol Chimes Music', style: {fontSize: 16}}),
                this.musicToggle,
              ],
            }),
            new xb.UIPanel({
              style: {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({text: 'Hearth Crackle & Tinkles', style: {fontSize: 16}}),
                this.sfxToggle,
              ],
            }),
            new xb.UIPanel({
              style: {
                width: '100%',
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              children: [
                new xb.UIText({text: 'Volume', style: {fontSize: 16}}),
                this.volumeLabel,
              ],
            }),
            this.volumeSlider,
            this.trackButton,
          ],
        }),
        this.xrModeButton,
      ],
    });

    // --- TAB 3: GALLERY & SHARE ---
    for (let i = 0; i < 6; i++) {
      const slotIdx = i;
      const btn = new xb.UIButton({
        label: `Showcase Slot ${i + 1}`,
        icon: 'park',
        visible: false,
        style: {
          width: '100%',
          height: 44,
          justifyContent: 'flex-start',
          paddingLeft: 14,
          paddingRight: 14,
          borderRadius: 12,
          fontSize: 15,
          backgroundColor: IDLE_BTN_BG,
          color: IDLE_BTN_FG,
          ':hover': {backgroundColor: 'rgba(255, 255, 255, 0.2)'},
        },
        onClick: () => {
          const entry = this.gallerySlots[slotIdx]?.entry;
          if (entry) this.callbacks.onLoadGalleryEntry(entry);
        },
      });
      this.gallerySlots.push({button: btn, entry: null});
    }

    const galleryPanel = new xb.UIPanel({
      visible: false,
      style: {width: '100%', flexDirection: 'column', gap: 10},
      children: [
        this.sectionLabel('Save & Cross-Platform Share'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 8},
          children: [
            this.makeActionButton('Save Room', 'bookmark_add', () =>
              this.callbacks.onSaveRoom()
            ),
            this.makeActionButton('Copy Link', 'link', () =>
              this.callbacks.onCopyShareLink()
            ),
          ],
        }),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 8},
          children: [
            this.makeActionButton('Postcard PNG', 'photo_camera', () =>
              this.callbacks.onCapturePostcard()
            ),
            this.makeActionButton('Paste Code / Share', 'qr_code_2', () =>
              this.callbacks.onOpenShareDrawer()
            ),
          ],
        }),
        this.sectionLabel('Community Showcase & Saved Rooms'),
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'column', gap: 6},
          children: this.gallerySlots.map((s) => s.button),
        }),
      ],
    });

    this.tabPanels = {
      decorate: decoratePanel,
      lights: lightsPanel,
      gallery: galleryPanel,
    };

    const headerRow = new xb.UIPanel({
      style: {
        width: '100%',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      },
      children: [
        new xb.UIText({
          text: 'Hearth & Pine Studio',
          style: {fontSize: 24, fontWeight: 'bold', color: '#ffffff'},
        }),
        this.countBadge,
      ],
    });

    const tabBar = new xb.UIPanel({
      style: {width: '100%', flexDirection: 'row', gap: 8},
      children: [
        this.tabButtons.decorate,
        this.tabButtons.lights,
        this.tabButtons.gallery,
      ],
    });

    this.card = new xb.UICard({
      size: {width: 0.72, height: 'auto'},
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 12,
        padding: 18,
        backgroundColor: 'rgba(20, 22, 28, 0.9)',
        borderRadius: 24,
      },
      children: [
        headerRow,
        tabBar,
        decoratePanel,
        lightsPanel,
        galleryPanel,
        this.statusText,
        new xb.UIExitButton(),
      ],
    });
    this.card.position.set(
      STUDIO_CARD_POS[0],
      STUDIO_CARD_POS[1],
      STUDIO_CARD_POS[2]
    );
    this.card.rotation.y = STUDIO_CARD_YAW;
    this.add(this.card);

    this.switchTab('decorate');
    this.syncState({
      theme: 'classic',
      topper: 'star',
      lightMode: 'twinkle',
      roomLighting: 'cabin_full',
      lightBrightness: 0.85,
      ornamentCount: 15,
      isAR: false,
      trackTitle: 'Jingle Bells',
    });
  }

  private sectionLabel(text: string): xb.UIText {
    return new xb.UIText({
      text,
      style: {fontSize: 14, color: '#9ea4b3'},
    });
  }

  private makePillButton(
    label: string,
    icon: string | undefined,
    onClick: () => void
  ): xb.UIButton {
    return new xb.UIButton({
      label,
      icon,
      style: {
        flexGrow: 1,
        flexBasis: 0,
        height: 42,
        borderRadius: 12,
        fontSize: 14,
        backgroundColor: IDLE_BTN_BG,
        color: IDLE_BTN_FG,
        ':hover': {backgroundColor: 'rgba(255, 255, 255, 0.2)'},
      },
      onClick,
    });
  }

  private makeActionButton(
    label: string,
    icon: string,
    onClick: () => void
  ): xb.UIButton {
    return new xb.UIButton({
      label,
      icon,
      style: {
        flexGrow: 1,
        flexBasis: 0,
        height: 44,
        borderRadius: 12,
        fontSize: 15,
        backgroundColor: 'rgba(255, 255, 255, 0.13)',
        color: '#f5f7fa',
        ':hover': {backgroundColor: 'rgba(255, 255, 255, 0.24)'},
      },
      onClick,
    });
  }

  private makeOrnamentSpawnButton(
    kind: OrnamentKind,
    label: string,
    icon: string
  ): xb.UIButton {
    const shortName = label.split(' ').pop() ?? label;
    return new xb.UIButton({
      label: shortName,
      icon,
      ariaLabel: `Add ${label}`,
      style: {
        flexGrow: 1,
        flexBasis: 0,
        height: 46,
        paddingLeft: 4,
        paddingRight: 4,
        borderRadius: 10,
        fontSize: 13,
        backgroundColor: 'rgba(255, 255, 255, 0.09)',
        color: '#f0f2f5',
        ':hover': {backgroundColor: 'rgba(229, 184, 75, 0.28)'},
      },
      onClick: () => this.callbacks.onSpawnOrnament(kind),
    });
  }

  private setButtonActive(btn: xb.UIButton, active: boolean) {
    btn.style.backgroundColor = active ? ACTIVE_BTN_BG : IDLE_BTN_BG;
    btn.style.color = active ? ACTIVE_BTN_FG : IDLE_BTN_FG;
  }

  switchTab(tab: StudioTab) {
    this.activeTab = tab;
    (Object.keys(this.tabPanels) as StudioTab[]).forEach((key) => {
      const isCurrent = key === tab;
      this.tabPanels[key].visible = isCurrent;
      this.setButtonActive(this.tabButtons[key], isCurrent);
    });
  }

  setStatus(message: string) {
    this.statusText.text = message;
  }

  syncState(state: {
    theme: HolidayThemeId;
    topper: TopperKind;
    lightMode: LightPattern;
    roomLighting: RoomLightingMode;
    lightBrightness: number;
    ornamentCount: number;
    isAR: boolean;
    trackTitle: string;
  }) {
    const themeLabel = THEME_CONFIGS[state.theme].shortLabel;
    this.countBadge.text = `${state.ornamentCount} items • ${themeLabel}`;
    this.countBadge.style.color = THEME_CONFIGS[state.theme].accentHex;

    (Object.keys(this.themeButtons) as HolidayThemeId[]).forEach((k) => {
      this.setButtonActive(this.themeButtons[k], k === state.theme);
    });
    (Object.keys(this.topperButtons) as TopperKind[]).forEach((k) => {
      this.setButtonActive(this.topperButtons[k], k === state.topper);
    });
    (Object.keys(this.lightModeButtons) as LightPattern[]).forEach((k) => {
      this.setButtonActive(this.lightModeButtons[k], k === state.lightMode);
    });
    (Object.keys(this.roomLightingButtons) as RoomLightingMode[]).forEach((k) => {
      this.setButtonActive(this.roomLightingButtons[k], k === state.roomLighting);
    });

    this.brightnessSlider.value = state.lightBrightness;
    this.brightnessLabel.text = `${Math.round(state.lightBrightness * 100)}%`;
    this.trackButton.label = `Carol: ${state.trackTitle}`;
    this.xrModeButton.label = state.isAR
      ? 'Return to Alpine Cabin (VR)'
      : 'Switch to AR Passthrough';
  }

  setAudioState(music: boolean, sfx: boolean, volume: number) {
    this.musicToggle.checked = music;
    this.sfxToggle.checked = sfx;
    this.volumeSlider.value = volume;
    this.volumeLabel.text = `${Math.round(volume * 100)}%`;
  }

  updateGalleryEntries(entries: SavedRoomEntry[]) {
    for (let i = 0; i < this.gallerySlots.length; i++) {
      const slot = this.gallerySlots[i];
      const entry = entries[i] ?? null;
      slot.entry = entry;
      if (entry) {
        slot.button.visible = true;
        const tag = entry.isPreset ? 'Showcase' : 'Saved';
        slot.button.label = `${entry.name} (${entry.ornamentCount} • ${tag})`;
        slot.button.icon = entry.isPreset ? 'auto_awesome' : 'bookmark';
      } else {
        slot.button.visible = false;
      }
    }
  }
}

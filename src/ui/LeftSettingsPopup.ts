import {LIGHT_PATTERNS, ROOM_LIGHTING_MODES, THEME_CONFIGS} from '../constants.ts';
import {HolidayThemeId, LightPattern, PlayerPoseMode, RoomLightingMode} from '../types.ts';

export interface LeftSettingsCallbacks {
  getRoomName: () => string;
  onRoomNameChange: (name: string) => void;
  onToggleMusic: (enabled: boolean) => void;
  onNextTrack: () => string;
  onToggleSfx: (enabled: boolean) => void;
  onVolumeChange: (val: number) => void;
  onToggleXRMode: () => boolean;
  onSelectTheme: (theme: HolidayThemeId) => void;
  onSelectLightMode: (mode: LightPattern) => void;
  onSelectRoomLighting: (mode: RoomLightingMode) => void;
  onUnboxOrRefill: () => void;
  onToggleSitChair: () => void;
  onSaveCurrent: () => string;
  onImportCode: (raw: string) => boolean;
  onDownloadPostcard: () => void;
}

/**
 * Left-side Settings button & popup panel (solid/rgba surfaces, zero backdrop-filter)
 * consolidating music controls, XR mode, room lighting, theme/lights, cabin actions, and share codes.
 */
export class LeftSettingsPopup {
  private root: HTMLDivElement;
  private triggerBtn: HTMLButtonElement;
  private popup: HTMLDivElement;
  private isOpen = false;

  private musicBtn!: HTMLButtonElement;
  private trackBtn!: HTMLButtonElement;
  private sfxBtn!: HTMLButtonElement;
  private volumeInput!: HTMLInputElement;
  private volumeValueEl!: HTMLSpanElement;
  private xrModeBtn!: HTMLButtonElement;
  private sitChairBtn!: HTMLButtonElement;
  private roomLightingBtns = new Map<RoomLightingMode, HTMLButtonElement>();
  private themeBtns = new Map<HolidayThemeId, HTMLButtonElement>();
  private lightBtns = new Map<LightPattern, HTMLButtonElement>();
  private nameInput!: HTMLInputElement;
  private codeInput!: HTMLInputElement;
  private feedbackEl!: HTMLDivElement;

  constructor(private callbacks: LeftSettingsCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'holiday-left-settings-root';
    Object.assign(this.root.style, {
      position: 'fixed',
      top: '16px',
      left: '16px',
      zIndex: '45',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-start',
      gap: '8px',
      pointerEvents: 'none',
      fontFamily: "'Google Sans', 'Segoe UI', Roboto, sans-serif",
    });

    this.triggerBtn = document.createElement('button');
    this.triggerBtn.type = 'button';
    this.triggerBtn.setAttribute('aria-expanded', 'false');
    Object.assign(this.triggerBtn.style, {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '8px',
      padding: '9px 14px',
      borderRadius: '9999px',
      backgroundColor: 'rgba(18, 21, 28, 0.94)',
      border: '1px solid rgba(229, 184, 75, 0.42)',
      color: '#f5f6fa',
      fontSize: '13px',
      fontWeight: '600',
      textTransform: 'none',
      letterSpacing: '0.01em',
      boxShadow: '0 6px 20px rgba(0,0,0,0.42)',
      pointerEvents: 'auto',
      cursor: 'pointer',
    });
    this.triggerBtn.innerHTML = `<span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;color:#e5b84b;">&#9776;</span><span>Settings</span>`;
    this.triggerBtn.addEventListener('click', () => this.setOpen(!this.isOpen));

    this.popup = document.createElement('div');
    Object.assign(this.popup.style, {
      display: 'none',
      flexDirection: 'column',
      gap: '10px',
      width: 'min(324px, 88vw)',
      maxHeight: 'calc(100vh - 154px)',
      overflowY: 'auto',
      padding: '14px 16px',
      borderRadius: '18px',
      backgroundColor: 'rgba(16, 19, 26, 0.96)',
      border: '1px solid rgba(229, 184, 75, 0.34)',
      boxShadow: '0 14px 36px rgba(0,0,0,0.62)',
      color: '#f2f4f8',
      pointerEvents: 'auto',
    });

    this.buildPopupContents();

    this.root.append(this.triggerBtn, this.popup);
    document.body.appendChild(this.root);
  }

  private buildPopupContents() {
    const header = document.createElement('div');
    Object.assign(header.style, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottom: '1px solid rgba(255,255,255,0.1)',
      paddingBottom: '8px',
    });
    const title = document.createElement('span');
    title.textContent = 'Hearth & Pine Settings';
    Object.assign(title.style, {
      fontSize: '15px',
      fontWeight: '700',
      color: '#f5f6fa',
    });
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    Object.assign(closeBtn.style, {
      backgroundColor: 'rgba(255,255,255,0.1)',
      color: '#dce0ea',
      border: 'none',
      borderRadius: '9999px',
      padding: '4px 10px',
      fontSize: '12px',
      fontWeight: '600',
      textTransform: 'none',
      cursor: 'pointer',
    });
    closeBtn.addEventListener('click', () => this.setOpen(false));
    header.append(title, closeBtn);
    this.popup.appendChild(header);

    // 1. Room Lighting & Cabin Actions
    const roomSec = this.createSection('Room Lighting & Cabin');
    const roomLightRow = document.createElement('div');
    Object.assign(roomLightRow.style, {display: 'flex', gap: '5px', flexWrap: 'wrap'});
    ROOM_LIGHTING_MODES.forEach((rm) => {
      const b = this.createBtn(rm.shortLabel, () => {
        this.callbacks.onSelectRoomLighting(rm.mode);
      });
      b.style.flex = '1 1 30%';
      this.roomLightingBtns.set(rm.mode, b);
      roomLightRow.appendChild(b);
    });

    const cabinActionRow = document.createElement('div');
    Object.assign(cabinActionRow.style, {display: 'flex', gap: '6px'});
    const unboxBtn = this.createBtn('Unbox / Refill Crate', () => {
      this.callbacks.onUnboxOrRefill();
      this.showFeedback('Opened & stocked the ornament crate!');
    });
    unboxBtn.style.flex = '1';
    this.sitChairBtn = this.createBtn('Sit at Dining Table', () => {
      this.callbacks.onToggleSitChair();
    });
    this.sitChairBtn.style.flex = '1';
    cabinActionRow.append(unboxBtn, this.sitChairBtn);

    roomSec.append(roomLightRow, cabinActionRow);
    this.popup.appendChild(roomSec);

    // 2. Music & Audio Section
    const audioSec = this.createSection('Carol Music & Spatial Audio');
    const audioRow = document.createElement('div');
    Object.assign(audioRow.style, {display: 'flex', gap: '6px', flexWrap: 'wrap'});

    this.musicBtn = this.createBtn('Music: On', () => {
      const next = !this.musicBtn.dataset.active || this.musicBtn.dataset.active === 'false';
      this.callbacks.onToggleMusic(next);
    });
    this.sfxBtn = this.createBtn('Spatial SFX: On', () => {
      const next = !this.sfxBtn.dataset.active || this.sfxBtn.dataset.active === 'false';
      this.callbacks.onToggleSfx(next);
    });
    this.trackBtn = this.createBtn('Carol: Jingle Bells', () => {
      const titleText = this.callbacks.onNextTrack();
      this.trackBtn.textContent = `Carol: ${titleText}`;
    });
    this.trackBtn.style.width = '100%';
    audioRow.append(this.musicBtn, this.sfxBtn);

    const volWrap = document.createElement('div');
    Object.assign(volWrap.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
      marginTop: '4px',
    });
    const volHeader = document.createElement('div');
    Object.assign(volHeader.style, {
      display: 'flex',
      justifyContent: 'space-between',
      fontSize: '12px',
      color: '#b8bfce',
    });
    const volLabel = document.createElement('span');
    volLabel.textContent = 'Master Volume';
    this.volumeValueEl = document.createElement('span');
    this.volumeValueEl.textContent = '72%';
    volHeader.append(volLabel, this.volumeValueEl);

    this.volumeInput = document.createElement('input');
    this.volumeInput.type = 'range';
    this.volumeInput.min = '0';
    this.volumeInput.max = '1';
    this.volumeInput.step = '0.05';
    this.volumeInput.value = '0.72';
    this.volumeInput.style.width = '100%';
    this.volumeInput.style.accentColor = '#e5b84b';
    this.volumeInput.addEventListener('input', () => {
      const val = parseFloat(this.volumeInput.value);
      this.volumeValueEl.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onVolumeChange(val);
    });
    volWrap.append(volHeader, this.volumeInput);

    audioSec.append(audioRow, this.trackBtn, volWrap);
    this.popup.appendChild(audioSec);

    // 3. View Mode & Theme Section
    const sceneSec = this.createSection('Scene, Theme & Fairy Lights');
    this.xrModeBtn = this.createBtn('View: Alpine Cabin (Switch to AR)', () => {
      this.callbacks.onToggleXRMode();
    });
    this.xrModeBtn.style.width = '100%';

    const themeRow = document.createElement('div');
    Object.assign(themeRow.style, {display: 'flex', gap: '6px'});
    (['classic', 'winter', 'whimsical'] as HolidayThemeId[]).forEach((tId) => {
      const b = this.createBtn(THEME_CONFIGS[tId].shortLabel, () => {
        this.callbacks.onSelectTheme(tId);
      });
      b.style.flex = '1';
      this.themeBtns.set(tId, b);
      themeRow.appendChild(b);
    });

    const lightRow = document.createElement('div');
    Object.assign(lightRow.style, {display: 'flex', gap: '6px', flexWrap: 'wrap'});
    LIGHT_PATTERNS.forEach((lp) => {
      const b = this.createBtn(lp.label, () => {
        this.callbacks.onSelectLightMode(lp.mode);
      });
      b.style.flex = '1 1 42%';
      this.lightBtns.set(lp.mode, b);
      lightRow.appendChild(b);
    });

    sceneSec.append(this.xrModeBtn, themeRow, lightRow);
    this.popup.appendChild(sceneSec);

    // 4. Save, Postcard & Share Code Section
    const shareSec = this.createSection('Save, Postcard & Room Link');

    this.nameInput = document.createElement('input');
    this.nameInput.type = 'text';
    this.nameInput.maxLength = 42;
    this.nameInput.placeholder = 'Name your holiday space...';
    this.nameInput.value = this.callbacks.getRoomName();
    this.styleInput(this.nameInput);
    this.nameInput.addEventListener('input', () => {
      this.callbacks.onRoomNameChange(this.nameInput.value);
    });

    const actionRow = document.createElement('div');
    Object.assign(actionRow.style, {display: 'flex', gap: '6px'});
    const saveBtn = this.createBtn(
      'Save & Copy Link',
      () => {
        const shareUrl = this.callbacks.onSaveCurrent();
        this.codeInput.value = shareUrl;
        void navigator.clipboard?.writeText(shareUrl).catch(() => {});
        this.showFeedback('Saved locally & share link copied!');
      },
      true
    );
    saveBtn.style.flex = '1';

    const postcardBtn = this.createBtn('Postcard PNG', () => {
      this.callbacks.onDownloadPostcard();
      this.showFeedback('Postcard PNG exported!');
    });
    postcardBtn.style.flex = '1';
    actionRow.append(saveBtn, postcardBtn);

    const importRow = document.createElement('div');
    Object.assign(importRow.style, {display: 'flex', gap: '6px'});
    this.codeInput = document.createElement('input');
    this.codeInput.type = 'text';
    this.codeInput.placeholder = 'Paste room code (HPR1...) or link';
    this.styleInput(this.codeInput);
    this.codeInput.style.flex = '1';
    this.codeInput.style.minWidth = '0';

    const loadBtn = this.createBtn('Load', () => {
      const ok = this.callbacks.onImportCode(this.codeInput.value);
      this.showFeedback(
        ok ? 'Loaded shared holiday room!' : 'Invalid room code. Check and try again.',
        !ok
      );
    });
    importRow.append(this.codeInput, loadBtn);

    this.feedbackEl = document.createElement('div');
    Object.assign(this.feedbackEl.style, {
      fontSize: '12px',
      color: '#e5b84b',
      minHeight: '16px',
    });

    shareSec.append(this.nameInput, actionRow, importRow, this.feedbackEl);
    this.popup.appendChild(shareSec);
  }

  private createSection(heading: string): HTMLDivElement {
    const sec = document.createElement('div');
    Object.assign(sec.style, {
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '10px',
      borderRadius: '12px',
      backgroundColor: 'rgba(255,255,255,0.045)',
    });
    const label = document.createElement('div');
    label.textContent = heading;
    Object.assign(label.style, {
      fontSize: '11px',
      fontWeight: '700',
      letterSpacing: '0.04em',
      textTransform: 'uppercase',
      color: '#9ea6b8',
    });
    sec.appendChild(label);
    return sec;
  }

  private styleInput(el: HTMLInputElement) {
    Object.assign(el.style, {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      border: '1px solid rgba(255, 255, 255, 0.16)',
      borderRadius: '10px',
      padding: '7px 10px',
      color: '#ffffff',
      fontSize: '12px',
      outline: 'none',
    });
  }

  private createBtn(
    label: string,
    onClick: () => void,
    accent = false
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    Object.assign(btn.style, {
      backgroundColor: accent ? '#e5b84b' : 'rgba(255, 255, 255, 0.1)',
      color: accent ? '#181410' : '#f2f4f8',
      border: 'none',
      borderRadius: '10px',
      padding: '7px 10px',
      fontSize: '12px',
      fontWeight: '600',
      textTransform: 'none',
      cursor: 'pointer',
    });
    btn.addEventListener('click', onClick);
    return btn;
  }

  private styleToggleState(btn: HTMLButtonElement, active: boolean) {
    btn.dataset.active = String(active);
    btn.style.backgroundColor = active ? '#e5b84b' : 'rgba(255, 255, 255, 0.1)';
    btn.style.color = active ? '#181410' : '#f2f4f8';
  }

  setOpen(open: boolean) {
    this.isOpen = open;
    this.popup.style.display = open ? 'flex' : 'none';
    this.triggerBtn.setAttribute('aria-expanded', String(open));
    this.triggerBtn.style.borderColor = open
      ? '#e5b84b'
      : 'rgba(229, 184, 75, 0.42)';
    if (open) {
      this.nameInput.value = this.callbacks.getRoomName();
    }
  }

  syncState(state: {
    musicOn: boolean;
    sfxOn: boolean;
    volume: number;
    trackTitle: string;
    isAR: boolean;
    theme: HolidayThemeId;
    lightMode: LightPattern;
    roomLighting: RoomLightingMode;
    pose: PlayerPoseMode;
    roomName: string;
  }) {
    this.musicBtn.textContent = `Music: ${state.musicOn ? 'On' : 'Off'}`;
    this.styleToggleState(this.musicBtn, state.musicOn);

    this.sfxBtn.textContent = `Spatial SFX: ${state.sfxOn ? 'On' : 'Off'}`;
    this.styleToggleState(this.sfxBtn, state.sfxOn);

    this.trackBtn.textContent = `Carol: ${state.trackTitle} (Next)`;
    this.volumeInput.value = String(state.volume);
    this.volumeValueEl.textContent = `${Math.round(state.volume * 100)}%`;

    this.xrModeBtn.textContent = state.isAR
      ? 'View: AR Passthrough (Switch to Cabin)'
      : 'View: Alpine Cabin (Switch to AR)';

    this.sitChairBtn.textContent =
      state.pose === 'sitting' ? 'Stand Up from Chair' : 'Sit at Dining Table';
    this.styleToggleState(this.sitChairBtn, state.pose === 'sitting');

    this.roomLightingBtns.forEach((btn, key) => {
      this.styleToggleState(btn, key === state.roomLighting);
    });
    this.themeBtns.forEach((btn, key) => {
      this.styleToggleState(btn, key === state.theme);
    });
    this.lightBtns.forEach((btn, key) => {
      this.styleToggleState(btn, key === state.lightMode);
    });

    if (document.activeElement !== this.nameInput) {
      this.nameInput.value = state.roomName;
    }
  }

  setShareLinkPreview(url: string) {
    this.codeInput.value = url;
  }

  showFeedback(msg: string, isError = false) {
    this.feedbackEl.textContent = msg;
    this.feedbackEl.style.color = isError ? '#ff7b7b' : '#e5b84b';
  }

  dispose() {
    this.root.remove();
  }
}

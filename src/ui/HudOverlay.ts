import {INSTRUCTION_PAPERS, ROOM_LIGHTING_MODES} from '../constants.ts';
import {PlayerPoseMode, RoomLightingMode} from '../types.ts';

export interface HudCallbacks {
  onToggleCrouch: () => void;
  onJump: () => void;
  onToggleSit: () => void;
  onCycleRoomLighting: () => void;
}

/**
 * Clean, lightweight top-right HUD & dining-table Paper Reader Card.
 * Uses solid/translucent rgba surfaces (zero backdrop-filter) for high XR/WebGL performance.
 */
export class HudOverlay {
  private root: HTMLDivElement;
  private poseBadge!: HTMLSpanElement;
  private crouchBtn!: HTMLButtonElement;
  private jumpBtn!: HTMLButtonElement;
  private sitBtn!: HTMLButtonElement;
  private lightBtn!: HTMLButtonElement;
  private toastEl!: HTMLDivElement;
  private toastTimeout: number | null = null;

  private paperCard!: HTMLDivElement;
  private paperHeader!: HTMLDivElement;
  private paperTitle!: HTMLDivElement;
  private paperSubtitle!: HTMLDivElement;
  private paperBody!: HTMLDivElement;
  private activePaperIdx = -1;

  constructor(private callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'holiday-hud-root';
    Object.assign(this.root.style, {
      position: 'fixed',
      top: '16px',
      right: '16px',
      zIndex: '44',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: '8px',
      pointerEvents: 'none',
      fontFamily: "'Google Sans', 'Segoe UI', Roboto, sans-serif",
    });

    this.buildTopRightBar();
    this.buildPaperReaderModal();
    document.body.appendChild(this.root);
  }

  private buildTopRightBar() {
    const bar = document.createElement('div');
    Object.assign(bar.style, {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '6px 10px',
      borderRadius: '9999px',
      backgroundColor: 'rgba(16, 19, 26, 0.92)',
      border: '1px solid rgba(229, 184, 75, 0.34)',
      boxShadow: '0 6px 20px rgba(0,0,0,0.42)',
      pointerEvents: 'auto',
      flexWrap: 'wrap',
    });

    this.poseBadge = document.createElement('span');
    this.poseBadge.textContent = 'Standing';
    Object.assign(this.poseBadge.style, {
      fontSize: '12px',
      fontWeight: '700',
      color: '#e5b84b',
      padding: '2px 8px',
      borderRadius: '9999px',
      backgroundColor: 'rgba(229, 184, 75, 0.14)',
    });

    this.crouchBtn = this.makeChip('Crouch (C)', () => this.callbacks.onToggleCrouch());
    this.jumpBtn = this.makeChip('Jump (Space)', () => this.callbacks.onJump());
    this.sitBtn = this.makeChip('Sit at Table (F)', () => this.callbacks.onToggleSit());
    this.lightBtn = this.makeChip('Light: Full Room', () =>
      this.callbacks.onCycleRoomLighting()
    );

    bar.append(
      this.poseBadge,
      this.crouchBtn,
      this.jumpBtn,
      this.sitBtn,
      this.lightBtn
    );

    this.toastEl = document.createElement('div');
    Object.assign(this.toastEl.style, {
      display: 'none',
      maxWidth: '340px',
      padding: '7px 12px',
      borderRadius: '12px',
      backgroundColor: 'rgba(16, 19, 26, 0.94)',
      border: '1px solid rgba(255, 255, 255, 0.14)',
      color: '#eef1f6',
      fontSize: '12px',
      fontWeight: '500',
      boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
    });

    this.root.append(bar, this.toastEl);
  }

  private buildPaperReaderModal() {
    this.paperCard = document.createElement('div');
    Object.assign(this.paperCard.style, {
      display: 'none',
      position: 'fixed',
      bottom: '24px',
      left: '50%',
      transform: 'translateX(-50%)',
      width: 'min(420px, 92vw)',
      borderRadius: '18px',
      backgroundColor: '#f7efe0',
      color: '#1e222b',
      border: '3px solid #b81d24',
      boxShadow: '0 18px 42px rgba(0,0,0,0.58)',
      overflow: 'hidden',
      pointerEvents: 'auto',
      zIndex: '48',
    });

    this.paperHeader = document.createElement('div');
    Object.assign(this.paperHeader.style, {
      padding: '12px 16px',
      backgroundColor: '#b81d24',
      color: '#ffffff',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '10px',
    });

    const titleWrap = document.createElement('div');
    this.paperTitle = document.createElement('div');
    Object.assign(this.paperTitle.style, {fontSize: '16px', fontWeight: '700'});
    this.paperSubtitle = document.createElement('div');
    Object.assign(this.paperSubtitle.style, {
      fontSize: '11px',
      opacity: '0.88',
      textTransform: 'uppercase',
      letterSpacing: '0.05em',
    });
    titleWrap.append(this.paperTitle, this.paperSubtitle);

    const navBtns = document.createElement('div');
    Object.assign(navBtns.style, {display: 'flex', gap: '6px'});

    const prevBtn = this.makePaperBtn('Prev', () => {
      const len = INSTRUCTION_PAPERS.length;
      this.showPaper((this.activePaperIdx - 1 + len) % len);
    });
    const nextBtn = this.makePaperBtn('Next', () => {
      const len = INSTRUCTION_PAPERS.length;
      this.showPaper((this.activePaperIdx + 1) % len);
    });
    const closeBtn = this.makePaperBtn('Close', () => this.hidePaper());

    navBtns.append(prevBtn, nextBtn, closeBtn);
    this.paperHeader.append(titleWrap, navBtns);

    this.paperBody = document.createElement('div');
    Object.assign(this.paperBody.style, {
      padding: '12px 16px',
      display: 'flex',
      flexDirection: 'column',
      gap: '10px',
    });

    this.paperCard.append(this.paperHeader, this.paperBody);
    document.body.appendChild(this.paperCard);
  }

  private makeChip(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    Object.assign(btn.style, {
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      color: '#eef1f6',
      border: 'none',
      borderRadius: '9999px',
      padding: '5px 10px',
      fontSize: '12px',
      fontWeight: '600',
      textTransform: 'none',
      cursor: 'pointer',
    });
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makePaperBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    Object.assign(btn.style, {
      backgroundColor: 'rgba(255,255,255,0.2)',
      color: '#ffffff',
      border: 'none',
      borderRadius: '9999px',
      padding: '4px 10px',
      fontSize: '12px',
      fontWeight: '600',
      textTransform: 'none',
      cursor: 'pointer',
    });
    btn.addEventListener('click', onClick);
    return btn;
  }

  syncPose(pose: PlayerPoseMode) {
    const label =
      pose === 'crouching' ? 'Crouched' : pose === 'sitting' ? 'Seated' : 'Standing';
    this.poseBadge.textContent = label;

    const crouchActive = pose === 'crouching';
    this.crouchBtn.style.backgroundColor = crouchActive
      ? '#e5b84b'
      : 'rgba(255, 255, 255, 0.1)';
    this.crouchBtn.style.color = crouchActive ? '#181410' : '#eef1f6';

    const sitActive = pose === 'sitting';
    this.sitBtn.textContent = sitActive ? 'Stand Up (F)' : 'Sit at Table (F)';
    this.sitBtn.style.backgroundColor = sitActive
      ? '#e5b84b'
      : 'rgba(255, 255, 255, 0.1)';
    this.sitBtn.style.color = sitActive ? '#181410' : '#eef1f6';
  }

  syncRoomLighting(mode: RoomLightingMode) {
    const info = ROOM_LIGHTING_MODES.find((m) => m.mode === mode);
    this.lightBtn.textContent = `Light: ${info?.shortLabel ?? mode}`;
  }

  showPaper(index: number) {
    const paper = INSTRUCTION_PAPERS[index];
    if (!paper) return;
    this.activePaperIdx = index;
    this.paperCard.style.borderColor = paper.accentHex;
    this.paperHeader.style.backgroundColor = paper.accentHex;
    this.paperTitle.textContent = paper.title;
    this.paperSubtitle.textContent = `${paper.subtitle} • Sheet ${index + 1}/${INSTRUCTION_PAPERS.length}`;

    this.paperBody.innerHTML = '';
    for (const item of paper.items) {
      const row = document.createElement('div');
      Object.assign(row.style, {
        padding: '8px 10px',
        borderRadius: '10px',
        backgroundColor: 'rgba(30, 34, 43, 0.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: '3px',
      });

      const top = document.createElement('div');
      Object.assign(top.style, {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '8px',
      });

      const nameEl = document.createElement('strong');
      nameEl.textContent = item.name;
      nameEl.style.fontSize = '13px';

      const keyEl = document.createElement('span');
      keyEl.textContent = item.keybind;
      Object.assign(keyEl.style, {
        fontSize: '11px',
        fontWeight: '700',
        padding: '2px 7px',
        borderRadius: '6px',
        backgroundColor: paper.accentHex,
        color: '#ffffff',
      });

      const tipEl = document.createElement('div');
      tipEl.textContent = item.tip;
      Object.assign(tipEl.style, {
        fontSize: '12px',
        color: '#3f4552',
        lineHeight: '1.35',
      });

      top.append(nameEl, keyEl);
      row.append(top, tipEl);
      this.paperBody.appendChild(row);
    }

    this.paperCard.style.display = 'block';
  }

  hidePaper() {
    this.paperCard.style.display = 'none';
    this.activePaperIdx = -1;
  }

  showToast(message: string, durationMs = 3600) {
    this.toastEl.textContent = message;
    this.toastEl.style.display = 'block';
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.style.display = 'none';
      this.toastTimeout = null;
    }, durationMs);
  }

  dispose() {
    if (this.toastTimeout !== null) window.clearTimeout(this.toastTimeout);
    this.root.remove();
    this.paperCard.remove();
  }
}

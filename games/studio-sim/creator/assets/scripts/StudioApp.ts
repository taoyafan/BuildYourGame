import {
  _decorator, Component, Node, Canvas, Camera, Color, Layers, UITransform, Label,
  view, screen, ResolutionPolicy, Graphics, Sprite, SpriteFrame, resources, ScrollView,
  Mask, EditBox, Button, HorizontalTextAlignment, VerticalTextAlignment, Texture2D,
  game as engineGame, Game, tween, Tween, UIOpacity, Vec2, Vec3, BlockInputEvents, AudioClip, AudioSource, EventTouch
} from 'cc';
import * as core from './core/Studio';
import * as content from './core/Content';
import { Pen, drawRoom, drawTrophy, drawBrick, drawModulePlate, drawWork, seatLayout, roomProps } from './ui/Art';
import { platform } from './Platform';
import type { StudioServices, RankingSnapshot, RankingPeriod } from './Platform';
import { ArtPack, Look, RoomRect, Station, officeRooms } from './ui/People';
import { WorkPreviews } from './ui/WorkPreview';

const { ccclass } = _decorator;
const colors = {
  bg: '#faf6ec', paper: '#fffdf7', ink: '#243c34', muted: '#76877d',
  green: '#1b6651', soft: '#eeecdf', line: '#ded8c7', amber: '#a57024',
  blue: '#497899', danger: '#a7463c', pale: '#edf2ee', gold: '#e0a526', night: '#14231d'
};
// Lists longer than this build their off-screen cards only when scrolled to.
const LAZY_MIN = 12;
const BULLETIN_HEIGHT = 34;
const OFFICE_DIVIDER_GAP = 4;
const navigation = [
  ['project', '项目', 'FolderKanban'], ['team', '团队', 'Users'],
  ['market', '市场', 'ChartNoAxesCombined'], ['finance', '公司', 'Building2']
];
// A tip must bring its anchor into view from either direction. On the market page the promotion
// cards are far down the list, so the tip before the exhibition one leaves the page scrolled down;
// `current` is the restored offset at render time, `offset` the anchor's distance from the top.
export function guideScrollTarget(current: number, offset: number, size: number, view: number): number | null {
  const margin = 12;
  if (offset < current + margin) return Math.max(0, offset - 16);
  if (offset + size > current + view - margin) return Math.max(0, offset - view / 3);
  return null;
}
const tierColors = ['#2f7d63', '#3b6ea5', '#7b55b8', '#d39a1e', '#d39a1e'];
// One rarity ramp for tags and values: green → blue → purple → gold. Red is only for warnings.
const toneColors: any = {
  green: '#2f7d63', blue: '#3b6ea5', purple: '#7b55b8', gold: '#d39a1e', red: '#c8574f', muted: '#76877d', stress: '#3a403d'
};
// Grouped buttons always carry an icon; this picks one from the action when the menu gives none.
const actionIcons: any = {
  menu: 'ChevronRight', test: 'FlaskConical', exhibition: 'Award', recruit: 'UserPlus', hire: 'UserPlus',
  dismiss: 'UserMinus', outing: 'Plane', 'overtime-all': 'Moon', launch: 'Rocket', review: 'ChartNoAxesCombined',
  move: 'Building2', 'restart-confirm': 'RotateCcw', promote: 'Megaphone', mentor: 'GraduationCap',
  poach: 'Briefcase', sale: 'Coins', dlc: 'Gift', sequel: 'Sparkles',
  'new-slot': 'Sparkles', 'load-slot': 'Play', 'delete-slot': 'UserMinus'
};

@ccclass('StudioApp')
export class StudioApp extends Component {
  state: any;
  playing = false;
  speed = 1;
  private elapsed = 0;
  private resumeAfterMenu = false;
  private routes: any[] = [];
  private draft: any = { name: '', type: '', scale: 0 };
  // Which open project the main screen currently speaks for when several run at once.
  private watching: string | null = null;
  private audio: AudioSource;
  private sounds = new Map<string, AudioClip>();
  private stage: Node;
  private effects: Node;
  private canvas: Node;
  private camera: Camera;
  private width = 390;
  private height = 844;
  private top = 18;
  private bottom = 16;
  private policy = -1;
  private frames = new Map<string, SpriteFrame>();
  private frameLoads = new Map<string, Array<(frame: SpriteFrame) => void>>();
  // Every playthrough lives in its own storage key; `slot` is the one currently being played.
  private slot = 1;
  private slotIndex: any = null;
  private notice = '';
  private noticeFresh = false;
  private scrollKey = '';
  // The offset this render restored, before the guide may scroll to its anchor. A freshly rebuilt
  // ScrollView has not laid out its boundaries yet, so getScrollOffset() right after clear() is not
  // a trustworthy "where was the page" answer; `keep` is the offset the player actually left behind.
  private scrollKeep = 0;
  private storageIssue = '';
  private anchors = new Map<string, Node>();
  private scrollView: ScrollView | null = null;
  private scrollBody: Node | null = null;
  private scrollHeight = 0;
  // Long lists build only the cards near the viewport; the rest are built as the page scrolls.
  private lazy: { y: number; h: number; build: () => void }[] = [];
  private lazyWindow: [number, number] | null = null;
  private savedAt = 0;
  private savePending = false;
  private celebrations: any[] = [];
  private celebrating = false;
  private paidOut = '';
  private shown: any = null;
  private rolls = new Map<string, { value: number; label: Label | null; format: (n: number) => string }>();
  private followersLabel: Label | null = null;
  private guidePaused = false;
  private confirmSkip = false;
  private floatTimes = new Map<string, number>();
  private groupTops = new Map<string, number>();
  private menuAck: string | null = null;
  // A forced tap inside a menu must be cleared by the highlighted control itself. Other menu buttons
  // stay usable (no shield in menus), but pressing them cannot silently skip the lesson.
  private menuTapNodes = new Set<Node>();
  private guideAnchor = '';
  private helpKey = '';
  private tip: { title: string; text: string } | null = null;
  private marketModal: { group: string; tag: string } | null = null;
  private officeTransition: { from: number; to: number } | null = null;
  private services: StudioServices | null = null;
  private sharing = false;
  private rankingSnapshot: RankingSnapshot | null = null;
  private rankingLoadId = 0;
  private rankingFailed = false;
  private rankingSent: Partial<Record<core.StudioRecord, number>> = {};
  private rankingPending: Partial<Record<core.StudioRecord, number>> = {};
  private rankingTask: Promise<void> | null = null;
  private overScreenShown = false;
  private scrollBottom = false;
  // Person to bring into view on the assign page, and where their card landed in this render.
  private scrollTo = '';
  private scrollTarget: number | null = null;
  private chartSelection: { id: string; index: number } | null = null;
  private officePage = 0;
  private choosingOfficePage = false;
  private officeSwiped = false;
  private staffSwipe: { id: number; turn: (step: number) => void } | null = null;
  private art = new ArtPack();
  private workPreviews = new WorkPreviews();
  private brickTip: any = null;
  private activeTouches = new Set<number>();
  private renderPending = false;
  // A text field has the focus. Every render() destroys and rebuilds the whole screen, which also
  // destroys the EditBox and closes the soft keyboard. On some devices a deferred redraw lands just
  // as the keyboard opens, so the field looks like it vanishes before the player can type.
  private editing = false;
  // Wall-clock gap since the last daily redraw, so the fastest speed does not rebuild the whole screen every frame.
  private tickGap = 0;
  // Menus used to give every card, chip, divider and button its own Graphics component. One shared
  // canvas per menu body draws all those static shapes in one mesh instead, which is what made the
  // team and achievement pages slow to open. `ax`/`ay` live on each node as body-relative coords.
  private shapePen: Pen | null = null;
  private shapeRoot: Node | null = null;
  // Wrapped text height only depends on the string, the width and the font size. Measuring it forces
  // a synchronous Label layout, so keep the result across renders instead of repeating it.
  private textHeights = new Map<string, number>();
  // timeUp clears both: a storage warning shares the toast with normal notices, so if it were left
  // behind, every later render would bring the old warning back and it could never be dismissed.
  private clearNotice = () => { this.notice = ''; this.storageIssue = ''; this.render(); };

  start() {
    view.setDesignResolutionSize(390, 844, ResolutionPolicy.FIXED_WIDTH);
    this.canvas = new Node('StudioCanvas');
    this.canvas.layer = Layers.Enum.UI_2D;
    this.node.addChild(this.canvas);
    this.canvas.addComponent(UITransform).setContentSize(view.getVisibleSize());
    this.canvas.on(Node.EventType.TOUCH_START, this.touchStarted, this, true);
    this.canvas.on(Node.EventType.TOUCH_END, this.touchFinished, this, true);
    this.canvas.on(Node.EventType.TOUCH_CANCEL, this.touchFinished, this, true);
    const surface = this.canvas.addComponent(Canvas);
    const cameraNode = new Node('Camera');
    this.canvas.addChild(cameraNode);
    cameraNode.setPosition(0, 0, 1000);
    this.camera = cameraNode.addComponent(Camera);
    this.camera.projection = Camera.ProjectionType.ORTHO;
    this.camera.near = 0;
    this.camera.far = 2000;
    this.camera.visibility = Layers.Enum.UI_2D;
    this.camera.clearColor = new Color(colors.bg);
    surface.cameraComponent = this.camera;
    this.stage = this.box(this.canvas, 'Interface', 0, 0, 390, 844);
    this.effects = this.box(this.canvas, 'Effects', 0, 0, 390, 844);
    this.state = this.load();
    this.art.load(() => { if (this.isValid) this.render(); });
    this.workPreviews.load(() => { if (this.isValid) this.render(); });
    this.audio = this.canvas.addComponent(AudioSource);
    for (const name of ['click', 'income', 'launch', 'breakeven']) resources.load('sounds/' + name, AudioClip, (error, clip) => {
      if (!error && this.isValid) this.sounds.set(name, clip);
    });
    if (!this.state.company) this.routes = [{ menu: 'setup' }];
    else if (this.state.event) this.routes = [{ menu: 'event' }];
    this.resize();
    screen.on('window-resize', this.resize, this);
    engineGame.on(Game.EVENT_HIDE, this.background, this);
    platform.onHide(() => { if (this.isValid) this.background(); });
    // The storage warning stays until dismissed (no timer), so it is not lost while the player is still
    // reading the opening screen; normal notices still expire on their own.
    if (this.storageIssue) this.render();
    void platform.services().then(services => {
      if (!this.isValid) return;
      this.services = services;
      void this.syncRankings();
      if (services.rankings && this.routes[this.routes.length - 1]?.menu === 'finance') this.render();
    });
  }

  onDestroy() {
    this.flushSave();
    this.art.destroy();
    this.workPreviews.destroy();
    screen.off('window-resize', this.resize, this);
    engineGame.off(Game.EVENT_HIDE, this.background, this);
  }

  private resize() {
    const frame = screen.windowSize;
    const policy = frame.width / frame.height > 0.75 ? ResolutionPolicy.SHOW_ALL : ResolutionPolicy.FIXED_WIDTH;
    if (this.policy !== policy) {
      this.policy = policy;
      view.setDesignResolutionSize(390, 844, policy);
    }
    const size = view.getVisibleSize();
    this.width = size.width;
    this.height = size.height;
    const safe = platform.insets();
    this.top = safe.top;
    this.bottom = safe.bottom;
    this.canvas.setPosition(size.width / 2, size.height / 2);
    this.camera.orthoHeight = size.height / 2;
    for (const layer of [this.stage, this.effects]) {
      layer.getComponent(UITransform).setContentSize(size);
      layer.setPosition(-size.width / 2, size.height / 2);
    }
    this.render();
  }

  private background() {
    this.activeTouches.clear();
    this.staffSwipe = null;
    this.music?.pause();
    // Leaving the app always closes the soft keyboard; do not keep the input guard armed.
    this.editing = false;
    this.playing = false;
    this.choosingOfficePage = false;
    this.guidePaused = false;
    this.resumeAfterMenu = false;
    this.elapsed = 0;
    this.save();
    void this.syncRankings();
    this.render();
  }

  private touchStarted(event: EventTouch) {
    this.activeTouches.add(event.getID());
  }

  private touchFinished(event: EventTouch) {
    const id = event.getID();
    const swipe = this.staffSwipe;
    if (swipe?.id === id) {
      // ScrollView cancels the pressed button first; the original touch still ends on the canvas.
      if (event.simulate) return;
      this.staffSwipe = null;
      if (event.type === Node.EventType.TOUCH_END) {
        const delta = event.getUILocation().subtract(event.getUIStartLocation());
        if (Math.abs(delta.x) > Math.max(30, Math.abs(delta.y) * 1.25)) swipe.turn(delta.x < 0 ? 1 : -1);
      }
    }
    this.activeTouches.delete(id);
    // If the player is typing, let editing-did-ended decide when to apply the deferred redraw.
    if (!this.activeTouches.size && this.renderPending && !this.editing) this.scheduleOnce(() => this.render(), 0);
  }

  update(delta: number) {
    this.art.update(delta, this.playing && !this.routes.length && !this.state?.event && !this.state?.over);
    // Real time with the game open, for the founder's dream; not scaled by game speed.
    if (this.state?.company) this.state.playSeconds = (this.state.playSeconds || 0) + Math.min(delta, 1);
    if (this.activeTouches.size || !this.playing || this.routes.length || this.state?.event || this.state?.over) return;
    const frame = Math.min(delta, 0.25);
    this.elapsed += frame * this.speed;
    this.tickGap += frame;
    let changed = false;
    const settledMonth = this.state.report?.month;
    try {
      while (this.elapsed >= 1 && !this.state.event && !this.state.over) {
        this.elapsed -= 1;
        this.state = this.drain(core.stepDay(this.state));
        changed = true;
        if (this.state.event) {
          this.playing = false;
          this.resumeAfterMenu = false;
          this.routes = [{ menu: 'event' }];
        }
        if (content.guide(this.state, null, true)) { this.elapsed = 0; break; }
      }
      if (this.state.over) { this.playing = false; void this.syncRankings(); }
      // Daily sales and payroll are summarised at month end instead of floating every day.
      if (changed && this.shown) this.shown.cash = this.state.cash;
      const report = this.state.report;
      if (changed && report && report.month !== settledMonth) {
        if (report.income > 0) this.playSound('income');
        void this.syncRankings();
        this.celebrations.push({ kind: 'settle', title: core.monthText(report.month) + '结算', text: `收入 ${content.money(report.income)}，支出 ${content.money(report.expense)}，净 ${report.net >= 0 ? '+' : ''}${content.money(report.net)}`, amount: 0 });
      }
      if (changed) {
        // Writing the whole save every game day is the costliest part of a tick on phones; while the
        // clock runs, write at most every two seconds, and always when it stops or something happens.
        if (!this.playing || this.state.event || this.state.over || (report && report.month !== settledMonth) || Date.now() - this.savedAt >= 2000) this.save();
        // Even at 4x a day can tick on most frames, and each render rebuilds the whole main screen.
        // State still advances every day; only the redraw is capped. Events, game over and stopping
        // must appear at once.
        if (this.tickGap >= 0.3 || !this.playing || this.state.event || this.state.over || this.routes.length) {
          this.tickGap = 0;
          this.render();
        }
        this.celebrate();
      }
      if (changed && report && report.month !== settledMonth) this.floatAt(this.anchors.get('finance'), (report.net >= 0 ? '+' : '') + content.money(report.net), report.net >= 0 ? colors.green : colors.danger, 0.13);
    } catch (error) {
      this.playing = false;
      this.notify(error.message);
    }
  }

  private load() {
    let index: any = null;
    try {
      const rawIndex = platform.read(core.SAVE_INDEX_KEY);
      if (rawIndex) index = core.normalizeSaveIndex(JSON.parse(rawIndex));
    } catch { index = null; }
    if (!index) {
      // Upgrading from the single-save build: move the old save into slot 1 and keep a backup copy,
      // so nobody loses a company just because the save format grew slots.
      let legacy: string | null = null;
      try { legacy = platform.read(core.SAVE_LEGACY_KEY); } catch { /* storage unreadable */ }
      index = { active: 1, nextId: 2, slots: [1] };
      try {
        // An interrupted migration can leave slot 1 written but the index missing. Never overwrite an
        // existing slot in that case, or a second launch would erase the very progress we moved.
        const existing = platform.read(core.SAVE_SLOT_KEY(1));
        if (legacy && !existing) {
          platform.write(legacy, core.SAVE_SLOT_KEY(1));
          platform.write(legacy, core.SAVE_LEGACY_BACKUP_KEY);
          platform.remove(core.SAVE_LEGACY_KEY);
        } else if (!legacy && !existing) {
          platform.write(JSON.stringify(core.createStudio()), core.SAVE_SLOT_KEY(1));
        }
        platform.write(JSON.stringify(index), core.SAVE_INDEX_KEY);
      } catch { this.storageIssue = '设备存储不可用，进度可能无法保存。'; }
    }
    this.slotIndex = index;
    this.slot = index.active;
    let outdated = false;
    try {
      const raw = platform.read(core.SAVE_SLOT_KEY(this.slot));
      if (raw) {
        const saved = JSON.parse(raw);
        outdated = typeof saved?.version === 'number' && saved.version < 7;
        return core.restoreStudio(saved);
      }
    } catch {
      // Keep the unreadable copy aside, then start fresh. The warning is shown once and can be dismissed;
      // it must not come back on every render, or the player can never get rid of it.
      try {
        const raw = platform.read(core.SAVE_SLOT_KEY(this.slot));
        if (raw) platform.write(raw, core.SAVE_RECOVERY_KEY);
      } catch { this.storageIssue = '设备存储不可用，进度可能无法保存。'; }
      this.storageIssue ||= outdated ? '0.2.0 改为模块化玩法，旧存档无法继续，已另存为恢复副本，新开了一局。' : '这份存档与当前版本不兼容，已另存为恢复副本，新开了一局。';
    }
    return core.createStudio();
  }

  private save() {
    this.savePending = false;
    this.savedAt = Date.now();
    try { platform.write(JSON.stringify(this.state), core.SAVE_SLOT_KEY(this.slot)); }
    catch { this.storageIssue = '保存失败，请检查设备存储空间。'; }
  }

  // Writing the save is a synchronous storage call, and doing it before the redraw was what made a tap
  // on 分工 / 评分 feel a second late. Redraw first, write a moment later; leaving the page or the app
  // flushes it at once.
  private saveSoon() {
    if (this.savePending) return;
    this.savePending = true;
    this.scheduleOnce(this.flushSave, 0.4);
  }

  private flushSave() {
    if (this.savePending) this.save();
  }

  private writeSlotIndex() {
    try { platform.write(JSON.stringify(this.slotIndex), core.SAVE_INDEX_KEY); }
    catch { this.storageIssue = '存档列表保存失败，请检查设备存储空间。'; }
  }

  private slotSummaries() {
    return (this.slotIndex?.slots || []).map((id: number, index: number) => {
      let raw: string | null = null;
      try { raw = platform.read(core.SAVE_SLOT_KEY(id)); } catch { /* unreadable slot */ }
      return core.slotSummary(raw, id, index + 1, id === this.slot);
    });
  }

  // Switching saves changes every id on screen, so drop all per-playthrough view state first.
  private enterSlot(next: any, message: string) {
    this.playing = false;
    this.resumeAfterMenu = false;
    this.guidePaused = false;
    this.elapsed = 0;
    this.celebrations = [];
    this.shown = null;
    this.watching = null;
    this.draft = { name: '', type: '', scale: 0 };
    this.notice = '';
    this.officePage = 0;
    this.chartSelection = null;
    this.scrollKey = '';
    this.menuAck = null;
    this.overScreenShown = false;
    this.scrollBottom = false;
    this.routes = [];
    this.state = this.drain(next);
    this.save();
    if (!next.company) this.routes = [{ menu: 'setup' }];
    else if (next.event) this.routes = [{ menu: 'event' }];
    this.setNotice(message);
    this.render();
  }

  // Moves milestone announcements out of the save into the on-screen queue.
  private drain(next: any) {
    if (!next.feed.length) return next;
    if (next.feed.some((item: any) => item.kind === 'breakeven')) this.playSound('breakeven');
    else if (next.feed.some((item: any) => item.kind === 'release' || item.kind === 'office')) this.playSound('launch');
    else if (next.feed.some((item: any) => item.kind === 'rank')) this.playSound('income');
    this.celebrations.push(...next.feed.filter((item: any) => item.kind !== 'release'));
    return core.consumeFeed(next);
  }

  private playSound(name: string) {
    const clip = this.sounds.get(name);
    if (this.state?.sound && clip && this.audio) this.audio.playOneShot(clip, name === 'click' ? 0.3 : 0.55);
  }

  private box(parent: Node, name: string, x: number, y: number, width: number, height: number, fill?: string, radius = 0, alpha = 255) {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    parent.addChild(node);
    const transform = node.addComponent(UITransform);
    transform.setAnchorPoint(0, 1);
    transform.setContentSize(width, height);
    node.setPosition(x, -y);
    const ax = ((parent as any).ax ?? 0) + x;
    const ay = ((parent as any).ay ?? 0) + y;
    (node as any).ax = ax;
    (node as any).ay = ay;
    const batched = !!this.shapePen && (parent === this.shapeRoot || !!(parent as any).inBatch);
    (node as any).inBatch = batched;
    if (fill) {
      if (batched) this.shapePen!.rect(ax, ay, width, height, fill, radius, alpha);
      else new Pen(node.addComponent(Graphics)).rect(0, 0, width, height, fill, radius, alpha);
    }
    return node;
  }

  private canvasNode(parent: Node, name: string, x: number, y: number, width: number, height: number) {
    const node = this.box(parent, name, x, y, width, height);
    return { node, pen: new Pen(node.addComponent(Graphics)) };
  }

  private moduleBrick(parent: Node, x: number, y: number, size: number, key: string, level: number, status = 'have', progress = 0) {
    const module = core.MODULES[key];
    const { node, pen } = this.canvasNode(parent, 'Brick', x, y, size, size);
    const subject = this.art.moduleIcon(key);
    if (!subject) {
      drawBrick(pen, 0, 0, size, core.FIELDS[module.field].color, module.glyph, level, status, false, progress);
      return;
    }
    const faded = status === 'missing';
    drawModulePlate(pen, size, module.axis, level, faded);
    if (level >= 3) {
      const rim = this.art.moduleIcon(level === 3 ? 'module-silver' : 'module-gold')!;
      this.art.place(node, rim, 0, 0, size, size).grayscale = faded;
    }
    this.art.place(node, subject, size * 0.15, size * 0.14, size * 0.7, size * 0.7).grayscale = faded;
    const { node: indicator, pen: overlay } = this.canvasNode(node, 'ModuleIndicator', 0, 0, size, size);
    if (progress > 0 && progress < 1) {
      overlay.rect(size * 0.13, size * 0.85, size * 0.54, size * 0.082, '#313a34', 1);
      overlay.rect(size * 0.13, size * 0.85, size * 0.54 * progress, size * 0.082, '#f3cf79', 1);
    }
    const depth = Math.round(size * 0.28);
    const corner = size - depth - 1;
    overlay.rect(corner, corner, depth, depth, '#e9d6b2', 2);
    overlay.rect(corner + 1, corner + 1, depth - 2, depth - 2, '#49382b', 1);
    this.text(indicator, String(level), corner, corner, depth, depth, Math.max(7, Math.round(size * 0.24)), '#fff8e9', true)
      .horizontalAlign = HorizontalTextAlignment.CENTER;
  }

  private text(parent: Node, value: any, x: number, y: number, width: number, height = 24, size = 14, color = colors.ink, bold = false) {
    const node = this.box(parent, String(value).slice(0, 40), x, y, width, height);
    const label = node.addComponent(Label);
    label.string = String(value ?? '');
    label.fontSize = size;
    label.lineHeight = size + 7;
    label.color = new Color(color);
    label.isBold = bold;
    label.overflow = Label.Overflow.SHRINK;
    label.enableWrapText = true;
    label.horizontalAlign = HorizontalTextAlignment.LEFT;
    label.verticalAlign = VerticalTextAlignment.CENTER;
    return label;
  }

  private paragraph(parent: Node, value: string, y: number, muted = false, x = 0, width = this.width - 40, size = 14, color?: string) {
    const label = this.text(parent, value, x, y, width, 28, size, color || (muted ? colors.muted : colors.ink));
    label.overflow = Label.Overflow.RESIZE_HEIGHT;
    label.verticalAlign = VerticalTextAlignment.TOP;
    const key = `${width}|${size}|${value}`;
    let measured = this.textHeights.get(key);
    if (measured === undefined) {
      // A new string has to be laid out now because everything below it is positioned from its height.
      label.updateRenderData(true);
      measured = label.node.getComponent(UITransform).height;
      if (this.textHeights.size > 1500) this.textHeights.clear();
      this.textHeights.set(key, measured);
    } else {
      // Already measured on a previous render: let the normal render pass build the label's render
      // data, and just reserve the known height so the rest of the page keeps its layout.
      label.node.getComponent(UITransform).setContentSize(width, measured);
    }
    return Math.max(size + 12, measured) + 10;
  }

  private image(parent: Node, resource: string, x: number, y: number, width: number, height: number, tint?: string) {
    const node = this.box(parent, resource, x, y, width, height);
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    if (tint) sprite.color = new Color(tint);
    const apply = (frame: SpriteFrame) => { if (node.isValid) sprite.spriteFrame = frame; };
    if (this.frames.has(resource)) apply(this.frames.get(resource));
    else if (this.frameLoads.has(resource)) this.frameLoads.get(resource).push(apply);
    else {
      this.frameLoads.set(resource, [apply]);
      resources.load(resource + '/texture', Texture2D, (error, texture) => {
        const callbacks = this.frameLoads.get(resource) || [];
        this.frameLoads.delete(resource);
        if (error) { console.warn('Artwork unavailable:', resource, error.message); return; }
        const frame = new SpriteFrame();
        frame.texture = texture;
        this.frames.set(resource, frame);
        callbacks.forEach(callback => callback(frame));
      });
    }
    return node;
  }

  // Every icon is the same white line art tinted at runtime; keep one code path so they stay consistent.
  private navIcon(parent: Node, name: string, x: number, y: number, size: number, tint: string) {
    return this.image(parent, 'icons/' + name, x, y, size, size, tint);
  }

  // A person's photo: the smiling expression cropped to head and shoulders.
  private portrait(parent: Node, art: string, x: number, y: number, size: number) {
    if (this.art.ready) this.art.place(parent, this.art.avatar(art), x, y, size, size);
  }

  private clickable(node: Node, callback: () => void, enabled = true) {
    const button = node.addComponent(Button);
    button.interactable = enabled;
    button.transition = Button.Transition.SCALE;
    button.zoomScale = 0.97;
    node.on(Button.EventType.CLICK, () => {
      try {
        // CLICK means this press has finished. Clear the touch guard before running the action:
        // otherwise apply()/notify() can both skip rendering, leaving grey buttons and stale text
        // even though core.toggleAssign()/assign() already changed the project correctly.
        this.activeTouches.clear();
        this.playSound('click');
        // Acting on a menu while its explanation is open counts as having read it. For a forced tap,
        // only the highlighted group counts; every other control still works but leaves the tip up.
        const tapAllowed = !this.menuTapNodes.size || this.menuTapNodes.has(node);
        if (this.menuAck && node.parent?.name !== 'Bubble' && tapAllowed) { this.state = core.markSeen(this.state, this.menuAck); this.menuAck = null; this.save(); }
        callback();
      }
      catch (error) { this.notify(error.message || '本次操作未执行。'); }
    });
    return node;
  }

  private pressDecorations(hotspot: Node, decorations: Node[]) {
    if (!decorations.length) return;
    const scaleTo = (scale: number) => {
      for (const decoration of decorations) {
        Tween.stopAllByTarget(decoration);
        tween(decoration).to(0.08, { scale: new Vec3(scale, scale, 1) }).start();
      }
    };
    hotspot.on(Node.EventType.TOUCH_START, () => scaleTo(0.8));
    hotspot.on(Node.EventType.TOUCH_END, () => scaleTo(1));
    hotspot.on(Node.EventType.TOUCH_CANCEL, () => scaleTo(1));
  }

  private button(parent: Node, title: string, x: number, y: number, width: number, height: number, callback: () => void, primary = false, disabled = false, icon?: string, anchor?: string, reason?: string) {
    const node = this.box(parent, title, x, y, width, height, disabled ? colors.pale : primary ? colors.green : colors.soft, 8);
    // A greyed button with a reason still takes the tap and says why, instead of staying silent.
    this.clickable(node, disabled && reason ? () => this.notify(reason) : callback, !disabled || !!reason);
    // Grouped buttons all carry an icon so a row never mixes iconed and plain buttons; the icon sits
    // before the centred title.
    if (icon && !title) this.navIcon(node, icon, (width - 20) / 2, (height - 20) / 2, 20, disabled ? colors.muted : primary ? '#ffffff' : colors.green);
    if (title) {
      const iconSize = icon ? 16 : 0;
      const textWidth = Math.min(width - 12 - iconSize, title.length * 14 + 4);
      const start = (width - textWidth - (icon ? iconSize + 6 : 0)) / 2;
      if (icon) this.navIcon(node, icon, Math.max(6, start), (height - iconSize) / 2, iconSize, disabled ? colors.muted : primary ? '#ffffff' : colors.green);
      const label = this.text(node, title, icon ? Math.max(6, start) + iconSize + 6 : 0, 0, icon ? Math.min(width - Math.max(6, start) - iconSize - 10, textWidth) : width, height, 14, disabled ? colors.muted : primary ? colors.paper : colors.green, primary);
      label.enableWrapText = false;
      label.horizontalAlign = icon ? HorizontalTextAlignment.LEFT : HorizontalTextAlignment.CENTER;
    }
    if (anchor) this.anchors.set(anchor, node);
    return node;
  }

  // Card-style choice with a title line and a wrapped detail line.
  private choice(parent: Node, y: number, title: string, detail: string, callback: () => void, options: any = {}) {
    const width = this.width - 40;
    const node = this.box(parent, title, 0, y, width, 60);
    // In a menu all card art goes onto one shared canvas. Keep the drawing order: card background
    // first, then the tag / chips / avatar / radar that sit on top of it.
    const batched = !!this.shapePen && (parent === this.shapeRoot || !!(parent as any).inBatch);
    const pen = batched ? this.shapePen! : new Pen(node.addComponent(Graphics));
    const ox = batched ? (node as any).ax : 0;
    const oy = batched ? (node as any).ay : 0;
    const shapes: (() => void)[] = [];
    let cursor = 12;
    if (options.icon) this.image(node, 'icons/' + options.icon, 14, 14, 20, 20, options.disabled ? colors.muted : colors.green);
    if (options.avatar) this.portrait(node, options.avatar, 6, 6, 38);
    if (options.brick) drawBrick(this.canvasNode(node, 'Brick', 8, 10, 30, 30).pen, 0, 0, 30, core.FIELDS[options.brick.field].color, options.brick.glyph, 1, 'have');
    const left = options.icon || options.avatar || options.brick ? 44 : 14;
    // A person card carries a small ability radar on the right; the text column makes room for it.
    const side = options.radar ? 70 : 0;
    this.text(node, title, left, cursor, width - left - side - (options.tag ? 70 : 14), 22, 15, options.disabled ? colors.muted : colors.ink, true);
    if (options.tag) {
      const tagFill = options.tagColor || colors.gold;
      const tag = this.box(node, 'Tag', width - 62 - side, cursor + 1, 50, 20, batched ? undefined : tagFill, 10);
      if (batched) shapes.push(() => pen.rect((tag as any).ax, (tag as any).ay, 50, 20, tagFill, 10));
      this.text(tag, options.tag, 0, 0, 50, 20, 11, '#ffffff', true).horizontalAlign = HorizontalTextAlignment.CENTER;
    }
    cursor += 26;
    if (detail && options.compact) {
      this.text(node, detail, left, cursor - 2, width - left - 14 - side, 18, 12, colors.muted);
      cursor += 20;
    } else if (detail) cursor += this.paragraph(node, detail, cursor, true, left, width - left - 14 - side, 12) - 4;
    if (options.chips?.length) cursor = this.chips(node, options.chips, left, cursor, width - left - 14 - side, batched ? { pen, ox, oy, shapes } : undefined) + 4;
    if (options.radar) {
      cursor = Math.max(cursor, 74);
      if (batched) shapes.push(() => this.miniRadar(null, ox + width - side + 4, oy + 8, 60, options.radar, pen));
      else this.miniRadar(node, width - side + 4, 8, 60, options.radar);
    }
    const height = cursor + 8;
    node.getComponent(UITransform).setContentSize(width, height);
    // An irreversible, ready-to-go action gets a heavier gold frame and a stripe on its left edge,
    // so it reads as the one thing to notice at the bottom of a long page.
    const emphasis = !!options.emphasis && !options.disabled;
    pen.rect(ox, oy, width, height, emphasis ? '#fff1cf' : options.highlight ? '#fff8e6' : colors.paper, 10);
    pen.frame(ox, oy, width, height, emphasis || options.highlight ? colors.gold : colors.line, emphasis ? 3 : options.highlight ? 2 : 1, 10);
    shapes.forEach(draw => draw());
    if (emphasis) pen.rect(ox, oy, 5, height, colors.gold, 3);
    this.clickable(node, callback, !options.disabled);
    if (options.anchor) this.anchors.set(options.anchor, node);
    return height;
  }

  // The height choice() will give this card, worked out without building it.
  private choiceHeight(detail: string, options: any = {}) {
    const width = this.width - 40;
    const left = options.icon || options.avatar || options.brick ? 44 : 14;
    const side = options.radar ? 70 : 0;
    let cursor = 38;
    if (detail && options.compact) cursor += 20;
    else if (detail) cursor += this.measure(detail, width - left - 14 - side, 12) - 4;
    if (options.chips?.length) cursor = this.chipsBottom(options.chips, left, cursor, width - left - 14 - side) + 4;
    if (options.radar) cursor = Math.max(cursor, 74);
    return cursor + 8;
  }

  // What paragraph() returns for this text, measured once on a throwaway node and cached.
  private measure(value: string, width: number, size: number) {
    const measured = this.textHeights.get(`${width}|${size}|${value}`);
    if (measured !== undefined) return Math.max(size + 12, measured) + 10;
    const scratch = this.box(this.stage, 'Measure', 0, 0, width, 1);
    const height = this.paragraph(scratch, value, 0, true, 0, width, size);
    scratch.destroy();
    return height;
  }

  // A card in a long list: built now if it is near the viewport, otherwise when the page scrolls to it.
  private listChoice(parent: Node, y: number, many: boolean, title: string, detail: string, callback: () => void, options: any = {}) {
    if (many && this.lazyWindow) {
      const height = this.choiceHeight(detail, options);
      if (this.defer(y, height, () => this.choice(parent, y, title, detail, callback, options))) return height;
    }
    return this.choice(parent, y, title, detail, callback, options);
  }

  private defer(y: number, height: number, build: () => void) {
    const window = this.lazyWindow;
    if (!window || (y + height >= window[0] && y <= window[1])) return false;
    this.lazy.push({ y, h: height, build });
    return true;
  }

  private materialize() {
    if (!this.lazy.length || !this.scrollView) return;
    const top = this.scrollView.getScrollOffset().y;
    const low = top - this.scrollHeight / 2;
    const high = top + this.scrollHeight * 1.5;
    const waiting = this.lazy;
    this.lazy = [];
    for (const item of waiting) {
      if (item.y + item.h >= low && item.y <= high) item.build();
      else this.lazy.push(item);
    }
  }

  // Tag chips coloured by rarity (green → blue → purple → gold); anything harmful is dark grey with a "!".
  private chipLayout(items: any[], x: number, y: number, width: number) {
    let cursorX = x;
    let cursorY = y;
    const spots = items.map((item: any) => {
      const chipWidth = item.name.length * 12 + 14 + (item.warn ? 10 : 0);
      if (cursorX + chipWidth > x + width && cursorX > x) { cursorX = x; cursorY += 22; }
      const spot = { x: cursorX, y: cursorY, width: chipWidth };
      cursorX += chipWidth + 6;
      return spot;
    });
    return { spots, bottom: cursorY + 22 };
  }

  private chipsBottom(items: any[], x: number, y: number, width: number) {
    return this.chipLayout(items, x, y, width).bottom;
  }

  private chips(parent: Node, items: any[], x: number, y: number, width: number, shared?: { pen: Pen; ox: number; oy: number; shapes: (() => void)[] }) {
    const layout = this.chipLayout(items, x, y, width);
    items.forEach((item: any, index: number) => {
      const label = (item.warn ? '! ' : '') + item.name;
      const { x: cx, y: cy, width: chipWidth } = layout.spots[index];
      const fill = toneColors[item.tone] || colors.green;
      if (shared) {
        shared.shapes.push(() => shared.pen.rect(shared.ox + cx, shared.oy + cy, chipWidth, 18, fill, 9));
        this.text(parent, label, cx, cy, chipWidth, 18, 11, '#ffffff', true).horizontalAlign = HorizontalTextAlignment.CENTER;
      } else {
        const chip = this.box(parent, 'Chip', cx, cy, chipWidth, 18, fill, 9);
        this.text(chip, label, 0, 0, chipWidth, 18, 11, '#ffffff', true).horizontalAlign = HorizontalTextAlignment.CENTER;
      }
    });
    return layout.bottom;
  }

  // Six abilities as a radar, mapped onto the same axes as a project's six dimensions.
  private abilityValues(abilities: any) {
    const out: any = {};
    for (const key of core.DIM_KEYS) out[key] = abilities[key === 'stability' ? 'discover' : key] || 0;
    return out;
  }

  private miniRadar(parent: Node | null, x: number, y: number, size: number, abilities: any, shared?: Pen) {
    const pen = shared || this.canvasNode(parent!, 'MiniRadar', x, y, size, size).pen;
    const baseX = shared ? x : 0;
    const baseY = shared ? y : 0;
    const values = this.abilityValues(abilities);
    const center = size / 2;
    const radius = size / 2 - 4;
    const point = (index: number, value: number) => {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / 6;
      return [baseX + center + Math.cos(angle) * radius * value / 100, baseY + center + Math.sin(angle) * radius * value / 100];
    };
    const ring = core.DIM_KEYS.map((_key: string, index: number) => point(index, 100));
    pen.poly(([] as number[]).concat(...ring), colors.pale);
    const shape = core.DIM_KEYS.map((key: string, index: number) => point(index, values[key]));
    pen.poly(([] as number[]).concat(...shape), colors.green, 170);
  }

  // A tap target over a drawn brick; tapping toggles its card. The card belongs to the board it was tapped on.
  // `gap` is the label height under the brick, so the card opens below the label instead of over the icon.
  private brickSpot(node: Node, x: number, y: number, size: number, item: any, gap = 34) {
    const key = node.name + '|' + (item.module || item.name) + '|' + Math.round(x) + ',' + Math.round(y);
    const spot = this.box(node, 'Spot', x, y, size, size);
    this.clickable(spot, () => {
      this.brickTip = this.brickTip?.key === key ? null : { key, board: node.name, x, y, size, gap, item };
      this.render();
    });
  }

  private moduleBarKeys(metrics: any) {
    return core.DIM_KEYS.filter((key: string) => !metrics?.active || metrics.active[key]);
  }

  private moduleBarsHeight(metrics: any, dark = false) {
    const keys = this.moduleBarKeys(metrics);
    if (!keys.length) return 0;
    const hasExpect = !dark && keys.some((key: string) => Math.round(metrics.expected?.[key] || 0) > Math.round(metrics.dimensions?.[key] || 0));
    return keys.length * (dark ? 20 : 28) + (hasExpect ? 18 : 4);
  }

  private moduleBars(parent: Node, y: number, metrics: any, width: number, offsetX = 0, dark = false) {
    const keys = this.moduleBarKeys(metrics);
    if (!keys.length) return 0;
    const rowH = dark ? 20 : 28;
    const nameW = dark ? 34 : 42;
    const valW = dark ? 52 : 68;
    const barX = nameW + 6;
    const barW = Math.max(40, width - barX - valW - 6);
    const barH = dark ? 8 : 10;
    const hasExpect = keys.some((key: string) => Math.round(metrics.expected?.[key] || 0) > Math.round(metrics.dimensions?.[key] || 0));
    const totalH = this.moduleBarsHeight(metrics, dark);
    const { node, pen } = this.canvasNode(parent, 'ModuleBars', offsetX, y, width, totalH);
    const trackBg = dark ? '#2b3d35' : colors.pale;
    const expFill = dark ? '#e0a526' : '#e0b354';
    const curFill = dark ? '#52b788' : colors.green;
    const nameColor = dark ? '#cfe3d8' : colors.muted;
    const valColor = dark ? '#ffffff' : colors.ink;
    keys.forEach((key: string, index: number) => {
      const rowY = index * rowH;
      const name = core.DIMENSIONS.find(item => item.key === key)?.name || key;
      const cur = Math.max(0, Math.min(100, Math.round(metrics.dimensions?.[key] || 0)));
      const exp = Math.max(cur, Math.min(100, Math.round(metrics.expected?.[key] || cur)));
      const by = rowY + Math.floor((rowH - barH) / 2);
      pen.rect(barX, by, barW, barH, trackBg, barH / 2);
      if (exp > 0) pen.rect(barX, by, Math.max(barH, barW * exp / 100), barH, expFill, barH / 2);
      if (cur > 0) pen.rect(barX, by, Math.max(barH, barW * cur / 100), barH, curFill, barH / 2);
      this.text(node, name, 0, rowY, nameW, rowH, dark ? 10 : 12, nameColor);
      const label = exp > cur ? `${cur}→${exp}` : (dark ? String(cur) : cur + ' 分');
      this.text(node, label, barX + barW + 6, rowY, valW, rowH, dark ? 10 : 12, valColor, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
    });
    if (!dark && hasExpect) this.text(node, '绿条为当前 · 黄条为做完预期', 0, keys.length * rowH, width, 16, 10, colors.muted);
    return totalH;
  }

  private workBars(
    parent: Node,
    y: number,
    items: { key: string; fresh: number; kept: number; total: number; active?: boolean }[],
    width: number,
    options: { title?: string; caption?: string; anchor?: string; single?: boolean } = {}
  ) {
    if (!items.length) return 0;
    const rowH = 22;
    const nameW = 36;
    const valW = 86;
    const barX = nameW + 6;
    const barW = Math.max(40, width - barX - valW - 6);
    const barH = 8;
    const maxTotal = Math.max(1, ...items.map(item => item.total));
    const hasKept = items.some(item => item.kept > 0.05);
    const titleH = options.title ? 24 : 0;
    const caption = options.caption !== undefined ? options.caption : (hasKept ? '深绿为已有复用 · 浅绿为本作还需（单人约需天数）' : '');
    const captionH = caption ? 18 : 4;
    const totalH = titleH + items.length * rowH + captionH;
    const { node, pen } = this.canvasNode(parent, 'PlanWorkBars', 0, y, width, totalH);
    if (options.anchor) this.anchors.set(options.anchor, node);
    if (options.title) this.text(node, options.title, 0, 0, width, 22, 13, colors.ink, true);
    const single = options.single !== false;
    const capacity = single ? 1 : this.state.staff.reduce((total: number, person: any) => total + person.speed / 100, 0);
    const days = (v: number) => v <= 0.01 ? 0 : single ? Math.max(1, Math.round(v)) : capacity > 0.0001 ? Math.max(1, Math.ceil(v / capacity)) : 0;
    items.forEach((item, index) => {
      const rowY = titleH + index * rowH;
      const name = core.DIMENSIONS.find(dim => dim.key === item.key)?.name || item.key;
      const by = rowY + Math.floor((rowH - barH) / 2);
      pen.rect(barX, by, barW, barH, colors.pale, barH / 2);
      const totalPx = item.total > 0.01 ? Math.max(barH, barW * item.total / maxTotal) : 0;
      const keptPx = item.total > 0.01 && item.kept > 0.01 ? Math.round(totalPx * item.kept / item.total) : 0;
      if (item.fresh > 0.01) pen.rect(barX, by, totalPx, barH, '#a5ccb9', barH / 2);
      if (keptPx > 0) pen.rect(barX, by, Math.max(barH, keptPx), barH, colors.green, barH / 2);
      this.text(node, name, 0, rowY, nameW, rowH, 11, colors.muted);
      const fDays = days(item.fresh);
      const tDays = days(item.total);
      const label = item.kept > 0.05
        ? `还需 ${fDays} / 共 ${tDays} 天`
        : item.total > 0.01
          ? `${fDays} 天`
          : item.active ? '0 天' : '—';
      this.text(node, label, barX + barW + 6, rowY, valW, rowH, 11, item.total > 0.01 || item.active ? colors.ink : colors.muted, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
    });
    if (caption) this.text(node, caption, 0, titleH + items.length * rowH + 2, width, 16, 10, colors.muted);
    return totalH;
  }

  // Where the open card sits on a board and how much room it needs below the tapped brick.
  private tipLayout(boardName: string) {
    const tip = this.brickTip;
    if (!tip || tip.board !== boardName) return null;
    const buttons = [...(tip.item.route ? [{ text: tip.item.route.menu === 'project' ? '看作品' : '看模块', route: tip.item.route }] : []), ...(tip.item.actions || [])];
    const barsH = tip.item.metrics ? this.moduleBarsHeight(tip.item.metrics, true) + 6 : 0;
    const cardH = 72 + barsH + Math.ceil(buttons.length / 2) * 32;
    return { tip, buttons, barsH, cardH, bottom: tip.y + tip.size + tip.gap + cardH + 6 };
  }

  // The card for the tapped brick: name, state and a note, plus a way into the next layer and whatever
  // can be done with the module (build the next tier, rebuild, license).
  private brickTipCard(node: Node, width: number, _height: number) {
    const layout = this.tipLayout(node.name);
    if (!layout || !layout.tip.key.startsWith(node.name + '|')) return;
    const { tip, buttons, barsH, cardH } = layout;
    const cardW = Math.min(250, width - 8);
    const x = Math.max(4, Math.min(width - cardW - 4, tip.x + tip.size / 2 - cardW / 2));
    const y = tip.y + tip.size + tip.gap;
    const card = this.box(node, 'Tip', x, y, cardW, cardH);
    // Not part of the page's shared bottom layer: the bricks and the workbench drawn above that layer
    // would otherwise cover the card's background and leave white text on a light page.
    (card as any).inBatch = false;
    new Pen(card.addComponent(Graphics)).rect(0, 0, cardW, cardH, colors.night, 10, 245);
    card.on(Node.EventType.TOUCH_START, () => undefined);
    this.text(card, tip.item.name, 10, 6, cardW - 20, 20, 13, '#ffffff', true);
    this.text(card, tip.item.detail || '', 10, 26, cardW - 20, 18, 11, '#cfe3d8');
    this.text(card, tip.item.note || '', 10, 44, cardW - 20, 28, 10, '#cfe3d8');
    if (tip.item.metrics) this.moduleBars(card, 72, tip.item.metrics, cardW - 20, 10, true);
    const cell = (cardW - 26) / 2;
    buttons.forEach((item: any, index: number) => {
      const bx = 10 + (index % 2) * (cell + 6);
      const by = 72 + barsH + Math.floor(index / 2) * 32;
      this.button(card, item.text, bx, by, cell, 28, () => {
        this.brickTip = null;
        if (item.route) this.openMenu(item.route.menu, item.route.id);
        else this.dispatch(item.action, item.data);
      }, index === 0, !!item.disabled, undefined, undefined, item.reason);
    });
  }

  // Monthly ability record as six lines, with ticks on the days something happened to the person.
  private trace(parent: Node, y: number, trace: any[], history: any[]) {
    const width = this.width - 40;
    const height = 150;
    const { node, pen } = this.canvasNode(parent, 'Trace', 0, y, width, height);
    const left = 28;
    const right = width - 8;
    const top = 8;
    const bottom = height - 40;
    const lineColors = ['#c8574f', '#3b6ea5', '#2f7d63', '#d39a1e', '#9b6fb0', '#76877d'];
    const first = trace[0].day;
    const last = trace[trace.length - 1].day;
    const xOf = (day: number) => left + (right - left) * (last > first ? (day - first) / (last - first) : 0);
    const yOf = (value: number) => bottom - (bottom - top) * value / 100;
    for (const value of [0, 50, 100]) {
      pen.line(left, yOf(value), right, yOf(value), colors.line, 1);
      this.text(node, String(value), 0, yOf(value) - 8, left - 4, 16, 9, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
    }
    core.ABILITY_KEYS.forEach((key: string, index: number) => {
      for (let step = 1; step < trace.length; step++) pen.line(xOf(trace[step - 1].day), yOf(trace[step - 1].a[key]), xOf(trace[step].day), yOf(trace[step].a[key]), lineColors[index], 1.6);
    });
    for (const item of history) if (item.day >= first && item.day <= last) pen.circle(xOf(item.day), bottom + 6, 2.5, colors.amber);
    core.ABILITIES.forEach((ability: any, index: number) => {
      const x = left + index * (right - left) / 6;
      this.box(node, 'Key', x, bottom + 16, 10, 4, lineColors[index], 2);
      this.text(node, ability.name, x + 12, bottom + 10, 40, 16, 10, colors.muted);
    });
    this.text(node, core.dateText(first), left, height - 14, 120, 14, 9, colors.muted);
    this.text(node, core.dateText(last) + ' · 橙点为档案事件', right - 200, height - 14, 200, 14, 9, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
    return height;
  }

  private clear() {
    this.art.clear();
    this.staffSwipe = null;
    this.anchors.clear();
    this.groupTops.clear();
    this.lazy = [];
    this.shapePen = null;
    this.shapeRoot = null;
    this.scrollView = null;
    this.scrollBody = null;
    for (const child of [...this.stage.children]) { child.removeFromParent(); child.destroy(); }
  }

  private scroller(y: number, height: number) {
    const scrollNode = this.box(this.stage, 'Scroll', 20, y, this.width - 40, Math.max(50, height));
    const viewport = this.box(scrollNode, 'Viewport', 0, 0, this.width - 40, Math.max(50, height));
    viewport.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
    const body = this.box(viewport, 'Content', 0, 0, this.width - 40, height);
    const scroll = scrollNode.addComponent(ScrollView);
    scroll.content = body;
    scroll.horizontal = false;
    scroll.vertical = true;
    scroll.elastic = true;
    scroll.cancelInnerEvents = true;
    scrollNode.on(ScrollView.EventType.SCROLLING, () => this.materialize());
    this.scrollView = scroll;
    this.scrollBody = body;
    this.scrollHeight = height;
    return { body, finish: (length: number) => {
      body.getComponent(UITransform).setContentSize(this.width - 40, Math.max(height, length + 20));
      scroll.elastic = length + 20 > height;
    } };
  }

  private render() {
    if (!this.stage || !this.state) return;
    if (this.activeTouches.size) { this.renderPending = true; return; }
    // Bankruptcy opens its own screen once per failed run, including when a failed save is loaded
    // (the day loop is already stopped then, so only render sees it).
    if (this.state.over && !this.overScreenShown) {
      this.overScreenShown = true;
      this.resumeAfterMenu = false;
      this.routes = [{ menu: 'gameover' }];
      this.scrollBottom = false;
    }
    const key = this.routes.map((route: any) => route.menu + (route.id || '') + (route.dim || '')).join('>');
    if (key !== this.scrollKey) this.tip = null;
    // Keep the focused EditBox alive: defer redraws of the same page until editing ends. A route
    // change still redraws immediately and clears a stale guard (a few platforms do not dispatch
    // editing-did-ended), so the screen can never stay frozen on an old page.
    if (this.editing && key === this.scrollKey) { this.renderPending = true; return; }
    if (this.editing) this.editing = false;
    this.renderPending = false;
    // Any tutorial note on the main screen freezes the clock, forced taps included. Pausing only for
    // "知道了" notes let the days keep running behind tips that asked the player to go and hire someone.
    if (this.playing && !this.routes.length && !this.state.event && !this.state.over && content.guide(this.state, null, true)) {
      this.guidePaused = true;
      this.playing = false;
      this.elapsed = 0;
    }
    // A day tick re-renders the whole page. Without carrying the offset over, scrolling down while the
    // clock ran snapped back to the top every tick. A different screen starts at the top again.
    const keep = key === this.scrollKey && this.scrollView ? this.scrollView.getScrollOffset().y : 0;
    this.scrollKeep = keep;
    this.clear();
    this.box(this.stage, 'Paper', 0, 0, this.width, this.height, colors.bg);
    // A screen that throws half-way used to leave a blank page with no way back. Draw the reason on
    // the page instead, and keep the bottom navigation alive so the player can still move around.
    try {
      if (this.routes.length) {
        this.choosingOfficePage = false;
        this.renderMenu();
      } else this.renderStudio();
    } catch (error: any) {
      console.error('Render failed:', error);
      this.text(this.stage, '这一页没能画出来：' + (error?.message || error), 20, this.top + 70, this.width - 40, 60, 13, colors.danger);
      this.button(this.stage, '返回工作室', 20, this.top + 130, this.width - 40, 44, () => { this.routes = []; this.playing = false; this.render(); }, true);
    }
    // Restore the player's scroll position before measuring the guide anchor: renderGuide() may need
    // to scroll back up to a tip near the top (the exhibition buttons right after the promotion
    // cards), and a restore after it would silently undo that scroll and misplace the highlight.
    if (keep > 1 && this.scrollView) this.scrollView.scrollToOffset(new Vec2(0, keep), 0);
    this.materialize();
    if (this.marketModal) this.renderMarketModal();
    this.renderGuide();
    // Applied after the guide so a tip cannot undo the jump to the bottom of the company page.
    // If a tip points somewhere else, let its own scroll win and keep the request pending: the next
    // render (after the tip is read) lands on the release button instead of hiding the highlight.
    if (this.scrollBottom && this.scrollView && this.scrollBody && (!this.guideAnchor || this.guideAnchor === 'launch')) {
      this.scrollBottom = false;
      const max = Math.max(0, this.scrollBody.getComponent(UITransform).height - this.scrollHeight);
      this.scrollView.scrollToOffset(new Vec2(0, max), 0);
    }
    if (this.scrollTo && this.scrollTarget !== null && this.scrollView && this.scrollBody) {
      const max = Math.max(0, this.scrollBody.getComponent(UITransform).height - this.scrollHeight);
      this.scrollView.scrollToOffset(new Vec2(0, Math.min(max, Math.max(0, this.scrollTarget - 8))), 0);
      this.scrollTo = '';
    }
    this.scrollTarget = null;
    this.materialize();
    this.scrollKey = key;
    if (this.tip) this.renderTip();
    if (this.notice || this.storageIssue) {
      const message = this.notice || this.storageIssue;
      const toast = this.box(this.stage, 'Toast', 20, this.height - this.bottom - 130, this.width - 40, 52, colors.night, 12, 235);
      this.text(toast, message, 16, 0, this.width - 128, 52, 13, '#ffffff').horizontalAlign = HorizontalTextAlignment.CENTER;
      this.button(toast, '', this.width - 82, 8, 34, 36, () => this.clearNotice(), false, false, 'X', 'dismiss-notice');
      // Dismissing drops the sticky storage warning too, so it cannot come straight back on the next render.
      this.clickable(toast, () => { this.notice = ''; this.storageIssue = ''; this.render(); });
      const opacity = toast.addComponent(UIOpacity);
      // Fade only when the message is new. Re-animating on every re-render made one notice flash several
      // times while the clock was running, which read as the same tip popping up four times.
      if (this.noticeFresh) { opacity.opacity = 0; tween(opacity).to(0.15, { opacity: 255 }).start(); this.noticeFresh = false; }
      else opacity.opacity = 255;
    }
  }

  private showTip(title: string, text: string) {
    this.tip = { title, text };
    this.render();
  }

  // A floating card over the page; tapping anywhere closes it.
  private renderTip() {
    const tip = this.tip!;
    const close = () => { this.tip = null; this.render(); };
    this.clickable(this.box(this.stage, 'TipScrim', 0, 0, this.width, this.height, colors.night, 0, 130), close);
    const width = this.width - 56;
    const card = this.box(this.stage, 'TipCard', 28, 0, width, 10);
    this.text(card, tip.title, 18, 14, width - 70, 26, 16, colors.ink, true);
    const height = 46 + this.paragraph(card, tip.text, 46, false, 18, width - 36, 14) + 8;
    card.getComponent(UITransform).setContentSize(width, height);
    card.setPosition(28, -Math.max(this.top, (this.height - height) / 2));
    this.box(card, 'TipBg', 0, 0, width, height, colors.paper, 14).setSiblingIndex(0);
    this.button(card, '', width - 46, 8, 34, 34, close, false, false, 'X');
  }

  private renderStudio() {
    const state = this.state;
    const width = this.width;
    const inner = width - 40;
    const header = platform.header();
    const top = header.top;
    const headerRight = width - Math.max(20, header.capsule);
    // On the mini program the header shares a row with the native capsule; the reserved width is a
    // best-effort guess, so keep the play/speed buttons a little further in rather than let the
    // last speed chip touch the capsule on devices whose capsule is wider than reported.
    const controlsRight = headerRight - (platform.mini ? 22 : 8);
    // Play/pause plus the two speed caps (1x and 4x). The 12x button was removed: it made the clock
    // outrun the interface and left no time to read what was happening.
    const SPEEDS = [1, 4];
    const controlsLeft = controlsRight - (SPEEDS.length + 1) * 40;
    const companyName = state.company || '造游工坊';
    this.text(this.stage, companyName, 20, top, controlsLeft - 32, 24, 17, colors.ink, true);
    this.text(this.stage, core.dateText(state.day), 20, top + 24, controlsLeft - 32, 18, 11, this.playing ? colors.green : colors.muted);
    this.button(this.stage, '', controlsLeft, top + 2, 40, 40, () => this.dispatch('clock'), true, false, this.playing ? 'Pause' : 'Play', 'clock');
    SPEEDS.forEach((value, index) => this.button(this.stage, value + '×', controlsLeft + 40 + index * 40, top + 2, 38, 40, () => { this.speed = value; this.render(); }, this.speed === value));
    const financesY = top + 52;
    const finance = this.box(this.stage, 'Finance', 20, financesY, inner, 42, colors.paper, 10);
    this.anchors.set('finance', finance);
    const column = inner / 3;
    const cashLabel = [['资金', content.money(state.cash)], ['月开支', content.money(core.monthlyCost(state))], ['本月收入', content.money(state.ledger.income)]].map(([name, value], index) => {
      this.text(finance, name, 10 + column * index, 3, column - 10, 16, 10, colors.muted);
      return this.text(finance, value, 10 + column * index, 18, column - 12, 22, 15, index === 0 ? colors.green : index === 2 ? colors.amber : colors.ink, true);
    })[0];
    const navY = this.height - this.bottom - 58;
    this.box(this.stage, 'NavigationBackground', 0, navY - 8, width, 66 + this.bottom, colors.paper);
    navigation.forEach(([menu, title, icon], index) => {
      const cellWidth = width / navigation.length;
      const lock = content.menuLock(state, menu);
      const node = this.box(this.stage, title, index * cellWidth, navY, cellWidth, 54);
      this.clickable(node, () => {
        if (lock) { this.notify(title + '：' + lock + '。'); return; }
        // "项目" always opens the project page. With no running title it offers 接委托 and 新项目,
        // so the player chooses instead of being dropped straight into the setup form.
        const id = ['project', 'market'].includes(menu) ? this.watching : undefined;
        this.openMenu(menu, id);
      });
      this.navIcon(node, lock ? 'Lock' : icon, (cellWidth - 22) / 2, 5, 22, lock ? colors.line : colors.green);
      this.text(node, title, 0, 32, cellWidth, 18, 11, lock ? colors.muted : colors.ink).horizontalAlign = HorizontalTextAlignment.CENTER;
      this.anchors.set('nav-' + menu, node);
    });
    const contentY = financesY + 50;
    const open = core.liveProjects(state);
    // Several projects at once: a tab strip picks which one the main screen speaks for.
    const shown = open.find((item: any) => item.id === this.watching) || open[0];
    if (shown) this.watching = shown.id;
    let contentTop = contentY;
    if (open.length > 1) {
      const strip = this.box(this.stage, 'Projects', 20, contentY, inner, 38);
      const index = open.findIndex((item: any) => item.id === shown.id);
      const previous = this.box(strip, 'PreviousProject', 0, 0, 36, 34, colors.soft, 8);
      this.navIcon(previous, 'ArrowLeft', 8, 7, 20, colors.green);
      this.clickable(previous, () => { this.watching = open[(index + open.length - 1) % open.length].id; this.render(); });
      const next = this.box(strip, 'NextProject', inner - 36, 0, 36, 34, colors.soft, 8);
      this.navIcon(next, 'ChevronRight', 8, 7, 20, colors.green);
      this.clickable(next, () => { this.watching = open[(index + 1) % open.length].id; this.render(); });
      this.text(strip, `${shown.name}${shown.released ? ' · 补丁' : ''} · ${index + 1}/${open.length}`, 44, 0, inner - 88, 34, 12, colors.green, true).horizontalAlign = HorizontalTextAlignment.CENTER;
      contentTop = contentY + 44;
    }
    const project = shown;
    // Illustrated rooms keep their artwork ratio. Short screens scroll the panels below into view.
    const shrink = Math.max(0, Math.min(70, (project ? 586 : 334) - (navY - contentTop - 10)));
    const { body, finish } = this.scroller(contentTop, navY - contentTop - 10);
    const metrics = project ? (project.released ? core.projectMetrics(project) : core.visibleMetrics(project)) : null;
    let y = this.office(body, shrink, project, metrics);
    if (project?.released) y = this.patchPanel(body, y, project);
    else if (project) y = this.projectPanel(body, y, metrics);
    else {
      this.text(body, state.catalog.length ? '下一部作品，继续创造。' : '从一间小屋，到第一部作品。', 0, y, inner, 28, 17, colors.ink, true);
      y += 36;
    }
    const advice = content.advice(state, project ? project.id : undefined);
    y += this.choice(body, y, advice.title, advice.text, () => this.openMenu(advice.menu, advice.id, false, undefined, !!advice.bottom), { icon: 'ChevronRight', highlight: true, emphasis: advice.emphasis, anchor: 'next', compact: true });
    finish(y - 20);
    this.showDeltas(cashLabel);
  }

  // The office is the main screen's picture and its doors: the big screen shows the current work, the
  // plaque the star rating, the calendar opens the schedule, the shelf the achievements and the desks
  // the team. The illustrated split offices use ten desks per page.
  private office(body: Node, shrink: number, project: any, metrics: any) {
    const state = this.state;
    const inner = this.width - 40;
    const art = this.art.ready ? this.art : null;
    const roomName = officeRooms[state.office as number];
    // Ten-desk and larger offices arrive in a subpackage: fetch them when the studio grows into them,
    // then redraw once so the room switches from the drawn version to the illustrated one.
    if (state.office >= 2 && roomName && this.art.ready && !this.art.hasRoom(roomName)) {
      this.art.loadPacked(() => { if (this.isValid) this.render(); });
    }
    const splitOffice = state.office >= 3 && !!roomName;
    const height = splitOffice ? inner * 240 / 350 : state.office <= 2 ? inner * 190 / 350 : 190 - shrink;
    const room = art && roomName ? art.layout![roomName] : null;
    const background = art && roomName ? art.roomFrame(roomName) : null;
    const dividerHeight = room?.staffFloor && background ? BULLETIN_HEIGHT + 2 * OFFICE_DIVIDER_GAP : 0;
    const sceneHeight = height + dividerHeight;
    const transition = this.officeTransition && this.officeTransition.to === state.office ? this.officeTransition : null;
    if (transition) this.officeTransition = null;
    const host = transition ? this.box(body, 'OfficeFrame', 0, 0, inner, sceneHeight) : body;
    if (transition) {
      host.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
      const prevName = officeRooms[transition.from];
      const prevRoom = art && prevName ? art.layout![prevName] : null;
      const prevBg = art && prevName ? art.roomFrame(prevName) : null;
      const oldNode = this.box(host, 'PrevOffice', 0, 0, inner, sceneHeight);
      if (art && prevName && prevRoom && prevBg) {
        const pk = inner / prevRoom.size[0];
        art.place(oldNode, prevBg, 0, 0, inner, prevRoom.size[1] * pk);
      } else {
        const { pen: oldPen } = this.canvasNode(oldNode, 'PrevRoom', 0, 0, inner, height);
        drawRoom(oldPen, inner, height, transition.from, { cups: 0, books: state.catalog.length, stars: 1, starColor: tierColors[0] });
      }
      const oldOpacity = oldNode.addComponent(UIOpacity);
      tween(oldNode).delay(0.35).to(1.0, { position: new Vec3(-inner - 16, 0, 0) }, { easing: 'cubicInOut' }).call(() => oldNode.destroy()).start();
      tween(oldOpacity).delay(0.55).to(0.8, { opacity: 0 }).start();
    }
    const node = this.box(host, 'Office', 0, 0, inner, sceneHeight);
    if (transition) {
      node.setPosition(inner + 16, 0);
      tween(node).delay(0.35).to(1.05, { position: new Vec3(0, 0, 0) }, { easing: 'cubicOut' })
        .to(0.1, { scale: new Vec3(1.02, 1.02, 1) })
        .to(0.12, { scale: new Vec3(1, 1, 1) })
        .start();
    }
    // A package that fails to arrive leaves the drawn room in place; say why instead of looking broken.
    if (art && roomName && !background && this.art.packedError) {
      const retry = this.text(node, '场景插画没加载出来 · 点这里重试', 8, height - 30, inner - 16, 22, 12, colors.muted, false);
      retry.horizontalAlign = HorizontalTextAlignment.RIGHT;
      this.clickable(retry.node, () => { this.art.retryPacked(() => { if (this.isValid) this.render(); }); });
    }
    let bulletinY = height + 4;
    const rating = core.ratingOf(state);
    const achievements = core.achievementsOf(state);
    const cups = Math.min(3, Math.ceil(achievements.count / 6));
    let props: any = roomProps(inner, height, state.office);
    let seats: { x: number; y: number; k: number; decor?: string[] }[] | null = null;
    let staffArea: Node | null = null;
    let staffHeight = height;
    const deskRows: { desk: RoomRect; count: number }[] = [];
    const trophies: Node[] = [];
    if (art && roomName && room && background) {
      const k = inner / room.size[0];
      const map = ([x, y, w, h]: number[]) => ({ x: x * k, y: y * k, w: w * k, h: h * k });
      const lobbyHeight = room.size[1] * k;
      art.place(node, background, 0, 0, inner, lobbyHeight);
      if (room.staffFloor) {
        staffHeight = room.staffFloor.size[1] * k;
        this.box(node, 'OfficeDivider', 0, lobbyHeight, inner, dividerHeight, '#ffffff');
        bulletinY = lobbyHeight + OFFICE_DIVIDER_GAP;
        staffArea = this.box(node, 'StaffFloor', 0, lobbyHeight + dividerHeight, inner, staffHeight, '#b28a60');
        const floor = art.staffFloorFrame(roomName);
        if (floor) art.place(staffArea, floor, 0, 0, inner, staffHeight);
      }
      props = { screen: room.screen && map(room.screen), plaque: map(room.plaque), board: map(room.calendar), shelf: map(room.shelf) };
      room.covers?.forEach((frame, index) => {
        const book = state.catalog[index];
        if (!book) return;
        const { x, y, w, h } = map(frame);
        const cover = this.box(node, 'ExhibitCover', x, y, w, h);
        this.workPreview(cover, w, h, book, 1);
      });
      const offset = room.staffFloor?.deskOffsetY ?? 0;
      const rows = room.deskRows ?? (room.staffFloor ? art.layout![room.staffFloor.deskRowsFrom ?? 'formal'].deskRows : undefined);
      const mapSeat = ([x, top, scale, decor]: [number, number, number, string[]?]) => ({ x: x * k, y: (top + offset) * k, k: scale * k, decor });
      if (rows) {
        seats = rows.flatMap(row => row.seats.map(mapSeat));
        for (const { desk: [x, y, w, h], seats: row } of rows) {
          deskRows.push({ desk: [x * k, (y + offset) * k, w * k, h * k], count: row.length });
        }
      } else if (room.seats) seats = room.seats.map(mapSeat);
      ['trophy-gold', 'trophy-silver', 'trophy-bronze'].slice(0, cups).forEach((name, index) => {
        const rect = art.layout!.props[name];
        const tall = 34 * k;
        const wide = tall * rect[2] / rect[3];
        const center = props.shelf.x + props.shelf.w / 2 + (index - 1) * (room.trophyStep ?? 40) * k;
        const trophy = art.place(node, art.prop(name), center - wide / 2, room.shelfPlank * k - tall, wide, tall).node;
        trophy.getComponent(UITransform)!.setAnchorPoint(0.5, 0);
        trophy.setPosition(center, -room.shelfPlank * k);
        trophies.push(trophy);
      });
    } else {
      const { pen } = this.canvasNode(node, 'Room', 0, 0, inner, height);
      drawRoom(pen, inner, height, state.office, { cups, books: state.catalog.length, stars: rating.tier + 1, starColor: tierColors[rating.tier] });
      const { x, y, w, h } = props.shelf;
      for (let index = 0; index < cups; index++) {
        const trophy = this.canvasNode(node, 'Trophy', x + w - 8 - index * 9, y + h - 16, 0, 0);
        drawTrophy(trophy.pen);
        trophies.push(trophy.node);
      }
    }
    this.clickable(node, () => { if (!this.officeSwiped) this.openMenu('team'); });
    if (state.office !== 0 && props.screen) this.officeMonitor(node, props.screen, project, metrics);
    const staffByDesk = new Map<number, any>(state.staff.map((person: any) => [person.desk, person]));
    const occupied = Math.max(0, ...state.staff.map((person: any) => person.desk + 1));
    const capacity = Math.max(occupied, core.seats(state));
    const pageSize = splitOffice ? 10 : 20;
    const pages = Math.max(1, Math.ceil(occupied / pageSize));
    let page = Math.min(this.officePage, pages - 1);
    const stationLayer = staffArea ? this.box(staffArea, 'Workstations', 0, 0, inner, staffHeight) : node;
    const sharedDesk = roomName && deskRows.length ? art?.deskRowFrame(roomName) : null;
    const chairTint = room?.staffFloor?.chairTint;
    const chairColor = chairTint ? new Color(chairTint) : undefined;
    // Each person is one whole picture: the face says working, idle or tired; the laptop and the mug say
    // whether there is work; a sweat drop and a cloud above the head mark tired and wanting to leave.
    const drawStations = () => {
      if (!art) return;
      const startDesk = page * pageSize;
      const count = Math.min(pageSize, capacity - startDesk);
      const anchors = seats || seatLayout(count, inner, staffHeight).map(seat => ({ x: seat.x, y: seat.y - 13 * seat.scale, k: seat.scale * 0.2 }));
      const stations: Station[] = anchors.map((seat, index) => {
        const person = staffByDesk.get(startDesk + index);
        let look: Look | null = null;
        if (person && person.leaveUntil > state.day) look = { face: '', person: false, laptop: 'closed', mug: false, symbols: [] };
        else if (person) {
          const assigned = core.projectOf(state, person);
          const busy = !!assigned && core.personWorks(state, assigned, person).length > 0;
          const tired = person.stressTags.includes('tired');
          const leaving = person.stressTags.includes('leaving');
          look = { face: tired ? 'tired' : busy || leaving ? 'neutral' : 'idle', person: true, laptop: busy ? 'open' : 'closed', mug: !busy, symbols: [...(leaving ? ['cloud'] : []), ...(tired ? ['sweat'] : [])] };
        }
        return { ...seat, art: person ? core.artOf(person) : '', look, phase: index * 1.7 };
      });
      if (sharedDesk) {
        let start = 0;
        for (const row of deskRows) {
          const end = start + row.count;
          art.stationRow(stationLayer, stations.slice(start, end), sharedDesk, row.desk, staffHeight, chairColor);
          start = end;
        }
      } else {
        for (const seat of stations) art.station(stationLayer, seat, staffHeight);
      }
    };
    drawStations();
    if (staffArea) {
      const staffTap = this.box(staffArea, 'StaffTap', 0, 0, inner, staffHeight);
      this.clickable(staffTap, () => this.openMenu('team'));
      this.anchors.set('staff-area', staffTap);
    } else {
      // The first two rooms have no separate staff floor, so the tour frames the desks themselves with one
      // box instead of pointing at a single person.
      const layout = seats || seatLayout(Math.max(1, core.seats(state)), inner, staffHeight);
      const left = Math.max(0, Math.min(...layout.map(seat => seat.x)) - 56);
      const right = Math.min(inner, Math.max(...layout.map(seat => seat.x)) + 56);
      const top = Math.max(0, Math.min(...layout.map(seat => seat.y)) - 66);
      const bottom = Math.min(sceneHeight, Math.max(...layout.map(seat => seat.y)) + 18);
      this.anchors.set('staff-area', this.box(node, 'StaffArea', left, top, right - left, bottom - top));
    }
    if (pages > 1) {
      const selectPage = roomName === 'campus';
      const pageText = () => selectPage ? `${page + 1}/${pages} ▾` : `‹ ${page + 1}/${pages} ›`;
      const pageChip = this.box(staffArea || node, 'Pager', 6, staffHeight - 22, 54, 18, colors.night, 9, 200);
      const pager = this.text(pageChip, pageText(), 0, 0, 54, 18, 10, '#ffffff');
      pager.horizontalAlign = HorizontalTextAlignment.CENTER;
      const turn = (step: number) => {
        page = (page + step + pages) % pages;
        this.officePage = page;
        if (staffArea) {
          this.art.clear();
          for (const child of [...stationLayer.children]) { child.removeFromParent(); child.destroy(); }
          drawStations();
          pager.string = pageText();
        } else this.render();
      };
      if (staffArea) {
        staffArea.on(Node.EventType.TOUCH_START, (event: EventTouch) => {
          this.staffSwipe = { id: event.getID(), turn };
        }, this, true);
      } else {
        let startX = 0;
        node.on(Node.EventType.TOUCH_START, (event: EventTouch) => { startX = event.getUILocation().x; this.officeSwiped = false; });
        node.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => { if (Math.abs(event.getUILocation().x - startX) > 30) this.officeSwiped = true; });
        node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
          const dx = event.getUILocation().x - startX;
          if (Math.abs(dx) > 30) this.scheduleOnce(() => turn(dx < 0 ? 1 : -1), 0);
        });
      }
      if (selectPage) {
        const choose = () => this.officePagePicker(page, pages, index => turn(index - page));
        this.clickable(pageChip, choose);
        if (this.choosingOfficePage) choose();
      } else this.clickable(pageChip, () => turn(1));
    } else this.choosingOfficePage = false;
    // One chip in the bottom corner: room, people and seats.
    const label = core.OFFICES[state.office].name + ' ' + state.staff.length + '/' + core.seats(state);
    const chipWidth = label.length * 10 + 14;
    const chip = this.box(node, 'Room', inner - chipWidth - 6, sceneHeight - 22, chipWidth, 18, colors.night, 9, 200);
    this.text(chip, label, 7, 0, chipWidth - 14, 18, 10, '#ffffff');
    this.clickable(chip, () => this.openMenu('team'));
    const hotspot = (name: string, area: any, text: string, open: () => void) => {
      const x = Math.max(0, area.x);
      const rect = { x, y: area.y, w: Math.min(inner, area.x + area.w) - x, h: area.h };
      props[name] = rect;
      const spot = this.box(node, name, rect.x, rect.y, rect.w, rect.h);
      const tagY = name === 'shelf' && roomName === 'campus' ? rect.h - 13 : 1;
      const tag = this.box(spot, 'Label', (rect.w - 30) / 2, tagY, 30, 12, colors.night, 6, 170);
      this.text(tag, text, 0, 0, 30, 12, 9, '#ffffff').horizontalAlign = HorizontalTextAlignment.CENTER;
      this.clickable(spot, open);
      this.anchors.set(name, spot);
      return spot;
    };
    hotspot('board', props.board, '日历', () => this.openMenu('industry', 'schedule'));
    const shelf = hotspot('shelf', props.shelf, '成就', () => this.openMenu('achievements'));
    this.pressDecorations(shelf, trophies);
    // A new achievement makes the shelf glow until the achievement page is opened.
    if (achievements.fresh > 0) {
      const glow = this.box(shelf, 'Glow', 0, 0, props.shelf.w, props.shelf.h);
      new Pen(glow.addComponent(Graphics)).frame(0, 0, props.shelf.w, props.shelf.h, colors.gold, 3, 4);
      const opacity = glow.addComponent(UIOpacity);
      tween(opacity).to(0.6, { opacity: 60 }).to(0.6, { opacity: 255 }).union().repeatForever().start();
    }
    const plaque = this.box(node, 'Plaque', props.plaque.x, props.plaque.y, props.plaque.w, props.plaque.h);
    this.clickable(plaque, () => this.openMenu('rating'));
    if (art && background) {
      // Stars are centre-anchored children so a press visibly shrinks each one in place.
      const { w, h } = props.plaque;
      const size = Math.min(h * 0.8, w / 6.5);
      const stars: Node[] = [];
      for (let index = 0; index < 5; index++) {
        const sprite = art.place(plaque, art.prop(index <= rating.tier ? 'star-on' : 'star-off'), 0, 0, size, size);
        sprite.node.getComponent(UITransform)!.setAnchorPoint(0.5, 0.5);
        sprite.node.setPosition(w / 2 + (index - 2) * size * 1.2, -h / 2);
        stars.push(sprite.node);
      }
      this.pressDecorations(plaque, stars);
    }
    this.anchors.set('tier', plaque);
    if (rating.watch) this.text(plaque, '!', props.plaque.w - 12, 0, 10, props.plaque.h, 12, colors.danger, true);
    this.bulletin(body, bulletinY);
    return Math.max(sceneHeight, bulletinY + BULLETIN_HEIGHT) + 8;
  }

  private officePagePicker(selected: number, pages: number, goTo: (index: number) => void) {
    this.choosingOfficePage = true;
    const overlay = this.box(this.stage, 'OfficePagePicker', 0, 0, this.width, this.height);
    const close = () => {
      this.choosingOfficePage = false;
      overlay.removeFromParent();
      overlay.destroy();
    };
    const scrim = this.box(overlay, 'Scrim', 0, 0, this.width, this.height, colors.night, 0, 130);
    this.clickable(scrim, close).getComponent(Button)!.transition = Button.Transition.NONE;
    const width = this.width - 56;
    const height = 54 + Math.ceil(pages / 5) * 46;
    const card = this.box(overlay, 'PageCard', 28, Math.max(this.top, (this.height - height) / 2), width, height, colors.paper, 14);
    card.addComponent(BlockInputEvents);
    this.text(card, '工位页', 16, 8, width - 68, 36, 16, colors.ink, true);
    this.button(card, '', width - 46, 8, 34, 34, close, false, false, 'X');
    const cell = (width - 24) / 5;
    for (let index = 0; index < pages; index++) {
      this.button(card, String(index + 1), 12 + (index % 5) * cell + 3, 46 + Math.floor(index / 5) * 46, cell - 6, 38, () => {
        close();
        if (index !== selected) goTo(index);
      }, index === selected);
    }
  }

  // The same scene is framed for the office screen, the exhibit and the work record.
  private workPreview(node: Node, width: number, height: number, work: any, progress: number, picture = work.metrics?.dimensions.picture ?? 0) {
    node.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
    const frame = this.workPreviews.frame(work, progress);
    if (frame) {
      const zoom = Math.max(width / frame.rect.width, height / frame.rect.height);
      const w = frame.rect.width * zoom, h = frame.rect.height * zoom;
      this.art.place(node, frame, (width - w) / 2, (height - h) / 2, w, h);
      return;
    }
    const zoom = height / 96;
    const { node: fallback, pen } = this.canvasNode(node, 'Art', 0, 0, width / zoom, 96);
    fallback.setScale(zoom, zoom, 1);
    drawWork(pen, width / zoom, 96, work.type, progress, picture, work.started ?? work.released);
  }

  private officeMonitor(node: Node, screen: { x: number; y: number; w: number; h: number }, project: any, metrics: any) {
    const { catalog } = this.state;
    const monitor = this.box(node, 'Screen', screen.x, screen.y, screen.w, screen.h);
    const shown = project?.released ? catalog.find((book: any) => book.id === project.id) ?? project : project ?? catalog[0];
    if (shown) {
      const active = project && !project.released;
      this.workPreview(monitor, screen.w, screen.h, shown, active ? metrics.progress / 100 : 1, active ? metrics.dimensions.picture : undefined);
    } else {
      const { pen } = this.canvasNode(monitor, 'Art', 0, 0, screen.w, screen.h);
      pen.rect(0, 0, screen.w, screen.h, '#3b4744', 2);
      this.text(monitor, '立项后作品在这里成形', 0, 0, screen.w, screen.h, 10, '#cfeee0').horizontalAlign = HorizontalTextAlignment.CENTER;
    }
    this.clickable(monitor, () => project ? this.openMenu('project', project.id) : this.openMenu('project'));
    this.anchors.set('work', monitor);
  }

  // Optional industry news. Items the player must act on get their own banner.
  private bulletin(body: Node, y: number) {
    const inner = this.width - 40;
    const items = core.bulletinOf(this.state);
    const node = this.box(body, 'Bulletin', 0, y, inner, BULLETIN_HEIGHT, colors.night, 8);
    this.navIcon(node, 'Newspaper', 8, 8, 18, '#ffd166');
    // Rotate on the wall clock, not game days, so high speed never flashes items past.
    const item = items.length ? items[Math.floor(Date.now() / 6000) % items.length] : null;
    const line = item ? (item.own ? '【本社】' : '') + item.title + (item.text ? ' · ' + item.text : '') : core.RATING_MEDIA + '：圈子里暂时没有新消息。';
    const label = this.text(node, line, 32, 2, inner - 40, 30, 10, item?.own ? '#ffd166' : '#e8f3ed');
    label.lineHeight = 14;
    label.overflow = Label.Overflow.CLAMP;
    this.clickable(node, () => this.openMenu('industry', 'news'));
    this.anchors.set('bulletin', node);
  }

  // Four stats beside the radar instead of under it, so the scoring block costs no extra row.
  private statColumn(body: Node, x: number, y: number, width: number, cells: any[], open?: () => void) {
    const cellHeight = 41;
    cells.forEach(([title, value, color, bar, anchor], index) => {
      const node = this.box(body, title, x, y + index * cellHeight, width, cellHeight - 4, colors.paper, 8);
      if (open) this.clickable(node, open);
      this.text(node, title, 10, 2, width - 16, 14, 10, colors.muted);
      const label = this.text(node, value, 10, 15, width - 16, 20, value === '—' || value === '未测' ? 13 : 16, value === '—' || value === '未测' ? colors.muted : color, true);
      if (anchor === 'stat-followers') { this.followersLabel = label; this.rollLabel('followers', label, (n: number) => content.number(n)); }
      if (bar >= 0) {
        this.box(node, 'Track', 10, cellHeight - 9, width - 20, 3, colors.line);
        this.box(node, 'Value', 10, cellHeight - 9, (width - 20) * Math.min(100, bar) / 100, 3, color);
      }
      this.anchors.set(anchor, node);
    });
    return cells.length * cellHeight;
  }

  // A running patch on the main screen: what it fixes, how far along it is, who is on it.
  private patchPanel(body: Node, y: number, project: any) {
    const inner = this.width - 40;
    const forecast = core.patchForecast(this.state, project);
    const book = this.state.catalog.find((item: any) => item.id === project.id);
    const heading = this.box(body, 'Heading', 0, y, inner, 24);
    this.clickable(heading, () => this.openMenu('project', project.id));
    this.text(heading, '《' + project.name + '》补丁', 0, 0, inner - 150, 24, 16, colors.ink, true);
    this.text(heading, '修复 ' + forecast.fixed + '/' + forecast.targets + (project.patch.rework ? ' · 返工' + core.DIMENSIONS.find(item => item.key === project.patch.rework)?.name : ''), inner - 150, 0, 150, 24, 12, colors.green, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
    y += 28;
    const track = this.box(body, 'Track', 0, y, inner, 40);
    this.anchors.set('track', track);
    this.box(track, 'Rail', 0, 22, inner, 4, colors.line);
    this.box(track, 'Fill', 0, 22, inner * forecast.share, 4, colors.green);
    this.text(track, forecast.days === null ? '还没有人做 · 点开安排补丁人手' : forecast.days === 0 ? '即将上线' : '现有 ' + this.state.staff.length + ' 人约 ' + forecast.days + ' 天上线', 0, 0, inner, 18, 11, forecast.days === null ? colors.amber : colors.green, true);
    this.clickable(track, () => this.openMenu('project', project.id));
    y += 46;
    const metrics = core.projectMetrics(project);
    const radarWidth = Math.round(inner * 0.58);
    const height = this.radar(body, y, metrics, project.type, project, radarWidth);
    this.statColumn(body, radarWidth + 6, y, inner - radarWidth - 6, [
      ['综合', metrics.overall.toFixed(0), colors.green, metrics.overall, 'stat-overall'],
      ['待修', Math.max(0, forecast.targets - forecast.fixed) + ' 项', colors.blue, -1, 'stat-defects'],
      ['口碑', book ? book.reviewScore.toFixed(1) : '—', colors.amber, -1, 'stat-review'],
      ['日销', book ? content.number(book.lastDayUnits) + ' 份' : '—', colors.ink, -1, 'stat-daily']
    ], () => this.openMenu('project', project.id));
    y += Math.max(height, 164) + 6;
    this.text(body, '补丁做完自动上线；口碑与销量随之后的玩家评价逐步变化。', 0, y, inner, 18, 11, colors.muted);
    return y + 26;
  }

  // Six cells for a module or commission: the current score, and "now / floor" where the client asks for
  // one (red while below it). Dimensions the project does not work on read "-".
  private dimensionRow(body: Node, y: number, project: any) {
    const inner = this.width - 40;
    const metrics = core.projectMetrics(project);
    const need = core.jobNeeds(project);
    const involved = core.involvedDims(project);
    const cell = inner / core.DIM_KEYS.length;
    core.DIM_KEYS.forEach((key: string, index: number) => {
      const box = this.box(body, 'Dim-' + key, index * cell + 2, y, cell - 4, 46, colors.pale, 8);
      this.clickable(box, () => this.openMenu('project', project.id));
      const on = key === 'stability' || involved.includes(key);
      const have = metrics.dimensions[key];
      const short = need[key] !== undefined && have < need[key];
      this.text(box, core.DIMENSIONS.find((item: any) => item.key === key)?.name || key, 0, 4, cell - 4, 16, 11, colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
      this.text(box, on ? Math.floor(have) + (need[key] !== undefined ? '/' + need[key] : '') : '-', 0, 22, cell - 4, 20, 13, short ? colors.danger : colors.ink, true).horizontalAlign = HorizontalTextAlignment.CENTER;
    });
    return 54;
  }

  private projectPanel(body: Node, y: number, metrics: any) {
    const state = this.state;
    // Must follow the tab the player picked, not whichever project happens to be first.
    const open = core.liveProjects(state);
    const project = open.find((item: any) => item.id === this.watching) || open[0];
    if (!project) return y;
    const inner = this.width - 40;
    const forecast = core.projectForecast(state, project);
    const heading = this.box(body, 'Heading', 0, y, inner, 24);
    this.clickable(heading, () => this.openMenu('project', project.id));
    this.text(heading, '《' + project.name + '》', 0, 0, inner - 150, 24, 16, colors.ink, true);
    this.text(heading, core.titleName(project) + ' · ' + core.SCALES[project.scale].name + '   ' + metrics.progress.toFixed(0) + '%', inner - 150, 0, 150, 24, 12, colors.green, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
    y += 28;
    y += this.milestones(body, y, project, metrics, forecast) + 6;
    // A module or commission has no prototype to wait for: its six scores and the client's floors are the
    // whole picture, so they show from the start.
    if (project.kind === 'module') return y + this.dimensionRow(body, y, project);
    // The radar is six zeroes and a lot of empty space until a prototype exists. Reveal the scoring
    // panel when it actually has a shape instead of opening the game on a wall of zeroes.
    if (!project.checkpoints?.prototype) {
      const hint = this.box(body, 'PrototypeHint', 0, y, inner, 54, colors.pale, 8);
      this.text(hint, '完成 25% 原型后，这里显示六维评分、瓶颈与关注。现在先开始时间或调整分工。', 12, 2, inner - 24, 50, 12, colors.muted);
      return y + 62;
    }
    const radarWidth = Math.round(inner * 0.58);
    const height = this.radar(body, y, metrics, project.type, project, radarWidth);
    const bottleneck = (forecast.bottlenecks || []).length ? forecast.bottlenecks.map((key: string) => core.bottleneckName(key)).join('、') : '—';
    this.anchors.set('stats', this.box(body, 'StatsAnchor', radarWidth + 6, y, inner - radarWidth - 6, 164));
    this.statColumn(body, radarWidth + 6, y, inner - radarWidth - 6, [
      ['综合评分', metrics.overall.toFixed(0), colors.green, metrics.overall, 'stat-overall'],
      ['瓶颈', bottleneck || '—', colors.amber, -1, 'stat-bottleneck'],
      ['待修缺陷', metrics.known + ' 项', colors.blue, -1, 'stat-defects'],
      ['关注', content.number(core.projectFollowers(state, project)), colors.ink, -1, 'stat-followers']
    ], () => this.openMenu('project', project.id));
    y += Math.max(height, 164) + 6;
    return y + 6;
  }

  // Six-axis radar: the solid layer is the current score, the dashed one is where today's team would
  // land if it finished the work. The gap between them is what time can still buy. On the main screen
  // it takes the left part of the row and the stats sit beside it.
  private radar(body: Node, y: number, metrics: any, type: string, project?: any, compact = 0, caption = true, projected: any = null) {
    const inner = compact || this.width - 40;
    const height = compact ? 164 : caption ? 184 : 168;
    const { node, pen } = this.canvasNode(body, 'Radar', 0, y, inner, height);
    this.anchors.set('radar', node);
    const center = { x: inner / 2, y: 82 };
    const radius = 52;
    const count = core.DIM_KEYS.length;
    // Layout coordinates (origin top-left, y downward). The Pen flips y internally for the Graphics
    // API, so these values are already in the downward-positive space the Pen expects.
    const point = (index: number, value: number) => {
      const angle = -Math.PI / 2 + index * Math.PI * 2 / count;
      return { x: center.x + Math.cos(angle) * radius * value / 100, y: center.y + Math.sin(angle) * radius * value / 100 };
    };
    for (const ring of [0.25, 0.5, 0.75, 1]) {
      const points = core.DIM_KEYS.map((_key: string, index: number) => point(index, ring * 100));
      for (let index = 0; index < count; index += 1) {
        const next = points[(index + 1) % count];
        pen.line(points[index].x, points[index].y, next.x, next.y, ring === 1 ? colors.line : colors.pale, 1);
      }
    }
    core.DIM_KEYS.forEach((_key: string, index: number) => {
      const far = point(index, 100);
      pen.line(center.x, center.y, far.x, far.y, colors.pale, 1);
    });
    // The dashed layer shows where today's team would land if it finished all planned work. A module
    // page passes its own projection, since a module has no project to read it from.
    const expected = projected || (project ? core.expectedDimensions(this.state, project) : null);
    if (expected) {
      const dash = core.DIM_KEYS.map((key: string, index: number) => point(index, expected[key] || 0));
      for (let index = 0; index < count; index += 1) {
        const a = dash[index];
        const b = dash[(index + 1) % count];
        this.dashedLine(pen, a.x, a.y, b.x, b.y, colors.amber);
      }
    }
    const solid = core.DIM_KEYS.map((key: string, index: number) => point(index, metrics.dimensions[key] || 0));
    for (let index = 0; index < count; index += 1) {
      const next = solid[(index + 1) % count];
      pen.line(solid[index].x, solid[index].y, next.x, next.y, colors.green, 2);
    }
    core.DIM_KEYS.forEach((key: string, index: number) => {
      // Ability radars label the sixth axis 发现, the ability behind stability.
      const name = metrics.labels ? metrics.labels[index] : core.DIMENSIONS.find(dimension => dimension.key === key)?.name || '';
      const score = Math.round(metrics.dimensions[key] || 0);
      const inactive = metrics.active && !metrics.active[key];
      const text = inactive ? '-' : key === 'stability' && metrics.untested ? '未测' : score + (metrics.labels ? '' : ' 分');
      const label = this.text(node, name + '\n' + text, 0, 0, 56, 32, 11, metrics.labels ? toneColors[content.valueTone(score)] : colors.muted);
      label.horizontalAlign = HorizontalTextAlignment.CENTER;
      // setPosition uses engine coords (y up). Center the 32px label on the radial point.
      const spot = point(index, 120);
      label.node.setPosition(spot.x - 28, -spot.y + 16);
      if (project && !project.released) this.clickable(label.node, () => this.openMenu('dimension', project.id, false, key));
    });
    if (!compact && caption) this.text(node, project ? '绿线为当前 · 黄虚线为做完预期 · 点评分看详情' : '绿线为当前 · 黄虚线为做完预期', 8, height - 16, inner - 16, 14, 10, colors.muted);
    return height;
  }

  // Dashed segment for the radar's "expected" layer (the Pen only draws solid lines).
  private dashedLine(pen: Pen, x1: number, y1: number, x2: number, y2: number, hex: string) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const step = 4;
    const count = Math.max(1, Math.floor(length / step));
    for (let index = 0; index < count; index += 2) {
      const t0 = index / count;
      const t1 = Math.min(1, (index + 1) / count);
      pen.line(x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1, hex, 1);
    }
  }

  // Phase track: days to the next milestone sit above the current segment, total days under "完成".
  private milestones(body: Node, y: number, project: any, metrics: any, forecast: any) {
    const inner = this.width - 40;
    const track = this.box(body, 'Track', 0, y, inner, 58);
    this.anchors.set('track', track);
    this.clickable(track, () => this.openMenu('project', project.id));
    // Launch unlocks at the trial build, not at 100%. The old track ended in "发售" at full progress,
    // which taught the opposite and made players grind to 100% before daring to release.
    // A job has no prototype or trial build: just start and handover.
    const module = project.kind === 'module';
    const phases = module ? (project.job ? [['接单', 0], ['交付', 100]] : [['开工', 0], ['收进模块库', 100]]) : [['立项', 0], ['原型', 25], ['体验版', 55], ['做满', 100]];
    const railLeft = 12;
    const railWidth = inner - 24;
    const railY = 22;
    const fill = Math.max(0, Math.min(1, metrics.progress / 100));
    // Nodes sit at their own thresholds. Spacing them evenly made a 25% prototype unlock sit at a third
    // of the rail, so the bar always looked behind the milestone the game had already passed.
    const at = (threshold: number) => railLeft + railWidth * (threshold / 100);
    this.box(track, 'Rail', railLeft, railY + 5, railWidth, 3, colors.line);
    this.box(track, 'Fill', railLeft, railY + 5, railWidth * fill, 3, colors.green);
    const days = forecast.days;
    const phase = module ? (metrics.progress < 100 ? 0 : 3) : metrics.progress < 25 ? 0 : metrics.progress < 55 ? 1 : metrics.progress < 100 ? 2 : 3;
    const note = module ? (days == null ? '缺人手' : (project.job ? '距交付约 ' : '距做完约 ') + days + ' 天') : phase === 3 ? '已可发售' : phase === 2 && days != null ? '可发售 · 做满约 ' + days + ' 天' : days == null ? '缺人手' : '距做完约 ' + days + ' 天';
    const warn = phase < 3 && (days == null || !!forecast.bottleneck);
    const noteWidth = phase >= 2 ? 190 : 130;
    const noteCenter = at(metrics.progress);
    this.text(track, note, Math.max(0, Math.min(inner - noteWidth, noteCenter - noteWidth / 2)), 0, noteWidth, 18, 11, warn ? colors.amber : colors.green, true).horizontalAlign = HorizontalTextAlignment.CENTER;
    phases.forEach(([title, threshold], index) => {
      const x = at(Number(threshold));
      this.box(track, String(title), x - 6.5, railY, 13, 13, metrics.progress >= Number(threshold) ? colors.green : colors.line, 6);
      const label = this.text(track, title, Math.min(inner - 48, Math.max(0, x - 24)), railY + 16, 48, 16, 10, colors.muted);
      label.horizontalAlign = index === 0 ? HorizontalTextAlignment.LEFT : index === phases.length - 1 ? HorizontalTextAlignment.RIGHT : HorizontalTextAlignment.CENTER;
    });
    return 58;
  }

  // Floating "+N" hints for followers, cash and found defects; only for changes worth noticing.
  private showDeltas(cashLabel: Label) {
    const open = core.liveProjects(this.state);
    const project = open.find((item: any) => item.id === this.watching) || open[0];
    const current = { id: project?.id || '', followers: project ? core.projectFollowers(this.state, project) : 0, cash: this.state.cash, found: project ? project.found : 0, company: this.state.company, day: this.state.day };
    const last = this.shown;
    this.shown = current;
    // A different save (restart or import) is not a change the player caused.
    if (!last || last.company !== current.company || current.day < last.day) return;
    if (Math.abs(current.cash - last.cash) >= 0.5) this.floatAt(this.anchors.get('finance'), (current.cash > last.cash ? '+' : '') + content.money(current.cash - last.cash), current.cash > last.cash ? colors.green : colors.danger, 0.17);
    if (!project || last.id !== current.id) return;
    if (current.followers - last.followers >= 50) {
      this.startRoll('followers', last.followers, current.followers);
      if (this.followersLabel?.isValid) this.rollLabel('followers', this.followersLabel, (n: number) => content.number(n));
      this.floatAt(this.anchors.get('stat-followers'), '+' + content.number(current.followers - last.followers) + ' 人', colors.green);
    }
    if (current.found > last.found) this.floatAt(this.anchors.get('stat-defects'), '发现 ' + (current.found - last.found) + ' 项', colors.danger);
  }

  floatAt(target: Node | undefined, text: string, color: string, xRatio = 0.5) {
    if (!target?.isValid) return;
    const now = Date.now();
    if (now - (this.floatTimes.get(target.name) || 0) < 1200) return;
    this.floatTimes.set(target.name, now);
    const bounds = target.getComponent(UITransform).getBoundingBoxToWorld();
    const local = this.effects.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(bounds.x + bounds.width * xRatio, bounds.y + bounds.height, 0));
    const node = new Node('Float');
    node.layer = Layers.Enum.UI_2D;
    this.effects.addChild(node);
    node.addComponent(UITransform).setContentSize(160, 26);
    node.setPosition(local.x, local.y);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = 16;
    label.lineHeight = 22;
    label.isBold = true;
    label.color = new Color(color);
    label.horizontalAlign = HorizontalTextAlignment.CENTER;
    label.enableOutline = true;
    label.outlineColor = new Color('#ffffff');
    label.outlineWidth = 2;
    const opacity = node.addComponent(UIOpacity);
    node.setScale(0.6, 0.6, 1);
    tween(node).to(0.18, { scale: new Vec3(1.15, 1.15, 1) }, { easing: 'backOut' }).to(0.12, { scale: new Vec3(1, 1, 1) }).by(1.1, { position: new Vec3(0, 34, 0) }, { easing: 'quadOut' }).start();
    tween(opacity).delay(0.9).to(0.5, { opacity: 0 }).call(() => node.destroy()).start();
  }

  // Rolling numbers survive re-renders: each render re-attaches the newest label to the running tween.
  private startRoll(key: string, from: number, to: number) {
    const roll = { value: from, label: null as Label | null, format: (n: number) => content.number(n) };
    this.rolls.set(key, roll);
    tween(roll).to(0.9, { value: to }, { easing: 'quartOut', onUpdate: () => { if (roll.label?.isValid) roll.label.string = roll.format(roll.value); } })
      .call(() => { if (this.rolls.get(key) === roll) this.rolls.delete(key); }).start();
  }

  private rollLabel(key: string, label: Label, format: (n: number) => string) {
    const roll = this.rolls.get(key);
    if (!roll) return;
    roll.format = format;
    roll.label = label;
    label.string = format(roll.value);
  }

  private renderMenu() {
    const route = this.routes[this.routes.length - 1];
    const custom = ['setup', 'new-project', 'history'].includes(route.menu);
    // Save pages need the slot list, which lives in device storage rather than in the state.
    const slotPage = ['slots', 'new-slot-confirm', 'slot', 'slot-delete'].includes(route.menu);
    const model = custom ? null : route.menu === 'player-rankings'
      ? content.playerRankingMenu(route.id, route.dim || 'week', core.studioRecordScores(this.state), this.rankingSnapshot, this.rankingFailed)
      : route.menu === 'draft-assign' ? content.draftAssignMenu(this.state, this.draft)
      : content.menu(this.state, route, slotPage ? this.slotSummaries() : [], !!this.services?.rankings, !!this.services?.share);
    const title = route.menu === 'setup' ? '' : route.menu === 'new-project' ? '新作立项' : route.menu === 'history' ? '经营记录' : model.title;
    const y = this.top;
    // Page-level explanations live behind one "?" button in the title bar; the text floats over the page.
    const helps = model ? model.blocks.filter((block: any) => block.type === 'help') : [];
    if (this.routes.length > 1) this.button(this.stage, '', 20, y, 40, 40, () => { this.marketModal = null; this.routes.pop(); this.render(); }, false, false, 'ArrowLeft');
    if (title) this.text(this.stage, title, 70, y, this.width - 140 - (helps.length ? 50 : 0), 40, 19, colors.ink, true).horizontalAlign = HorizontalTextAlignment.CENTER;
    if (helps.length) this.button(this.stage, '', this.width - 108, y, 40, 40, () => this.showTip(helps.length === 1 ? helps[0].title : title, helps.map((block: any) => (helps.length === 1 ? '' : block.title + '\uff1a') + block.text).join('\n\n')), false, false, 'CircleHelp', 'page-help');
    // Event pages used to have no close button at all, so the release screen trapped the player in it.
    // A single-choice event (release, settlement) can be dismissed with ✕; a real decision still must be made.
    const singleChoiceEvent = route.menu === 'event' && (this.state.event?.choices?.length || 0) === 1;
    if (this.state.company && (route.menu !== 'event' || singleChoiceEvent)) this.button(this.stage, '', this.width - 60, y, 40, 40, () => this.closeMenu(), false, false, 'X');
    if (route.menu !== 'setup') this.box(this.stage, 'Divider', 20, y + 54, this.width - 40, 1, colors.line);
    const setupFooter = route.menu === 'setup' ? 64 : 0;
    const scroll = this.scroller(y + 68, this.height - y - 68 - this.bottom - setupFooter);
    // One Graphics for every static rectangle on this page. It is the first child of the scroll body,
    // so all labels and buttons drawn afterwards stay on top of it. Body-relative coordinates start
    // at zero here, which is what box() records on every descendant as ax/ay.
    const body = scroll.body;
    (body as any).ax = 0;
    (body as any).ay = 0;
    this.shapeRoot = body;
    const shapes = this.box(body, 'Shapes', 0, 0, this.width - 40, 1);
    shapes.setSiblingIndex(0);
    this.shapePen = new Pen(shapes.addComponent(Graphics));
    let cursor = 0;
    this.lazyWindow = [this.scrollKeep - this.scrollHeight / 2, this.scrollKeep + this.scrollHeight * 1.5];
    try {
      if (route.menu === 'setup') cursor = this.renderSetup(body);
      else if (route.menu === 'new-project') cursor = this.renderNewProject(body);
      else if (route.menu === 'history') cursor = this.renderHistory(body);
      else for (const block of model.blocks) cursor = this.drawBlock(body, block, cursor);
    } finally {
      this.lazyWindow = null;
      shapes.getComponent(UITransform).setContentSize(this.width - 40, Math.max(1, cursor));
      this.shapePen = null;
      this.shapeRoot = null;
    }
    scroll.finish(cursor);
  }

  private renderSetup(body: Node) {
    const inner = this.width - 40;
    const founder = core.ORIGINS[this.draft.founder] ? this.draft.founder : 'code';
    const picks = [...core.CHARACTERS.m, ...core.CHARACTERS.f];
    const art = picks.includes(this.draft.art) ? this.draft.art : (this.draft.art = picks[0]);
    this.draft.suggested ||= '幺零工作室';
    this.text(body, '一间小屋、一张桌子和10万积蓄，你的开始', 0, 0, inner, 24, 14, colors.ink);
    this.text(body, '输入你的工作室的名字', 0, 26, inner, 22, 13, colors.danger, true);
    this.input(body, this.draft.suggested, this.draft.name, 50, 42, value => { this.draft.name = value; });
    let cursor = 100;
    const height = inner * 190 / 350;
    const preview = this.box(body, 'SetupRoom', 0, cursor, inner, height);
    const room = this.art.ready ? this.art.layout!.home : null;
    const background = room ? this.art.roomFrame('home') : null;
    if (room && background) {
      const k = inner / room.size[0];
      this.art.place(preview, background, 0, 0, inner, height);
      for (const [x, y, scale, decor] of room.seats || []) {
        this.art.station(preview, { x: x * k, y: y * k, k: scale * k, art, decor, phase: 0,
          look: { face: 'neutral', person: true, laptop: 'open', mug: false, symbols: [] } }, height);
      }
    } else {
      const { pen } = this.canvasNode(preview, 'Room', 0, 0, inner, height);
      drawRoom(pen, inner, height, 0);
    }
    cursor += height + 8;
    this.text(body, '你的样子', 0, cursor, inner, 22, 15, colors.ink, true);
    cursor += 26;
    const gap = 8;
    const cell = Math.min(52, (inner - 4 * gap) / 5);
    const left = (inner - (cell * 5 + gap * 4)) / 2;
    picks.forEach((id, index) => {
      const x = left + (index % 5) * (cell + gap);
      const top = cursor + Math.floor(index / 5) * (cell + gap);
      const node = this.box(body, 'Look', x, top, cell, cell, id === art ? colors.green : colors.soft, 10);
      this.portrait(node, id, 3, 3, cell - 6);
      this.clickable(node, () => { this.draft.art = id; this.render(); });
    });
    cursor += 2 * cell + gap + 8;
    this.text(body, '你的出身', 0, cursor, inner, 22, 15, colors.ink, true);
    cursor += 26;
    const roles = Object.keys(core.ORIGINS);
    const width = (inner - gap * (roles.length - 1)) / roles.length;
    roles.forEach((role, index) => {
      const origin = core.ORIGINS[role];
      const selected = founder === role;
      const option = this.box(body, 'Origin', index * (width + gap), cursor, width, 76, selected ? colors.green : colors.soft, 10);
      this.text(option, origin.name, 6, 6, width - 12, 24, 15, selected ? '#ffffff' : colors.ink, true).horizontalAlign = HorizontalTextAlignment.CENTER;
      this.text(option, origin.focus, 7, 32, width - 14, 36, 11, selected ? '#ffffff' : colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
      this.clickable(option, () => { this.draft.founder = role; this.render(); });
    });
    // Keep the action above the home indicator while the form remains scrollable on short screens.
    this.button(this.stage, '成立工作室', 20, this.height - this.bottom - 56, inner, 48, () => {
      this.apply(core.nameCompany(this.state, this.draft.name.trim() || this.draft.suggested, founder, art));
      this.resumeAfterMenu = false;
      this.closeMenu();
    }, true);
    return cursor + 84;
  }

  private renderNewProject(body: Node) {
    const inner = this.width - 40;
    const state = this.state;
    this.draft.suggested = this.draft.suggested || content.randomTitle(state);
    if (!this.draft.axes) this.draft = { ...core.recommendPlan(state), ...this.draft, axes: core.recommendPlan(state).axes };
    if (!this.draft.crew) this.draft.crew = core.defaultCrew(state);
    if (!this.draft.sequel) this.state.planDraft = JSON.parse(JSON.stringify(this.draft));
    // Same red prompt the studio form puts over its name field: the title is the one thing on this page
    // the player has to type, and the filled-in suggestion looks like a value they can keep.
    this.text(body, '输入作品的名字', 0, 0, inner, 22, 13, colors.danger, true);
    const nameInput = this.input(body, this.draft.suggested, this.draft.name, 26, 48, value => { this.draft.name = value; if (this.state.planDraft && !this.draft.sequel) this.state.planDraft.name = value; });
    if (nameInput.node.parent) this.anchors.set('plan-name', nameInput.node.parent);
    let cursor = 90;
    if (this.draft.sequel) cursor += this.paragraph(body, '系列续作：沿用原作的玩法类型并继承部分关注，其余方向与模块等级可自由调整，玩家期待更高。', cursor, true);
    const formTop = cursor;
    // Every axis comes filled in (what the company has, or a recommendation) and folded into one line;
    // the player opens only the axis they want to change. Every open line is a real choice, first title
    // included: the founder's gameplay is where the plan starts, not a lock.
    const open = this.draft.open || (this.draft.open = {});
    const rent: string[] = this.draft.rent || (this.draft.rent = []);
    const statusOf = (key: string) => {
      const need = core.levelFor(this.draft, key);
      const info = core.lineInfo(state, key);
      if (info.level >= need) return { need, text: '已有', tone: colors.green, brick: 'have', progress: 1 };
      if (rent.includes(key)) return { need, text: '租用', tone: colors.blue, brick: 'have', progress: 1 };
      // Levels already built count as done shares of what this title needs, so the brick fills that much.
      if (info.level > 0 || info.next > 0) return { need, text: '补到 ' + need + ' 级', tone: colors.amber, brick: 'partial', progress: Math.max(0, Math.min(1, (info.level + info.next) / Math.max(1, need))) };
      return { need, text: '新做', tone: colors.amber, brick: 'missing', progress: 0 };
    };
    for (const axis of core.AXES) {
      if (!core.axisOpen(state, axis)) continue;
      const chosen: string[] = this.draft.axes?.[axis.key] || [];
      const fixed = !!this.draft.sequel && axis.key === 'core';
      const expanded = !!open[axis.key];
      const summary = chosen.map(key => core.MODULES[key].name + '（' + statusOf(key).text + '）').join('、') || '未选';
      const row = this.box(body, 'Axis', 0, cursor, inner, 52, expanded ? colors.soft : colors.paper, 10);
      new Pen(this.box(row, 'Rim', 0, 0, inner, 52).addComponent(Graphics)).frame(0, 0, inner, 52, expanded ? colors.green : colors.line, expanded ? 2 : 1, 10);
      chosen.slice(0, 2).forEach((key: string, index: number) => {
        const status = statusOf(key);
        this.moduleBrick(row, 8 + index * 34, 10, 30, key, status.need, status.brick, status.progress);
      });
      const textLeft = 8 + Math.max(1, Math.min(2, chosen.length)) * 34 + 4;
      this.text(row, axis.name + (this.draft.sequel && fixed ? ' · 沿用原作' : ''), textLeft, 6, inner - textLeft - 40, 20, 13, colors.ink, true);
      this.text(row, summary, textLeft, 26, inner - textLeft - 40, 20, 11, colors.muted);
      this.text(row, expanded ? '收起' : '调整', inner - 48, 16, 40, 20, 11, colors.green, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
      this.clickable(row, () => { open[axis.key] = !expanded; this.render(); });
      this.anchors.set('axis-' + axis.key, row);
      cursor += 60;
      if (!expanded) continue;
      const options = core.planOptions(state, axis.key, this.draft);
      const cell = (inner - 16) / 3;
      options.forEach((key: string, index: number) => {
        const on = chosen.includes(key);
        const module = core.MODULES[key];
        const status = statusOf(key);
        const blocked = core.lineBlocked(this.draft, key);
        const x = (index % 3) * (cell + 8);
        const y = cursor + Math.floor(index / 3) * 92;
        const node = this.box(body, 'Pick', x, y, cell, 84, blocked ? colors.pale : on ? colors.soft : colors.paper, 10);
        new Pen(this.box(node, 'Rim', 0, 0, cell, 84).addComponent(Graphics)).frame(0, 0, cell, 84, on ? colors.green : colors.line, on ? 2 : 1, 10);
        this.moduleBrick(node, (cell - 40) / 2, 4, 40, key, status.need, blocked ? 'missing' : status.brick, blocked ? 0 : status.progress);
        this.text(node, module.name, 4, 46, cell - 8, 18, 11, blocked ? colors.muted : colors.ink, true).horizontalAlign = HorizontalTextAlignment.CENTER;
        const experts = state.staff.filter((person: any) => (person.specialties || []).some((item: any) => item.line === key)).length;
        if (experts) this.text(node, '擅长×' + experts, cell - 50, 3, 46, 14, 9, colors.green, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
        this.text(node, blocked || '选 ' + status.need + ' 级 · ' + status.text, 2, 64, cell - 4, 16, 10, blocked ? colors.muted : status.tone).horizontalAlign = HorizontalTextAlignment.CENTER;
        this.clickable(node, () => {
          // A line that needs something in another field cannot go in; say why instead of doing nothing.
          if (blocked && !on) { this.notify(module.name + blocked + '。'); return; }
          const list = (this.draft.axes[axis.key] || []).slice();
          const max = core.axisMax(state, axis);
          if (on) { if (list.length > axis.min) list.splice(list.indexOf(key), 1); }
          else if (max === 1) list.splice(0, list.length, key);
          else if (list.length < max) list.push(key);
          this.draft.axes = { ...this.draft.axes, [axis.key]: list };
          this.draft.rent = rent.filter(line => core.planLines(this.draft).includes(line));
          this.render();
        });
      });
      cursor += Math.max(1, Math.ceil(options.length / 3)) * 92 + 4;
      // Each chosen line takes its own level; a locked level stays grey until the company gets there.
      for (const key of chosen) {
        if (core.lineTiers(key) > 1) {
          const levelTop = cursor;
          const levels = Array.from({ length: core.lineTiers(key) }, (_, index) => index + 1);
          this.text(body, core.MODULES[key].name, 0, cursor + 8, 96, 22, 11, colors.ink, true);
          const cell = (inner - 100 - 6 * (levels.length - 1)) / levels.length;
          levels.forEach((level, index) => this.button(body, level + ' 级', 100 + index * (cell + 6), cursor, cell, 36, () => {
            this.draft.lineLevels = { ...core.fixLevels(this.draft), [key]: level };
            this.render();
          }, core.levelFor(this.draft, key) === level, !core.levelOpen(state, level), undefined, undefined, !core.levelOpen(state, level) ? core.SCALE_LOCKS[level - 1] : undefined));
          if (axis.key === 'theme' && !this.anchors.has('plan-level')) this.anchors.set('plan-level', this.box(body, 'PlanLevelAnchor', 0, levelTop, inner, 36));
          cursor += 42;
        }
        const lineItems = core.planLineWork(state, this.draft, key);
        if (lineItems.length) cursor += this.workBars(body, cursor, lineItems, inner) + 6;
      }
      // A line the company does not have can be rented instead of built: no work, capped quality, paid
      // once now. Gameplay never; the first title one line, later titles two. It never joins the library.
      const renting = new Set(core.planModules(state, this.draft).filter((item: any) => item.rented).map((item: any) => item.line));
      for (const key of chosen.filter(line => core.rentable(line) && core.lineInfo(state, line).level < core.levelFor(this.draft, line))) {
        const on = rent.includes(key);
        const full = !on && renting.size >= core.rentLimit(state);
        const price = core.rentPrice(key, core.levelFor(this.draft, key));
        this.button(body, (on ? '改为自己做：' : '租用：') + core.MODULES[key].name + (on ? '' : full ? '（' + (core.releases(state) ? '每作' : '首作') + '最多租 ' + core.rentLimit(state) + ' 个）' : '（质量 ' + core.RENT_QUALITY + '，' + content.money(price.price) + '）'), 0, cursor, inner, 38, () => {
          this.draft.rent = on ? rent.filter(line => line !== key) : [...rent, key];
          this.render();
        }, on, full);
        cursor += 44;
      }
    }
    this.anchors.set('project-form', this.box(body, 'FormAnchor', 0, formTop, inner, cursor - formTop - 8));
    // One press sets every line to the same level; each axis can still change its own lines above.
    const openLevels = core.SCALES.map((_scale: any, index: number) => index + 1).filter((level: number) => core.levelOpen(state, level));
    if (openLevels.length > 1) {
      this.text(body, '全部模块设为', 0, cursor, inner, 24, 15, colors.ink, true);
      cursor += 30;
      const lines = core.planLines(this.draft);
      openLevels.forEach((level: number, position: number) => {
        const cell = (inner - 8 * (openLevels.length - 1)) / openLevels.length;
        const all = lines.length > 0 && lines.every((line: string) => core.levelFor(this.draft, line) === Math.min(level, core.lineTiers(line)));
        this.button(body, level + ' 级', position * (cell + 8), cursor, cell, 42, () => { this.draft.scale = level - 1; this.draft.lineLevels = {}; this.render(); }, all);
      });
      cursor += 54;
    }
    // The market chart opens in a floating modal so the player can inspect every axis without losing draft state.
    this.button(body, '查看历史行情', 0, cursor, inner, 38, () => this.showMarketModal(), false, false, undefined, 'plan-market-btn');
    cursor += 46;
    if (!core.planIssue(state, this.draft)) {
      const plan = core.planWork(state, this.draft);
      const items = core.DIM_KEYS.map((key: string) => {
        const fresh = key === 'stability' ? plan.test : (plan.fresh[key] || 0);
        const kept = key === 'stability' ? 0 : (plan.kept?.[key] || 0);
        return { key, fresh, kept, total: fresh + kept, active: fresh + kept > 0.01 };
      });
      const hasKept = items.some((item: any) => item.kept > 0.05);
      cursor += this.workBars(body, cursor, items, inner, {
        title: '六项工作量',
        caption: hasKept ? '深绿为已有复用 · 浅绿为本作还需（单人约需天数）' : '六项工作单人完成分别所需时间',
        anchor: 'workload',
        single: true
      }) + 8;
      const previewTop = cursor;
      cursor += this.paragraph(body, content.planPreview(state, this.draft), cursor, false, 0, inner, 12, colors.green);
      this.anchors.set('plan-preview', this.box(body, 'PlanPreviewAnchor', 0, previewTop, inner, Math.max(20, cursor - previewTop - 6)));
      // The same six cells as the project page, for the crew drafted for this title. The first title
      // skips them: there is nobody to draft yet, so the six rows only repeat the founder's own days and
      // the tutorial explains hiring and assignment at the moment it uses them.
      const forecast = state.catalog.length ? core.planForecast(state, this.draft, this.draft.crew) : null;
      if (forecast) {
        this.text(body, '各项预期时间（本作分工）', 0, cursor, inner, 24, 15, colors.ink, true);
        cursor += 30;
        cursor = this.drawBlock(body, { type: 'dimensions', items: forecast.rows, bottlenecks: forecast.bottlenecks || [], draft: true }, cursor);
        this.button(body, '调整本作分工', 0, cursor, inner, 40, () => this.openMenu('draft-assign'), false, false, 'Users');
        cursor += 48;
      }
    }
    // A grey button with no reason reads as a bug: the missing choice is named right above it.
    const issue = core.planIssue(state, this.draft);
    if (issue) cursor += this.paragraph(body, issue, cursor, false, 0, inner, 12, colors.amber);
    this.button(body, '确认立项', 0, cursor, inner, 48, () => this.dispatch('form-submit'), true, !!issue, undefined, 'plan-submit');
    return cursor + 66;
  }

  private renderHistory(body: Node) {
    let cursor = 0;
    for (const report of [...this.state.reports].reverse().slice(0, 24)) cursor = this.drawBlock(body, { type: 'lines', title: core.monthText(report.month), items: [['收入', content.money(report.income)], ['支出', content.money(report.expense)], ['月末资金', content.money(report.closing)]] }, cursor);
    for (const record of this.state.history.slice(0, 60)) cursor += this.paragraph(body, `${core.dateText(record.day)} · ${record.title}：${record.text}`, cursor, true, 0, this.width - 40, 12);
    if (!cursor) cursor += this.paragraph(body, '经营记录会在实际工作和收支发生后出现。', cursor, true);
    return cursor;
  }

  private drawBlock(parent: Node, block: any, y: number): number {
    const width = this.width - 40;
    switch (block.type) {
      case 'toggle': {
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'ToggleAnchor', 0, y, width, 36));
        this.text(parent, block.text, 0, y, width - 72, 36, 14, colors.ink, true);
        const toggle = this.box(parent, block.text + 'Switch', width - 56, y + 3, 56, 30, block.value ? colors.green : colors.line, 15);
        this.box(toggle, 'Thumb', block.value ? 28 : 4, 4, 24, 22, colors.paper, 11);
        // Keep the block's own payload (which employee, which setting) instead of dropping it.
        this.clickable(toggle, () => this.dispatch(block.action, { ...(block.data || {}), enabled: !block.value, value: !block.value }));
        return y + 48;
      }
      case 'text': return y + this.paragraph(parent, block.text, y, block.muted, 0, width, block.muted ? 13 : 14);
      case 'dropdown': {
        // One control replaces a wall of sort tabs: the label shows the current choice and the list
        // of ways to sort opens in place, exactly where the old tabs used to be.
        const open = this.helpKey === block.key;
        const label = (block.label ? block.label + ' · ' : '') + block.text + (open ? '  ▲' : '  ▼');
        this.button(parent, label, 0, y, width, 42, () => { this.helpKey = open ? '' : block.key; this.render(); }, false, false, 'ArrowDown', block.anchor);
        let next = y + 48;
        if (open) {
          const columns = 3;
          const cell = (width - (columns - 1) * 6) / columns;
          block.items.forEach((item: any, index: number) => {
            this.button(parent, item.text, (index % columns) * (cell + 6), next + Math.floor(index / columns) * 44, cell, 38, () => {
              this.routes[this.routes.length - 1] = { ...this.routes[this.routes.length - 1], id: item.value };
              this.helpKey = '';
              this.render();
            }, item.value === block.value);
          });
          next += Math.ceil(block.items.length / columns) * 44 + 6;
        }
        return next + 4;
      }
      case 'foot':
        this.text(parent, block.text, 0, y + 10, width, 18, 11, colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
        return y + 34;
      case 'section':
        this.text(parent, block.title, 0, y + 8, width - (block.help ? 44 : 0), 26, 16, colors.ink, true);
        if (block.help) this.button(parent, '', width - 38, y + 4, 34, 34, () => this.showTip(block.title, block.help), false, false, 'CircleHelp');
        return y + 42;
      case 'divider':
        // A card group already leaves 14 points under its last card (8 between cards, 6 after the
        // group). The rule repeats that below itself, so the space above and below the line match.
        this.box(parent, 'Divider', 0, y + 8, width, 1, colors.line);
        return y + 8 + 1 + 8 + 14;
      case 'note': {
        const node = this.box(parent, 'Note', 0, y, width, 40);
        const height = this.paragraph(node, block.text, 10, false, 40, width - 52, 13) + 10;
        node.getComponent(UITransform).setContentSize(width, height);
        if (this.shapePen && (node as any).inBatch) this.shapePen.rect((node as any).ax, (node as any).ay, width, height, '#fff8e6', 8);
        else new Pen(node.addComponent(Graphics)).rect(0, 0, width, height, '#fff8e6', 8);
        this.image(node, 'icons/' + (block.icon || 'Star'), 12, 10, 18, 18, colors.amber);
        return y + height + 12;
      }
      case 'lines': {
        const start = y;
        if (block.title) { this.text(parent, block.title, 0, y, width, 28, 16, colors.ink, true); y += 34; }
        for (const [name, value, tone] of block.items) {
          const row = y;
          const draw = () => {
            this.text(parent, name, 0, row, width * 0.48, 34, 13, colors.muted);
            this.text(parent, value, width * 0.48, row, width * 0.52, 34, 13, tone ? toneColors[tone] || colors.ink : colors.ink, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
            this.box(parent, 'RowDivider', 0, row + 38, width, 1, colors.line);
          };
          if (!block.lazy || !this.defer(row, 44, draw)) draw();
          y += 44;
        }
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'LinesAnchor', 0, start, width, Math.max(24, y - start - 4)));
        return y + 8;
      }
      case 'stats': {
        const cell = width / block.items.length;
        block.items.forEach(([name, value]: any, index: number) => {
          this.text(parent, name, index * cell, y, cell - 6, 18, 11, colors.muted);
          this.text(parent, value, index * cell, y + 18, cell - 6, 28, 17, index === block.items.length - 1 && block.tone !== 'plain' ? (block.tone === 'up' ? colors.green : colors.danger) : colors.ink, true);
        });
        return y + 58;
      }
      case 'buttons': {
        const start = y;
        // Wide menus used to stack every action as a full-width row, pushing real content far below
        // the fold. Blocks can now ask for two or three compact columns (roles, save actions).
        const columns = Math.max(1, Math.min(3, Number(block.columns) || 1, block.items.length));
        const gap = 8;
        const cell = (width - (columns - 1) * gap) / columns;
        block.items.forEach((item: any, index: number) => {
          const column = index % columns;
          const line = Math.floor(index / columns);
          const left = column * (cell + gap);
          const row = y + line * 56;
          const icon = item.icon || actionIcons[item.action] || 'ChevronRight';
          this.button(parent, item.text, left, row, cell - (item.help ? 44 : 0), 46, () => this.dispatch(item.action, item.data), true, !!item.disabled, icon, item.anchor, item.reason);
          if (item.help) this.button(parent, '', left + cell - 38, row + 4, 38, 38, () => this.showTip(item.helpTitle || item.text, item.help), false, false, 'CircleHelp', 'hire-help');
        });
        const rows = Math.ceil(block.items.length / columns);
        y += rows * 56;
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'GroupAnchor', 0, start, width, y - start - 10));
        return y + 4;
      }
      case 'segments': {
        if (block.title) {
          this.text(parent, block.title, 0, y, width, 24, 13, colors.ink, true);
          y += 28;
        }
        const cell = (width - (block.items.length - 1) * 8) / block.items.length;
        block.items.forEach((item: any, index: number) => this.button(parent, item.text, index * (cell + 8), y, cell, 42, () => this.dispatch(item.action, item.data), !!item.active, false, undefined, item.anchor));
        return y + 54;
      }
      case 'choices': {
        const start = y;
        // Event choices carry their id only; hand it to the dispatcher so the decision has something to resolve.
        // Menu choices name themselves with `text`, event choices with `title`.
        for (const item of block.items) y += this.choice(parent, y, item.text ?? item.title ?? '', item.detail, () => this.dispatch(item.action, item.data || { choice: item.id }), { tag: item.tag || (item.recommended ? '推荐' : ''), highlight: item.recommended, disabled: item.disabled, anchor: item.anchor }) + 10;
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'GroupAnchor', 0, start, width, y - start - 10));
        return y + 4;
      }
      case 'actions': {
        // Menu actions as cards: an icon, what it does and why it might be greyed out, instead of a
        // column of identical green bars.
        const start = y;
        for (const item of block.items) y += this.choice(parent, y, item.text, item.detail, () => this.dispatch(item.action, item.data), { icon: item.icon || 'ChevronRight', tag: item.tag, tagColor: colors.green, disabled: item.disabled, anchor: item.anchor, emphasis: item.emphasis, compact: String(item.detail || '').length <= 24 }) + 8;
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'GroupAnchor', 0, start, width, y - start - 8));
        return y + 6;
      }
      case 'plan-axes': {
        // One row per axis, the same brick-and-label row the plan form collapses to: what the title is
        // built from, without the form's switches.
        for (const axis of block.items) {
          const row = this.box(parent, 'AxisRow', 0, y, width, 52, colors.paper, 10);
          new Pen(this.box(row, 'Rim', 0, 0, width, 52).addComponent(Graphics)).frame(0, 0, width, 52, colors.line, 1, 10);
          axis.lines.slice(0, 2).forEach((line: any, index: number) => {
            this.moduleBrick(row, 8 + index * 34, 10, 30, line.module, line.level);
          });
          const left = 8 + Math.max(1, Math.min(2, axis.lines.length)) * 34 + 4;
          this.text(row, axis.name, left, 6, width - left - 16, 20, 13, colors.ink, true);
          const summary = axis.lines.map((line: any) => line.name + (line.rented ? '（租用）' : line.level > 1 ? ' ' + line.level + ' 级' : '')).join('、');
          this.text(row, summary, left, 26, width - left - 16, 20, 11, colors.muted);
          y += 60;
        }
        return y + 4;
      }
      case 'tabs': {
        const columns = Math.min(3, block.items.length);
        const cell = (width - (columns - 1) * 6) / columns;
        if (block.anchor) this.anchors.set(block.anchor, this.box(parent, 'GroupAnchor', 0, y, width, Math.ceil(block.items.length / columns) * 44 - 6));
        block.items.forEach((item: any, index: number) => this.button(parent, item.text, (index % columns) * (cell + 6), y + Math.floor(index / columns) * 44, cell, 38, () => this.switchMenuTab(item.route), item.active, !!item.locked, undefined, item.anchor));
        return y + Math.ceil(block.items.length / columns) * 44 + 6;
      }
      case 'card': {
        const start = y;
        this.text(parent, block.title, 0, y, width, 26, 16, colors.ink, true);
        y += 30;
        y += this.paragraph(parent, block.text, y, true, 0, width, 13);
        const button = block.button;
        this.button(parent, button.text, 0, y, width, 44, () => this.dispatch(button.action, button.data), true, !!button.disabled, button.icon || actionIcons[button.action] || 'ChevronRight', button.anchor);
        if (block.group) {
          // Consecutive cards of one group share an anchor spanning from the first card's top.
          const top = this.groupTops.get(block.group) ?? start;
          this.groupTops.set(block.group, top);
          this.anchors.set(block.group, this.box(parent, 'GroupAnchor', 0, top, width, y + 44 - top));
        }
        return y + 62;
      }
      case 'candidates': {
        const start = y;
        block.people.forEach((person: any, index: number) => {
          const bestAbility = core.primaryAbility(person);
          const bestText = core.ABILITIES.find(ability => ability.key === bestAbility)?.name + ' ' + Math.round(person.abilities[bestAbility]);
          const detail = `月薪 ${content.money(person.wage)} · 速度 ${person.speed}\n最强：${bestText} · 潜力${core.potentialBand(person)}`;
          y += this.choice(parent, y, (person.fame ? '★ ' : '') + person.name, detail, () => this.openMenu('candidate', person.id), { tag: person.hired ? '已录用' : person.fame ? '名人' : '', tagColor: person.fame ? colors.gold : colors.green, disabled: person.hired, anchor: 'candidate-' + index, radar: person.abilities, chips: core.personTags(person), avatar: core.artOf(person) }) + 10;
        });
        this.anchors.set('candidates', this.box(parent, 'CandidatesAnchor', 0, start, width, y - start - 10));
        return y;
      }
      case 'staff':
        if (!this.state.staff.length) return y + this.paragraph(parent, '还没有同事，先发布一份招聘。', y, true);
        const order = (block.order || []).map((id: string) => this.state.staff.find((person: any) => person.id === id)).filter(Boolean);
        const people = order.length ? order : this.state.staff;
        const many = people.length > LAZY_MIN;
        for (let index = 0; index < people.length; index++) {
          const person = people[index];
          // Tags stay on the card: they are how the player ties a later slowdown to overtime.
          const chips = core.personTags(person);
          const bestAbility = core.primaryAbility(person);
          const detail = `月薪 ${content.money(person.wage)} · ${core.ABILITIES.find(ability => ability.key === bestAbility)?.name} ${Math.round(person.abilities[bestAbility])}${person.leaveUntil > this.state.day ? ' · 外出中' : ''}${person.mentor ? ' · 带教中' : ''}`;
          y += this.listChoice(parent, y, many, person.name + ' · ' + core.ROLES[person.role].name, detail, () => this.openMenu('person', person.id), { radar: person.abilities, chips, avatar: core.artOf(person), anchor: 'staff-' + index }) + 10;
        }
        return y;
      case 'avatar': {
        this.box(parent, 'Photo', 0, y, 56, 56, colors.soft, 12);
        this.portrait(parent, block.art, 0, y, 56);
        this.text(parent, block.text, 68, y + 8, width - 68, 40, 14, colors.ink, true);
        return y + 64;
      }
      case 'module-head': {
        this.moduleBrick(parent, 0, y, 56, block.module, block.level, block.status, block.progress);
        const h = this.paragraph(parent, block.text, y + 4, true, 68, width - 68, 13);
        return y + Math.max(64, h + 12);
      }
      case 'story': {
        // RPG-style speech: the speaker's portrait and name on the left, what they say in a bubble beside it.
        const size = 64;
        this.box(parent, 'Photo', 0, y, size, size, colors.soft, 12);
        this.portrait(parent, block.art, 0, y, size);
        this.text(parent, block.name, 0, y + size + 2, size, 18, 11, colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
        const left = size + 12;
        const bubble = this.box(parent, 'Speech', left, y, width - left, 40);
        const height = Math.max(size + 20, this.paragraph(bubble, block.text, 12, false, 14, width - left - 28, 14) + 24);
        bubble.getComponent(UITransform).setContentSize(width - left, height);
        if (this.shapePen && (bubble as any).inBatch) this.shapePen.rect((bubble as any).ax, (bubble as any).ay, width - left, height, colors.paper, 12);
        else new Pen(bubble.addComponent(Graphics)).rect(0, 0, width - left, height, colors.paper, 12);
        return y + height + 14;
      }
      case 'ability-radar': {
        const values = this.abilityValues(block.abilities);
        const labels = core.ABILITIES.map(ability => ability.name);
        return y + this.radar(parent, y, { dimensions: values, labels }, '', undefined, 0, false) + 6;
      }
      case 'bricks': {
        // A shelf of bricks with short names; tapping one opens its card.
        const size = 52;
        const columns = Math.max(1, Math.floor((width + 8) / (size + 30)));
        const pitch = width / columns;
        const rows = Math.max(1, Math.ceil(block.items.length / columns));
        const tips = block.items.some((item: any) => !item.open);
        const height = Math.max(rows * (size + 40), tips ? this.tipLayout('Bricks')?.bottom || 0 : 0);
        const node = this.box(parent, 'Bricks', 0, y, width, height);
        block.items.forEach((item: any, index: number) => {
          const x = pitch * (index % columns) + (pitch - size) / 2;
          const top = Math.floor(index / columns) * (size + 40);
          this.moduleBrick(node, x, top, size, item.module, item.level, item.status, item.progress);
          this.text(node, item.name, pitch * (index % columns) + 2, top + size + 2, pitch - 4, 30, 10, item.status === 'missing' ? colors.muted : colors.ink).horizontalAlign = HorizontalTextAlignment.CENTER;
          // A shelf opens in place instead of showing a card.
          if (item.open) {
            const spot = this.box(node, 'Spot', x, top, size, size + 32);
            this.clickable(spot, () => {
              const route = this.routes[this.routes.length - 1];
              this.brickTip = null;
              this.routes[this.routes.length - 1] = { ...route, id: item.open };
              this.render();
            });
          } else this.brickSpot(node, x, top, size, item);
        });
        if (tips) this.brickTipCard(node, width, height);
        return y + height + 6;
      }
      case 'tags': {
        y = this.chips(parent, block.items, 0, y, width) + 2;
        for (const item of block.items) if (item.text) y += this.paragraph(parent, item.name + '（' + (item.kind || '') + (item.rarity ? ' · ' + item.rarity : '') + '）：' + item.text, y, true, 0, width, 12) - 4;
        return y + 6;
      }
      case 'trace': return y + this.trace(parent, y, block.trace, block.history) + 10;
      case 'achievements': {
        // The page splits the list into groups; every group is part of one long page.
        const many = core.ACHIEVEMENTS.length > LAZY_MIN;
        for (const item of block.items) {
          const done = item.day !== null;
          const hidden = item.group === 'hidden' && !done;
          const progress = !done && item.progress ? '\n进度 ' + (item.progress[2] === 'money'
            ? content.money(Math.min(item.progress[0], item.progress[1])) + ' / ' + content.money(item.progress[1])
            : Math.round(Math.min(item.progress[0], item.progress[1])) + ' / ' + item.progress[1]) : '';
          y += this.listChoice(parent, y, many, hidden ? '???' : item.title, hidden ? '隐藏成就，达成后揭晓。' : item.text + (item.reward ? '\n奖励：' + item.reward : '') + (done ? '\n' + core.dateText(item.day) + '达成' : progress), () => undefined, { icon: done ? 'Trophy' : hidden ? 'CircleHelp' : 'Lock', tag: done ? '已达成' : '', tagColor: colors.gold, highlight: done && item.group === 'milestone' }) + 8;
        }
        return y + 4;
      }
      case 'dream': {
        const start = y;
        const node = this.box(parent, 'Dream', 0, y, width, 40);
        let cursor = 18;
        for (const line of block.lines) cursor += this.paragraph(node, line, cursor, false, 18, width - 36, 14, '#e8eefc') + 4;
        const height = cursor + 12;
        node.getComponent(UITransform).setContentSize(width, height);
        const sky = this.box(parent, 'DreamSky', 0, start, width, height, '#141a33', 14);
        sky.setSiblingIndex(node.getSiblingIndex());
        const stars = new Pen(this.box(sky, 'Stars', 0, 0, width, height).addComponent(Graphics));
        for (let index = 0; index < 26; index++) stars.circle((index * 97) % width, (index * 53) % height, 1 + (index % 3) * 0.6, '#fff6d0', 120 + (index % 4) * 30);
        const opacity = node.addComponent(UIOpacity);
        opacity.opacity = 0;
        tween(opacity).to(1.6, { opacity: 255 }).start();
        return y + height + 14;
      }
      case 'focus':
        for (const item of block.items) y += this.choice(parent, y, item.text, item.detail, () => this.dispatch('focus', { focus: item.key }), { tag: item.active ? '进行中' : '', tagColor: colors.green, highlight: item.active, disabled: item.disabled, anchor: item.anchor }) + 8;
        return y + 4;
      case 'checklist': {
        const start = y;
        for (const item of block.items) {
          const mark = this.box(parent, 'Mark', 0, y + 5, 22, 22, item.ok ? colors.green : item.required ? colors.danger : colors.line, 11);
          if (item.ok) this.image(mark, 'icons/Check', 3, 3, 16, 16, '#ffffff');
          this.text(parent, item.label + (item.required ? '（必需）' : ''), 32, y, width - 32, 20, 13, colors.ink, true);
          this.text(parent, item.text, 32, y + 19, width - 32, 18, 12, colors.muted);
          y += 46;
        }
        this.anchors.set('checklist', this.box(parent, 'ChecklistAnchor', 0, start, width, y - start));
        return y + 4;
      }
      case 'catalog': {
        const many = this.state.catalog.length > LAZY_MIN;
        this.state.catalog.forEach((book: any, index: number) => {
          const balance = book.received - book.invested;
          y += this.listChoice(parent, y, many, '《' + book.name + '》', `${content.number(book.units)} 份 · 回款 ${content.money(book.received)} · 评价 ${book.reviewScore.toFixed(1)}\n${this.state.day - book.released < 7 ? '首周统计中' : book.firstRanks ? '全国首周榜第 ' + book.firstRanks[1] + ' 名' : '首周名次未知'}`, () => this.openMenu('book', book.id), { tag: balance >= 0 ? '已回本' : '未回本', tagColor: balance >= 0 ? colors.green : colors.muted, anchor: 'book-' + index }) + 10;
        });
        return y;
      }
      case 'cover': return y + this.cover(parent, y, block.book) + 14;
      case 'chart': return y + this.chart(parent, y, block.book) + 14;
      case 'heat': return y + this.heat(parent, y, block) + 10;
      case 'quotes':
        for (const quote of block.items) {
          const node = this.box(parent, 'Quote', 0, y, width, 40);
          const tone = quote.positive ? colors.green : quote.negative ? colors.danger : colors.ink;
          const height = this.paragraph(node, '“' + quote.text + '”', 9, false, 14, width - 28, 13, tone) + 6;
          node.getComponent(UITransform).setContentSize(width, height);
          const background = this.box(parent, 'QuoteBackground', 0, y, width, height, quote.positive ? '#eaf4ee' : quote.negative ? '#f8ebe8' : colors.pale, 10);
          background.setSiblingIndex(node.getSiblingIndex());
          y += height + 8;
        }
        return y + 6;
      case 'diagnosis': {
        const items: any[] = block.items || [];
        const cols = Math.max(1, items.length);
        const gap = 6;
        const cell = (width - (cols - 1) * gap) / cols;
        const height = 50;
        const wrap = this.box(parent, 'Diagnosis', 0, y, width, height);
        if (block.anchor) this.anchors.set(block.anchor, wrap);
        items.forEach((item: any, index: number) => {
          const x = index * (cell + gap);
          const bg = item.tone === 'green' ? '#eaf4ee' : item.tone === 'red' ? '#f8ebe8' : item.tone === 'gold' ? '#fdf4df' : colors.pale;
          const card = this.box(wrap, 'Diag-' + index, x, 0, cell, height, bg, 8);
          this.text(card, item.label, 2, 4, cell - 4, 16, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
          this.text(card, item.value, 2, 22, cell - 4, 22, 11, toneColors[item.tone] || colors.ink, true).horizontalAlign = HorizontalTextAlignment.CENTER;
        });
        return y + height + 10;
      }
      case 'reasons': {
        const start = y;
        block.items.forEach((item: any, index: number) => {
          const mark = this.box(parent, 'Number', 0, y + 2, 22, 22, colors.amber, 11);
          this.text(mark, String(index + 1), 0, 0, 22, 22, 12, '#ffffff', true).horizontalAlign = HorizontalTextAlignment.CENTER;
          this.text(parent, item.title, 32, y, width - 32, 24, 14, colors.ink, true);
          y += 26;
          y += this.paragraph(parent, item.text, y, true, 32, width - 32, 13);
        });
        if (block.anchor && y > start) this.anchors.set(block.anchor, this.box(parent, 'ReasonsAnchor', 0, start, width, y - start));
        return y + 4;
      }
      case 'goals':
        for (const step of block.items) {
          const current = step.key === block.current;
          y += this.choice(parent, y, step.title, step.text + '\n奖励：' + step.reward, () => undefined, { icon: step.done ? 'Check' : current ? 'Target' : 'Lock', tag: step.done ? '已完成' : current ? '进行中' : '', tagColor: step.done ? colors.green : colors.gold, highlight: current }) + 10;
        }
        return y + 4;
      case 'payout': return y + this.payout(parent, y, block) + 10;
      case 'radar': return y + this.radar(parent, y, block.metrics, block.genre, core.activeProject(this.state, block.projectId), 0, true, block.expected || null) + 12;
      case 'module-bars': return y + this.moduleBars(parent, y, block.metrics, width, 0, false) + 12;
      case 'workload': {
        const items = core.DIM_KEYS
          .map((key: string) => ({ key, fresh: Number(block.values?.[key]) || 0, kept: 0, total: Number(block.values?.[key]) || 0, active: !!(block.active && block.active[key]) }))
          .filter((item: any) => !block.active || item.active || item.total > 0.01);
        return y + this.workBars(parent, y, items, width, {
          title: block.title || '工作量',
          caption: '六项工作单人完成分别所需时间',
          anchor: 'workload',
          single: true
        }) + 12;
      }
      case 'dimensions': {
        // Each dimension shows the current crew and the days it needs; the slowest staffed one is the
        // bottleneck, and dimensions nobody works on are called out instead of pencilled in.
        // Three to a row: the six rows were a full-width list that pushed the page's own actions off
        // the first screen for the sake of two words per row.
        const start = y;
        const gap = 8;
        const columns = Math.min(3, block.items.length);
        const cell = (width - gap * (columns - 1)) / columns;
        const height = 54;
        block.items.forEach((item: any, index: number) => {
          const dimension = core.DIMENSIONS.find(entry => entry.key === item.key);
          const idle = item.remaining > 0.0001 && item.days === null;
          const slow = (block.bottlenecks || []).includes(item.key);
          const left = (index % columns) * (cell + gap);
          const top = y + Math.floor(index / columns) * (height + 8);
          const row = this.box(parent, 'Dim', left, top, cell, height, slow ? '#fff8e6' : idle ? '#f4f1ea' : colors.paper, 8);
          const crewText = item.text || (item.remaining > 0
            ? (item.days === null ? '无人负责' : '预期 ' + item.days + ' 天')
            : block.draft ? '本作不用做' : '已完成');
          this.text(row, dimension?.name || item.key, 8, 4, cell - 60, 18, 13, colors.ink, true);
          this.text(row, crewText, 8, 26, cell - 16, 18, 11, item.remaining > 0 ? colors.muted : colors.green);
          const note = slow ? '瓶颈' : idle ? '缺人' : '';
          if (note) this.text(row, note, cell - 48, 5, 40, 16, 10, slow ? colors.amber : colors.danger, true).horizontalAlign = HorizontalTextAlignment.RIGHT;
          // Tap a cell to open its detail page (score, who's on it, and a shortcut to assign).
          this.clickable(row, () => block.draft ? (this.routes[this.routes.length - 1]?.menu === 'draft-assign' ? undefined : this.openMenu('draft-assign')) : this.openMenu('dimension', block.projectId, false, item.key));
        });
        const rows = Math.ceil(block.items.length / columns);
        y += rows * (height + 8) - 8;
        // One ring for all six cells: the tutorial explains the whole scoreboard, not just the first one.
        if (!block.draft) this.anchors.set('project-dimensions', this.box(parent, 'DimensionsAnchor', 0, start, width, y - start));
        return y + 8;
      }
      case 'person-assign': {
        const flags = [...(block.stress || []), ...(block.fame ? ['磨合期'] : [])];
        const columns = Math.min(3, Math.max(1, block.works.length));
        const rows = Math.ceil(block.works.length / columns);
        const detailHeight = Math.max(20, Math.ceil(block.detail.length / 25) * 16);
        const header = 30 + detailHeight + (flags.length ? 20 : 0);
        // Extra row at the bottom: the two shortcuts. Without them a player who wants a plain
        // "do everything" or "back to your own trade" has to tap seven boxes one at a time.
        const shortcut = 44;
        const height = header + rows * 50 + shortcut;
        if (this.state.staff.length > LAZY_MIN && this.defer(y, height, () => this.drawBlock(parent, block, y))) return y + height + 12;
        const card = this.box(parent, 'Assign', 0, y, width, height, colors.paper, 10);
        if (block.personId === this.scrollTo) this.scrollTarget = y;
        // Tapping the name row opens that person's own page; the work boxes below are the toggles.
        const titleRow = this.box(card, 'AssignTitle', 0, 0, width, 26);
        if (block.art) this.portrait(card, block.art, 10, 4, 22);
        this.text(card, block.title, block.art ? 38 : 12, 8, width - (block.art ? 154 : 128), 20, 13, colors.ink, true);
        if (block.status) this.text(card, block.status, width - 116, 8, 104, 20, 10, colors.amber).horizontalAlign = HorizontalTextAlignment.RIGHT;
        this.clickable(titleRow, () => this.openMenu('person', block.personId));
        this.text(card, block.detail, 12, 28, width - 24, detailHeight, 11, colors.muted);
        if (flags.length) this.text(card, '产出下降：' + flags.join(' · '), 12, 28 + detailHeight, width - 24, 16, 10, colors.danger);
        const cell = (width - 24 - (columns - 1) * 8) / columns;
        // One Graphics for all six boxes on the card. Six separate ones meant six draw calls per person,
        // and a tap on this page rebuilt every card before anything moved.
        const chips = new Pen(this.box(card, 'WorkChips', 0, 0, width, header + rows * 50).addComponent(Graphics));
        block.works.forEach((work: any, index: number) => {
          const on = work.on;
          // A finished item keeps its box (so the assignment is still visible) but stops looking like
          // work in progress: pale card, muted text, and "已完成" where the ability used to be.
          const done = !!work.done;
          const column = index % columns;
          const line = Math.floor(index / columns);
          const x = 12 + column * (cell + 8);
          const top = header + line * 50;
          chips.rect(x, top, cell, 42, done ? colors.pale : on ? colors.green : colors.soft, 8);
          const node = this.box(card, 'Work-' + work.key, x, top, cell, 42);
          const shortName = work.key === 'discover' ? '找缺陷' : work.key === 'repair' ? '修缺陷' : work.name;
          this.text(node, shortName, 2, 2, cell - 4, 22, 12, on && !done ? colors.paper : colors.muted, true).horizontalAlign = HorizontalTextAlignment.CENTER;
          const sub = done ? '已完成' : '能力 ' + (work.ability ?? '—');
          this.text(node, sub, 2, 23, cell - 4, 16, 9, on && !done ? '#e8f3ed' : colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
          if (work.special) this.text(node, '★', cell - 16, 1, 14, 14, 10, colors.gold, true);
          this.clickable(node, () => {
            if (block.draft) { this.setDraftWorks(block.personId, on ? block.assigned.filter((key: string) => key !== work.key) : [...block.assigned, work.key]); return; }
            // 界面只报“谁、哪个项目、点了哪项”，由 core 按存档取反并保证不为空。
            // 旧版在这里自己拼名单：拼出空表时三块工作会一起灭掉，之后再点也写不进正确的项目。
            const route = this.routes[this.routes.length - 1] || {};
            const fallback = core.projectOpen(this.state)[0];
            const projectId = block.projectId || route.id || (fallback ? fallback.id : '');
            const person = this.state.staff.find((item: any) => item.id === block.personId);
            if (!projectId || !person) { this.notify('这个项目或成员已经不存在了，请返回重进。'); return; }
            // 用 personWorks 而不是 assignedWorks 读 before：assignedWorks 对「没参与本项目的人」会回落到
            // 他本职那一项，于是本项目和别处的分工看起来一样。真正写状态的是 toggleAssign，它先判断这人
            // 在不在本项目，不在就把人调过来再按这一项开始做。
            const before = core.projectOf(this.state, person);
            const next = core.toggleAssign(this.state, projectId, person.id, work.key);
            // Turning the last box off no longer bounces back to the home trade: the person idles.
            // The message rides along with the redraw: notifying afterwards rebuilt the whole page twice.
            this.apply(next, this.assignNotice(before, next, projectId, person.id));
          });
        });
        // The lesson is "everyone picks their work", so the ring has to hug the whole grid. Anchoring
        // the first cell made it look like only 创意 could be chosen.
        this.anchors.set('person-assign-' + block.index, this.box(card, 'AssignGrid', 8, header - 4, width - 16, rows * 50 + 4));
        // Two shortcuts share the row: the one item this person is best at, or every item. There is no
        // "idle" button any more — turning every box off still idles them, but it is not offered as a
        // shortcut because a normal click on the last lit box is what a player means by "stop this".
        const chip = (width - 32) / 2;
        const chipX = (index: number) => 12 + index * (chip + 8);
        this.button(card, '只做擅长', chipX(0), header + rows * 50 + 2, chip, 36, () => {
          if (block.draft) { const who = this.state.staff.find((item: any) => item.id === block.personId); if (who) this.setDraftWorks(who.id, [core.homeWork(who)]); return; }
          const route = this.routes[this.routes.length - 1] || {};
          const project = core.activeProject(this.state, route.id) || core.projectOpen(this.state)[0];
          const target = this.state.staff.find((item: any) => item.id === block.personId);
          if (!project || !target) { this.notify('这个项目或成员已经不存在了，请返回重进。'); return; }
          // Best of the trade, not the first home key: coders and designers have two trades.
          const best = core.homeWork(target);
          const before = core.projectOf(this.state, target);
          const next = core.assign(this.state, project.id, target.id, [best]);
          this.apply(next, this.assignNotice(before, next, project.id, target.id));
        }, false);
        this.button(card, '全部都做', chipX(1), header + rows * 50 + 2, chip, 36, () => {
          if (block.draft) { this.setDraftWorks(block.personId, [...core.WORK_KEYS]); return; }
          const route = this.routes[this.routes.length - 1] || {};
          const project = core.activeProject(this.state, route.id) || core.projectOpen(this.state)[0];
          const target = this.state.staff.find((item: any) => item.id === block.personId);
          if (!project || !target) { this.notify('这个项目或成员已经不存在了，请返回重进。'); return; }
          const before = core.projectOf(this.state, target);
          const next = core.assign(this.state, project.id, target.id, [...core.WORK_KEYS]);
          this.apply(next, this.assignNotice(before, next, project.id, target.id));
        }, false);
        // No idle shortcut: the two buttons above fill the row exactly. A third one used to sit at
        // chipX(2), which started past the card's right edge and showed up as a sliver of a button.
        // Turning off the last work box is still how a player idles someone.
        return y + height + 12;
      }
      default: return y;
    }
  }

  // 只有「把人从别的作品调过来」才提示：这一步换掉了他手上正在做的东西，玩家需要知道人是从哪来的。
  // 同一部作品里加减工作、关到空闲，格子和状态行当场就变了，再弹一句只是噪音。
  private assignNotice(before: any, next: any, projectId: string, personId: string) {
    const person = next.staff.find((item: any) => item.id === personId);
    if (!person || !before || before.id === projectId) return '';
    return '已让 ' + person.name + ' 退出《' + before.name + '》';
  }

  private cover(parent: Node, y: number, book: any) {
    const width = this.width - 40;
    const node = this.box(parent, 'Cover', 0, y, width, 150);
    this.workPreview(this.box(node, 'Illustration', 0, 0, width, 150), width, 150, book, 1);
    const { pen } = this.canvasNode(node, 'CoverShade', 0, 0, width, 150);
    pen.rect(0, 100, width, 50, colors.night, 0, 170);
    this.text(node, '《' + book.name + '》', 14, 104, width - 28, 26, 19, '#ffffff', true);
    this.text(node, core.titleName(book) + ' · ' + core.SCALES[book.scale].name + ' · ' + this.state.company, 14, 128, width - 28, 18, 11, '#d7e2d9');
    return 150;
  }

  // The plan's market chart uses the same options as the draft.
  private showMarketModal(groupKey = '', tag = '') {
    this.marketModal = { group: groupKey, tag };
    this.render();
  }

  private renderMarketModal() {
    if (!this.marketModal) return;
    const overlay = this.box(this.stage, 'MarketModal', 0, 0, this.width, this.height);
    const close = () => {
      this.marketModal = null;
      this.render();
    };
    const scrim = this.box(overlay, 'Scrim', 0, 0, this.width, this.height, colors.night, 0, 130);
    this.clickable(scrim, close).getComponent(Button)!.transition = Button.Transition.NONE;
    const data = content.marketChartData(this.state, this.marketModal.group, this.marketModal.tag, this.draft);
    if (data) this.marketModal.group = data.group.key;
    const cardW = this.width - 28;
    const pad = 14;
    const inner = cardW - pad * 2;
    const card = this.box(overlay, 'MarketCard', 14, this.top + 16, cardW, 100, colors.paper, 14);
    card.addComponent(BlockInputEvents);
    this.text(card, '历史行情', pad, 10, inner - 42, 34, 16, colors.ink, true);
    this.button(card, '', cardW - 46, 10, 34, 34, close, false, false, 'X');
    let y = 52;
    if (!data) {
      y += this.paragraph(card, '解锁模块后可查看行情。', y, true, pad, inner, 12) + 10;
    } else {
      if (data.groups.length > 1) {
        const cols = Math.min(3, data.groups.length);
        const gap = 6;
        const cell = (inner - gap * (cols - 1)) / cols;
        data.groups.forEach((item: any, index: number) => {
          const x = pad + (index % cols) * (cell + gap);
          const rowY = y + Math.floor(index / cols) * 38;
          this.button(card, item.name, x, rowY, cell, 32, () => this.showMarketModal(item.key, ''), item.key === data.group.key, false, undefined, 'modal-group-' + item.key);
        });
        y += Math.ceil(data.groups.length / cols) * 38 + 6;
      }
      y += this.heat(card, y, {
        width: inner,
        offsetX: pad,
        chartAnchor: 'modal-heat',
        lines: data.lines,
        start: data.start,
        end: data.end,
        fromLabel: data.fromLabel,
        legend: data.lines.map((line, index) => ({
          text: line.name,
          color: line.color,
          active: line.tag === data.tag,
          anchor: 'modal-legend-' + index,
          onClick: () => this.showMarketModal(data.group.key, line.tag === data.tag ? '' : line.tag)
        }))
      }) + 6;
    }
    const cardH = Math.min(this.height - this.top - this.bottom - 24, y + 12);
    card.getComponent(UITransform)!.setContentSize(cardW, cardH);
    const cardY = Math.max(this.top + 8, (this.height - cardH) / 2);
    card.setPosition(14, -cardY);
    const pen = card.getComponent(Graphics);
    if (pen) { pen.clear(); new Pen(pen).rect(0, 0, cardW, cardH, colors.paper, 14); }
  }

  // the middle line is a flat market. No figures are printed.
  private heat(parent: Node, y: number, block: any) {
    const width = block.width || (this.width - 40);
    const offsetX = block.offsetX || 0;
    const origin = y;
    let x = 0;
    for (const item of block.legend) {
      const cell = Math.max(64, item.text.length * 14 + 34);
      if (x + cell > width) { x = 0; y += 36; }
      const { node, pen } = this.canvasNode(parent, 'Legend', offsetX + x, y, cell, 30);
      pen.rect(0, 0, cell, 30, item.active ? colors.soft : colors.paper, 15);
      pen.frame(0, 0, cell, 30, item.active ? colors.green : colors.line, item.active ? 2 : 1, 15);
      pen.circle(15, 15, 6, item.color);
      this.text(node, item.text, 26, 0, cell - 30, 30, 12, colors.ink, item.active);
      this.clickable(node, () => {
        if (item.onClick) item.onClick();
        else { this.routes[this.routes.length - 1] = item.route; this.render(); }
      });
      if (item.anchor) this.anchors.set(item.anchor, node);
      x += cell + 6;
    }
    y += block.legend.length ? 40 : 0;
    const height = 230;
    const left = 34;
    const right = width - 12;
    const top = 10;
    const bottom = height - 26;
    const low = 0.71;
    const high = 1.29;
    const span = Math.max(1, block.end - block.start);
    const px = (day: number) => left + (right - left) * Math.max(0, Math.min(1, (day - block.start) / span));
    const py = (value: number) => bottom - (bottom - top) * (Math.max(low, Math.min(high, value)) - low) / (high - low);
    const { node, pen } = this.canvasNode(parent, 'Heat', offsetX, y, width, height);
    if (block.chartAnchor) this.anchors.set(block.chartAnchor, node);
    pen.rect(left, top, right - left, bottom - top, '#fbf8f1', 4);
    const step = span >= 45 ? 30 : 15;
    for (let ago = step; ago < span; ago += step) {
      const tx = px(block.end - ago);
      if (tx - left < 44 || right - tx < 38) continue;
      pen.line(tx, top, tx, bottom, '#e6dfd1', 1);
      this.text(node, ago + '天前', tx - 26, height - 20, 52, 16, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.CENTER;
    }
    pen.line(left, py(1), right, py(1), colors.line, 2);
    for (const [label, value] of [['热', 1.16], ['平', 1], ['冷', 0.84]] as [string, number][]) this.text(node, label, 0, py(value) - 8, left - 6, 16, 11, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
    this.text(node, block.fromLabel, left, height - 20, 80, 16, 10, colors.muted);
    this.text(node, '现在', right - 40, height - 20, 40, 16, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
    const visible = block.lines.filter((item: any) => item.shown);
    const segments = new Map<string, { points: [number, number, number, number]; colors: string[]; index: number }>();
    for (const line of visible) {
      const points = line.series;
      for (let index = 1; index < points.length; index++) {
        const previous = points[index - 1];
        const current = points[index];
        const key = [previous.day, previous.value, current.day, current.value].join(':');
        const segment = segments.get(key);
        if (segment) segment.colors.push(line.color);
        else segments.set(key, { points: [px(previous.day), py(previous.value), px(current.day), py(current.value)], colors: [line.color], index });
      }
    }
    // Alternate colors along shared historical segments so all their series remain visible.
    for (const { points, colors: strokes, index } of segments.values()) pen.line(...points, strokes[index % strokes.length], 2);
    for (const line of visible) {
      const points = line.series;
      const last = points[points.length - 1];
      pen.circle(px(last.day), py(last.value), 3, line.color);
    }
    return y + height + 6 - origin;
  }
  private chart(parent: Node, y: number, book: any) {
    const width = this.width - 40;
    const origin = y;
    const { weekly, cumulative, cost } = content.salesHistory(book);
    const flags: number[] = Array.isArray(book.saleFlags) ? book.saleFlags : [];
    const selected = this.chartSelection?.id === book.id ? Math.max(0, Math.min(weekly.length - 1, this.chartSelection.index)) : weekly.length - 1;
    const start = Math.floor(selected / 12) * 12;
    const count = Math.min(12, weekly.length - start);
    this.text(parent, '收入历史', 0, y, width - 90, 34, 16, colors.ink, true);
    const changePage = (offset: number) => {
      this.chartSelection = { id: book.id, index: Math.max(0, Math.min(weekly.length - 1, selected + offset)) };
      this.render();
    };
    this.button(parent, '', width - 78, y, 34, 34, () => changePage(-12), false, start === 0, 'ArrowLeft', 'chart-previous');
    this.button(parent, '', width - 34, y, 34, 34, () => changePage(12), false, start + count >= weekly.length, 'ChevronRight', 'chart-next');
    y += 42;
    this.text(parent, `第 ${start + 1}～${start + count} 周`, 0, y, width, 20, 12, colors.muted);
    y += 28;
    const left = 44;
    const right = width - 12;
    const slot = (right - left) / count;
    const plot = (title: string, values: number[], accumulated: boolean) => {
      this.text(parent, title, 0, y, width, 22, 14, colors.ink, true);
      y += 28;
      const height = accumulated ? 174 : 154;
      const top = 32;
      const bottom = height - 28;
      const peak = Math.max(...values.slice(start, start + count), accumulated ? cost : 0, 0.01) * 1.12;
      const valueY = (value: number) => bottom - (bottom - top) * value / peak;
      const { node, pen } = this.canvasNode(parent, accumulated ? 'CumulativeIncome' : 'WeeklyIncome', 0, y, width, height);
      pen.rect(left + (selected - start) * slot, top, slot, bottom - top, colors.soft);
      const inBillions = peak >= 10000;
      const axisScale = inBillions ? 10000 : 1;
      this.text(node, inBillions ? '亿元' : '万元', 0, 4, left - 6, 18, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
      for (const fraction of [0, 0.5, 1]) {
        const value = peak * fraction;
        const axisY = valueY(value);
        pen.line(left, axisY, right, axisY, colors.line, 1);
        const shown = value / axisScale;
        this.text(node, shown.toFixed(inBillions ? 2 : shown >= 100 ? 0 : 2), 0, axisY - 8, left - 6, 16, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
      }
      for (let index = start; index < start + count; index++) {
        const center = left + (index - start + 0.5) * slot;
        const pointY = valueY(values[index]);
        if (accumulated) {
          const previousX = index === start ? left : center - slot;
          const previousValue = index === 0 ? 0 : values[index - 1];
          pen.line(previousX, valueY(previousValue), center, pointY, colors.green, 2);
          pen.circle(center, pointY, index === selected ? 4 : 2, colors.green);
        } else if (values[index] > 0) {
          pen.rect(center - slot * 0.3, pointY, slot * 0.6, bottom - pointY, flags[index] ? colors.amber : colors.green, 2);
        }
      }
      if (accumulated) {
        const costY = valueY(cost);
        for (let cursor = left; cursor < right; cursor += 12) pen.line(cursor, costY, Math.min(cursor + 7, right), costY, colors.amber, 1.5);
        this.text(node, '当前累计投入 ' + content.money(cost), left, 4, right - left, 18, 11, colors.amber);
      } else if (flags.some(Boolean)) {
        this.text(node, '原价周', left, 4, 70, 18, 11, colors.green);
        this.text(node, '促销周', left + 78, 4, 70, 18, 11, colors.amber);
      }
      this.text(node, '第 ' + (start + 1) + ' 周', left, height - 22, 80, 18, 10, colors.muted);
      if (count > 1) this.text(node, '第 ' + (start + count) + ' 周', right - 80, height - 22, 80, 18, 10, colors.muted).horizontalAlign = HorizontalTextAlignment.RIGHT;
      let touchStart: Vec2 | null = null;
      node.on(Node.EventType.TOUCH_START, (event: EventTouch) => { touchStart = event.getUILocation().clone(); });
      node.on(Node.EventType.TOUCH_END, (event: EventTouch) => {
        const location = event.getUILocation();
        if (!touchStart || Math.hypot(location.x - touchStart.x, location.y - touchStart.y) > 12) return;
        const local = node.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
        if (local.x < left || local.x > right || -local.y < top || -local.y > bottom) return;
        this.chartSelection = { id: book.id, index: start + Math.min(count - 1, Math.floor((local.x - left) / slot)) };
        this.render();
      });
      node.on(Node.EventType.TOUCH_CANCEL, () => { touchStart = null; });
      y += height + 16;
    };
    plot('每周收入', weekly, false);
    plot('累计收入与当前成本', cumulative, true);
    const currentWeek = Math.floor((this.state.day - book.released) / 7);
    this.text(parent, `第 ${selected + 1} 周${selected === currentWeek ? ' · 本周未结束' : ''}${flags[selected] ? ' · 有促销' : ''}`, 0, y, width, 22, 13, colors.ink, true);
    y += 28;
    y += this.paragraph(parent, `当周收入 ${content.money(weekly[selected])} · 累计 ${content.money(cumulative[selected])}`, y, false, 0, width, 13);
    const balance = cumulative[selected] - cost;
    y += this.paragraph(parent, (balance >= 0 ? '超过当前投入 ' : '距覆盖当前投入还差 ') + content.money(Math.abs(balance)), y, true, 0, width, 12);
    return y - origin;
  }

  private payout(parent: Node, y: number, block: any) {
    const width = this.width - 40;
    const height = block.subnote ? 134 : 112;
    const node = this.box(parent, 'Payout', 0, y, width, height, '#fff8e6', 12);
    this.anchors.set('payout', node);
    this.text(node, block.label, 0, 10, width, 20, 13, colors.amber, true).horizontalAlign = HorizontalTextAlignment.CENTER;
    const label = this.text(node, '+' + content.money(block.amount), 0, 32, width, 48, 36, colors.amber, true);
    label.horizontalAlign = HorizontalTextAlignment.CENTER;
    const note = this.text(node, block.note, 0, 82, width, 20, 12, colors.muted);
    note.horizontalAlign = HorizontalTextAlignment.CENTER;
    if (block.subnote) {
      this.text(node, block.subnote, 8, 106, width - 16, 20, 11, colors.green, true).horizontalAlign = HorizontalTextAlignment.CENTER;
    }
    const key = this.state.lastRelease + ':' + block.amount;
    if (this.paidOut !== key) {
      this.paidOut = key;
      const counter = { value: 0, units: 0 };
      label.string = '+' + content.money(0);
      const noteOf = () => block.units !== undefined ? '首日售出 ' + content.number(counter.units) + ' 份 · 玩家评价 ' + block.score : block.note;
      note.string = noteOf();
      tween(counter).delay(0.2).to(1.2, { value: block.amount, units: block.units || 0 }, { easing: 'quartOut', onUpdate: () => {
        if (label.isValid) label.string = '+' + content.money(counter.value);
        if (note.isValid) note.string = noteOf();
      } }).start();
      this.burst(node, width / 2, 56, block.amount);
    }
    return height;
  }

  // Coin burst scaled by the amount received.
  private burst(parent: Node, x: number, y: number, amount: number) {
    const count = amount < 3 ? 8 : amount < 15 ? 16 : 28;
    if (amount >= 3) {
      const glow = this.box(parent, 'Glow', x, y, 1, 1);
      new Pen(glow.addComponent(Graphics)).circle(0, 0, 60, '#ffd77a', 120);
      glow.setScale(0.2, 0.2, 1);
      const opacity = glow.addComponent(UIOpacity);
      tween(glow).to(0.5, { scale: new Vec3(amount >= 15 ? 2.4 : 1.6, amount >= 15 ? 2.4 : 1.6, 1) }, { easing: 'quadOut' }).start();
      tween(opacity).delay(0.3).to(0.6, { opacity: 0 }).call(() => glow.destroy()).start();
    }
    for (let index = 0; index < count; index++) {
      const coin = this.box(parent, 'Coin', x, y, 1, 1);
      const pen = new Pen(coin.addComponent(Graphics));
      pen.circle(0, 0, 6, colors.gold);
      pen.circle(0, 0, 3.5, '#ffd77a');
      const angle = Math.PI * 2 * index / count + Math.random() * 0.4;
      const distance = 50 + Math.random() * (amount >= 15 ? 110 : 70);
      const opacity = coin.addComponent(UIOpacity);
      tween(coin).to(0.7, { position: new Vec3(x + Math.cos(angle) * distance, -y + Math.sin(angle) * distance * 0.7 + 20, 0) }, { easing: 'quadOut' }).by(0.4, { position: new Vec3(0, -30, 0) }, { easing: 'quadIn' }).start();
      tween(opacity).delay(0.75).to(0.35, { opacity: 0 }).call(() => coin.destroy()).start();
    }
  }

  // Non-blocking banner for milestones; does not pause the game. Something learned arrives as a short
  // chat bubble instead: who said it, a brick, two sentences; a tap skips it.
  private celebrate() {
    if (this.celebrating || !this.celebrations.length || this.routes.length) return;
    const item = this.celebrations.shift();
    this.celebrating = true;
    const width = this.width - 40;
    if (item.kind === 'unlock') {
      const module = item.line ? core.MODULES[item.line] : null;
      const color = module ? '#7d8683' : (core.FIELDS[item.field]?.color || colors.green);
      const fill = module ? '#4e5754' : colors.paper;
      const titleColor = module ? '#ffffff' : colors.ink;
      const bodyColor = module ? '#e4eae7' : undefined;
      // The height is only known after the text has been laid out. Drawing the background at the
      // original 40px and then resizing the node left its lower half transparent, so the body text
      // sat on the page instead of on the bubble. Paint the paper at the final height instead.
      const bubble = this.box(this.effects, 'Bubble', 20, this.top + 98, width, 40);
      const textHeight = this.paragraph(bubble, item.text, 34, false, 64, width - 78, 13, bodyColor);
      const height = Math.max(70, textHeight + 44);
      bubble.getComponent(UITransform).setContentSize(width, height);
      const paper = this.box(bubble, 'Paper', 0, 0, width, height, fill, 14, 245);
      paper.setSiblingIndex(0);
      if (module) this.moduleBrick(bubble, 10, 10, 44, item.line, 1, 'missing');
      else drawBrick(this.canvasNode(bubble, 'Face', 10, 10, 44, 44).pen, 0, 0, 44, color, 'star', 1, 'have');
      new Pen(this.box(bubble, 'Rim', 0, 0, width, height).addComponent(Graphics)).frame(0, 0, width, height, color, 2, 14);
      this.text(bubble, item.title, 64, 8, width - 78, 22, 14, titleColor, true);
      const opacity = bubble.addComponent(UIOpacity);
      opacity.opacity = 0;
      let closed = false;
      const close = (openModule = false) => {
        if (closed) return;
        closed = true;
        Tween.stopAllByTarget(opacity);
        bubble.destroy();
        this.celebrating = false;
        if (openModule && module) this.openMenu('module', item.line);
        else this.celebrate();
      };
      this.clickable(bubble, () => close(!!module));
      tween(opacity).to(0.2, { opacity: 255 }).delay(4).to(0.3, { opacity: 0 }).call(() => close(false)).start();
      return;
    }
    const big = ['breakeven', 'office', 'record', 'warning', 'rank'].includes(item.kind);
    const shareable = !!item.share && !!this.services?.share;
    const banner = this.box(this.effects, 'Banner', 20, this.top + 98, width, 70, item.kind === 'warning' ? colors.danger : big ? colors.amber : colors.night, 14, 240);
    this.image(banner, 'icons/' + (({ breakeven: 'Trophy', office: 'Building2', record: 'Star', rank: 'Award', units: 'TrendingUp', settle: 'Coins', warning: 'Award', job: 'Briefcase' } as any)[item.kind] || 'Sparkles'), 16, 24, 22, 22, '#ffffff');
    const textWidth = width - 64 - (shareable ? 70 : 0);
    this.text(banner, item.title, 50, 12, textWidth, 24, 16, '#ffffff', true);
    this.text(banner, item.text, 50, 36, textWidth, 20, 12, '#fff3d6');
    banner.setScale(0.9, 0.9, 1);
    const opacity = banner.addComponent(UIOpacity);
    opacity.opacity = 0;
    const dismiss = () => {
      Tween.stopAllByTarget(banner);
      Tween.stopAllByTarget(opacity);
      banner.destroy();
      this.celebrating = false;
    };
    // A banner that points somewhere opens that page when tapped.
    if (item.route) this.clickable(banner, () => {
      dismiss();
      this.openMenu(item.route.menu, item.route.id);
    });
    if (shareable) {
      const pill = this.box(banner, 'Share', width - 76, 19, 62, 32, '#ffffff', 16, 235);
      this.text(pill, '分享', 0, 0, 62, 32, 13, colors.amber, true).horizontalAlign = HorizontalTextAlignment.CENTER;
      this.clickable(pill, () => { dismiss(); void this.shareMoment(item.title, item.text, item.book); this.celebrate(); });
    }
    // Paying back, ranking and moving are the payoffs of the run, so they also throw coins.
    if (['breakeven', 'rank', 'office'].includes(item.kind)) this.burst(banner, width / 2, 35, item.kind === 'breakeven' ? Math.max(15, item.amount || 0) : 8);
    tween(banner).to(0.25, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    tween(opacity).to(0.2, { opacity: 255 }).delay(shareable ? 4.5 : big ? 2.6 : 1.8).to(0.3, { opacity: 0 }).call(() => {
      banner.destroy();
      this.celebrating = false;
      this.celebrate();
    }).start();
  }

  // Time paused for an explanation resumes once no further explanation is waiting.
  private resumeFromGuide() {
    if (!this.guidePaused) return;
    const next = content.guide(this.state, null, false);
    if (next) return;
    this.guidePaused = false;
    if (!this.routes.length && !this.state.event && !this.state.over) {
      this.playing = true;
      this.elapsed = 0;
    }
    this.render();
  }

  private renderGuide() {
    this.menuAck = null;
    this.menuTapNodes.clear();
    this.guideAnchor = '';
    const route = this.routes.length ? this.routes[this.routes.length - 1] : null;
    const step = content.guide(this.state, route, this.playing, { draft: this.draft, marketModal: this.marketModal });
    if (!step) return;
    this.guideAnchor = step.anchor;
    // A forced tip can point at any card in a group. Highlight the first one, but accept every card
    // in the group as the tap that clears it. No matched anchors means no restriction, so a tip can
    // never trap the player on a page where its target failed to render.
    if (route && step.tap) {
      if (step.tapGroup) {
        const prefix = step.tapGroup + '-';
        this.anchors.forEach((node, key) => { if (key.startsWith(prefix)) this.menuTapNodes.add(node); });
      } else {
        const anchorNode = this.anchors.get(step.anchor);
        if (anchorNode) this.menuTapNodes.add(anchorNode);
      }
    }
    // A "知道了" tip is optional: the highlighted control stays live, so the player may act on it or
    // simply dismiss the tip. Never shield the highlight itself. Whatever the player presses counts
    // as having read it — on the main screen as well as inside menus, where anchors are often whole
    // groups of rows with no button of their own.
    if (step.ack || (route && step.tap)) this.menuAck = step.ack || step.tap;
    const target = this.anchors.get(step.anchor);
    let rect = null;
    if (target) {
      if (this.scrollView && target.parent === this.scrollBody) {
        const offset = -target.position.y;
        const size = target.getComponent(UITransform).height;
        const goal = guideScrollTarget(this.scrollKeep, offset, size, this.scrollHeight);
        if (goal !== null) this.scrollView.scrollToOffset(new Vec2(0, goal), 0);
      }
      const bounds = target.getComponent(UITransform).getBoundingBoxToWorld();
      const local = this.stage.getComponent(UITransform).convertToNodeSpaceAR(new Vec3(bounds.x, bounds.y, 0));
      rect = { x: local.x - 5, y: -(local.y + bounds.height) - 5, w: bounds.width + 10, h: bounds.height + 10 };
      // Targets cut by the screen edge (e.g. the cropped office shelf) keep the frame and bubble on screen.
      const left = Math.max(0, rect.x), top = Math.max(0, rect.y);
      rect = { x: left, y: top, w: Math.min(this.width, rect.x + rect.w) - left, h: Math.min(this.height, rect.y + rect.h) - top };
    }
    // Every tip dims whatever it is not pointing at, menus included: a highlight only reads as a
    // highlight when the rest of the screen steps back.
    const dim = (x: number, y: number, w: number, h: number) => {
      if (w > 0 && h > 0) this.box(this.stage, 'Dim', x, y, w, h, colors.night, 0, 120);
    };
    const acknowledge = () => { this.apply(core.markSeen(this.state, step.ack)); this.resumeFromGuide(); };
    const targetEnabled = !target || !target.getComponent(Button) || target.getComponent(Button).interactable;
    // Main screen: only what is outside the highlight is swallowed. The highlight itself always stays
    // clickable — shielding it made a "知道了" tip pointing at a navigation button look broken (the
    // press did nothing and 知道了 was the only way out). Menus stay free so players can pick any choice.
    const shield = (x: number, y: number, w: number, h: number) => {
      if (w <= 0 || h <= 0 || this.confirmSkip || this.routes.length) return;
      if (!step.ack && !targetEnabled) return;
      this.box(this.stage, 'GuideShield', x, y, w, h).addComponent(BlockInputEvents);
    };
    if (rect) {
      dim(0, 0, this.width, rect.y);
      dim(0, rect.y + rect.h, this.width, this.height - rect.y - rect.h);
      dim(0, rect.y, rect.x, rect.h);
      dim(rect.x + rect.w, rect.y, this.width - rect.x - rect.w, rect.h);
      const headerBottom = this.routes.length ? this.top + 54 : 0;
      shield(0, headerBottom, this.width, rect.y - headerBottom);
      shield(0, rect.y + rect.h, this.width, this.height - rect.y - rect.h);
      shield(0, rect.y, rect.x, rect.h);
      shield(rect.x + rect.w, rect.y, this.width - rect.x - rect.w, rect.h);
      // The tap forwarder exists for forced steps on the main screen only: there the highlight sits on
      // a navigation button and the tip has to hand the press over. "知道了" steps need no forwarder —
      // the real button receives the press itself and menuAck marks the tip as read.
      if (step.tap && !this.confirmSkip && !this.routes.length && target?.getComponent(Button)) {
        const anchor = step.anchor;
        this.clickable(this.box(this.stage, 'GuideTap', rect.x, rect.y, rect.w, rect.h), () => {
          this.state = core.markSeen(this.state, step.tap);
          this.save();
          this.resumeFromGuide();
          this.anchors.get(anchor)?.emit(Button.EventType.CLICK);
        });
      }
      const ring = this.box(this.stage, 'Ring', rect.x, rect.y, rect.w, rect.h);
      new Pen(ring.addComponent(Graphics)).frame(0, 0, rect.w, rect.h, '#ffd166', 3, 10);
      const opacity = ring.addComponent(UIOpacity);
      tween(opacity).to(0.6, { opacity: 110 }).to(0.6, { opacity: 255 }).union().repeatForever().start();
    }
    const width = this.width - 40;
    const bubble = this.box(this.stage, 'Bubble', 20, 0, width, 60);
    let height: number;
    if (this.confirmSkip) {
      height = this.paragraph(bubble, '跳过后不再出现教程提示，确定跳过吗？', 14, false, 16, width - 32, 14) + 14;
      const cell = (width - 40) / 2;
      this.button(bubble, '继续教程', 16, height, cell, 34, () => { this.confirmSkip = false; this.render(); }, true);
      this.button(bubble, '确认跳过', 24 + cell, height, cell, 34, () => {
        this.confirmSkip = false;
        this.apply(core.skipTutorial(this.state));
        this.resumeFromGuide();
      });
    } else {
      height = this.paragraph(bubble, step.text, 14, false, 16, width - 32, 14) + 14;
      const skipWidth = 72;
      const skipRow = step.ack ? height : height - 8;
      const skip = this.text(bubble, '跳过教程', width - 16 - skipWidth, skipRow, skipWidth, step.ack ? 34 : 26, 11, colors.muted);
      skip.horizontalAlign = HorizontalTextAlignment.RIGHT;
      this.clickable(skip.node, () => { this.confirmSkip = true; this.render(); });
      if (step.ack) this.button(bubble, '知道了', 16, height, width - 40 - skipWidth, 34, acknowledge, true);
      else height -= 20;
    }
    height += 48;
    bubble.getComponent(UITransform).setContentSize(width, height);
    const pen = new Pen(bubble.addComponent(Graphics));
    pen.rect(0, 0, width, height, colors.paper, 12);
    pen.frame(0, 0, width, height, '#ffd166', 2, 12);
    const floor = this.height - this.bottom - 8;
    const ceiling = this.top + 4;
    const gap = 14;
    let placement = 'free';
    let bubbleY = floor - height - (this.routes.length ? 0 : 58);
    if (rect) {
      // Bubble sits right next to the highlight so text, arrow and target read as one unit.
      if (floor - (rect.y + rect.h + gap) >= height) { placement = 'below'; bubbleY = rect.y + rect.h + gap; }
      else if (rect.y - gap - ceiling >= height) { placement = 'above'; bubbleY = rect.y - gap - height; }
      else { placement = 'inside'; bubbleY = Math.max(ceiling, Math.min(floor - height, rect.y + rect.h - height - 8)); }
    }
    bubble.setPosition(20, -bubbleY);
    if (rect && placement !== 'inside') {
      const arrow = this.box(this.stage, 'Arrow', 0, 0, 1, 1);
      const x = Math.min(20 + width - 24, Math.max(44, rect.x + rect.w / 2));
      const below = placement === 'below';
      const base = below ? bubbleY + 1 : bubbleY + height - 1;
      const tip = below ? bubbleY - gap + 3 : bubbleY + height + gap - 3;
      new Pen(arrow.addComponent(Graphics)).poly([x - 10, base, x + 10, base, x, tip], '#ffd166');
      tween(arrow).by(0.45, { position: new Vec3(0, below ? -3 : 3, 0) }).by(0.45, { position: new Vec3(0, below ? 3 : -3, 0) }).union().repeatForever().start();
    }
  }

  // Only short names go through an EditBox. Feeding a whole save JSON into one made the label lay out
  // tens of thousands of characters on the UI thread, which is what froze the export screen.
  private input(parent: Node, placeholder: string, value: string, y: number, height: number, changed: (value: string) => void) {
    const width = this.width - 40;
    const field = this.box(parent, 'InputBackground', 0, y, width, height, colors.paper, 8);
    const node = this.box(field, 'Input', 12, 5, width - 24, height - 10);
    node.getComponent(UITransform).setAnchorPoint(0.5, 0.5);
    node.setPosition(width / 2, -height / 2);
    node.active = false;
    const edit = node.addComponent(EditBox);
    edit.inputMode = EditBox.InputMode.SINGLE_LINE;
    for (const child of [...node.children]) { child.removeFromParent(); child.destroy(); }
    edit.textLabel = this.text(node, '', -(width - 24) / 2, -(height - 10) / 2, width - 24, height - 10, 15, colors.ink);
    edit.placeholderLabel = this.text(node, placeholder, -(width - 24) / 2, -(height - 10) / 2, width - 24, height - 10, 15, colors.muted);
    edit.textLabel.overflow = Label.Overflow.CLAMP;
    edit.placeholderLabel.overflow = Label.Overflow.CLAMP;
    edit.maxLength = 24;
    edit.string = value;
    node.on(EditBox.EventType.TEXT_CHANGED, (box: EditBox) => changed(box.string));
    node.on(EditBox.EventType.EDITING_DID_BEGAN, () => { this.editing = true; });
    // Ending the edit releases the guard and applies any redraw that was deferred while typing.
    // Both "finished" and "return" are listened to: some platforms only send one of them.
    const ended = () => {
      if (!this.editing) return;
      this.editing = false;
      if (this.renderPending) this.scheduleOnce(() => this.render(), 0);
    };
    node.on(EditBox.EventType.EDITING_DID_ENDED, ended);
    node.on(EditBox.EventType.EDITING_RETURN, ended);
    node.active = true;
    return edit;
  }

  private openMenu(menu: string, id?: string, critical = false, dim?: string, bottom = false) {
    if (menu === 'player-rankings' && !this.services?.rankings) return;
    this.helpKey = '';
    this.marketModal = null;
    // After a failed run the save/restart controls are at the bottom of the company page; a ready
    // release jumps to the bottom of the project page where the shipping button sits.
    this.scrollBottom = bottom || (menu === 'finance' && !!this.state.over);
    this.scrollTo = menu === 'assign' && dim ? dim : '';
    if (!this.routes.length) { this.resumeAfterMenu = this.playing || this.guidePaused; this.guidePaused = false; this.playing = false; this.elapsed = 0; }
    if (critical || menu === 'event' || menu === 'setup') this.resumeAfterMenu = false;
    if (critical) this.routes = [];
    if (menu === 'new-project') this.draft = this.state.planDraft ? JSON.parse(JSON.stringify(this.state.planDraft)) : { ...core.repeatPlan(this.state) };
    this.brickTip = null;
    if (menu === 'book') this.markReview(id);
    if (menu === 'achievements') { this.state = core.markAchievementsSeen(this.state); this.save(); }
    this.focusMenuProject(menu, id);
    if (menu === 'player-rankings') {
      this.routes.push({ menu, id: 'funds', dim: 'week' });
      void this.loadPlayerRanking();
      return;
    }
    this.routes.push({ menu, id, dim });
    this.render();
  }

  private switchMenuTab(route: any) {
    this.routes[this.routes.length - 1] = route;
    if (route.menu === 'project') this.focusMenuProject(route.menu, route.id);
    this.helpKey = '';
    this.render();
  }

  private focusMenuProject(menu: string, id?: string) {
    const project = id ? this.state.projects.find((item: any) => item.id === id) : null;
    if (!project) return;
    if (menu === 'project' && (!project.released || project.patch)) this.watching = project.id;
    // New hires start on the current unreleased project.
    if (!project.released && this.state.focusProject !== project.id) {
      this.state.focusProject = project.id;
      this.saveSoon();
    }
  }

  private async loadPlayerRanking() {
    const rankings = this.services?.rankings;
    const route = this.routes[this.routes.length - 1];
    if (!rankings || route?.menu !== 'player-rankings') return;
    await this.syncRankings();
    if (!this.isValid || this.routes[this.routes.length - 1] !== route) return;
    const loadId = ++this.rankingLoadId;
    this.rankingSnapshot = null;
    this.rankingFailed = false;
    this.render();
    try {
      const snapshot = await rankings.read(route.id as core.StudioRecord, (route.dim || 'week') as RankingPeriod);
      if (!this.isValid || this.routes[this.routes.length - 1] !== route || this.rankingLoadId !== loadId) return;
      this.rankingSnapshot = snapshot;
    } catch {
      if (!this.isValid) return;
      if (this.routes[this.routes.length - 1] !== route || this.rankingLoadId !== loadId) return;
      this.rankingFailed = true;
    }
    this.render();
  }

  // Scores only ever improve and the platform keeps each account's best, so the best scores are sent at
  // each month's settlement, when the run ends and when the app is left. A failed send is tried again next time.
  // The achievement count goes to the platform's achievement service, the rest to its leaderboards.
  private async syncRankings() {
    const services = this.services;
    if (!services || !this.state?.company) return;
    const send = (record: core.StudioRecord) => record === 'achievements' ? services.achievements : services.rankings;
    const scores = core.studioRecordScores(this.state);
    for (const record of Object.keys(scores) as core.StudioRecord[]) {
      const score = scores[record];
      if (send(record) && score !== null && score > Math.max(this.rankingSent[record] ?? -Infinity, this.rankingPending[record] ?? -Infinity)) {
        this.rankingPending[record] = score;
      }
    }
    if (!this.rankingTask && Object.keys(this.rankingPending).length) {
      this.rankingTask = Promise.resolve().then(async () => {
        try {
          while (Object.keys(this.rankingPending).length) {
            const batch = this.rankingPending;
            this.rankingPending = {};
            await Promise.all((Object.keys(batch) as core.StudioRecord[]).map(async record => {
              const score = batch[record]!;
              if (score <= (this.rankingSent[record] ?? -Infinity)) return;
              try {
                if (record === 'achievements') await services.achievements!.report(score);
                else await services.rankings!.submit(record, score);
                this.rankingSent[record] = score;
              } catch {
                // A later settlement, exit or load can retry this score.
              }
            }));
          }
        } finally {
          this.rankingTask = null;
        }
      });
    }
    await this.rankingTask;
  }

  private markReview(id?: string) {
    const book = this.state.catalog.find((item: any) => item.id === id);
    if (book?.tutorial && !this.state.tutorial.seen.review) { this.state = core.markSeen(this.state, 'review'); this.save(); }
  }

  private closeMenu() {
    if (!this.state.company) return;
    this.marketModal = null;
    if (this.state.event) {
      // 只有一个选项的事件（发售、月度结算这类）点 ✕ 就该等于收下结果。原来一律弹回事件页，
      // 右上角的关闭看起来完全没反应，玩家只能从页面里的按钮退出。
      const choices = this.state.event.choices || [];
      if (choices.length === 1) { this.decide(choices[0].id); return; }
      this.routes = [{ menu: 'event' }];
      this.render();
      return;
    }
    if (this.routes.some(route => route.menu === 'new-project') && !this.draft.sequel) this.save();
    this.routes = [];
    this.playing = this.resumeAfterMenu && !this.state.over;
    this.resumeAfterMenu = false;
    this.elapsed = 0;
    this.render();
    this.celebrate();
  }

  private setNotice(message: string) {
    this.notice = String(message || '操作未完成');
    this.noticeFresh = true;
    this.unschedule(this.clearNotice);
    this.scheduleOnce(this.clearNotice, 2.5);
  }

  private apply(next: any, message?: string) {
    const ended = next.over && !this.state.over;
    const prevOffice = this.state.office || 0;
    const moved = (next.office || 0) > prevOffice;
    if (moved) this.officeTransition = { from: prevOffice, to: next.office || 0 };
    this.state = this.drain(next);
    if (ended) void this.syncRankings();
    this.saveSoon();
    if (next.event) { this.playing = false; this.resumeAfterMenu = false; this.routes = [{ menu: 'event' }]; }
    if (next.over) { this.playing = false; this.resumeAfterMenu = false; }
    if (!next.over) this.overScreenShown = false;
    // Put the toast on the page before drawing it. Calling notify() afterwards rebuilt the entire
    // screen a second time for every action that showed a message.
    if (message) this.setNotice(message);
    this.render();
    if (moved) this.moveEffect();
    this.celebrate();
  }

  // Moving day: the whole screen fills with confetti before the banner names the new office.
  private moveEffect() {
    const colorsUsed = [colors.gold, colors.green, colors.blue, '#c8574f', '#ffd77a'];
    for (let index = 0; index < 40; index++) {
      const piece = this.box(this.effects, 'Confetti', Math.random() * this.width, this.top - 20, 1, 1);
      new Pen(piece.addComponent(Graphics)).rect(-4, -7, 8, 14, colorsUsed[index % colorsUsed.length], 2);
      piece.angle = Math.random() * 360;
      const opacity = piece.addComponent(UIOpacity);
      const fall = this.height * (0.45 + Math.random() * 0.4);
      tween(piece).delay(Math.random() * 0.4).by(1.4 + Math.random() * 0.6, { position: new Vec3((Math.random() - 0.5) * 80, -fall, 0), angle: 360 + Math.random() * 360 }, { easing: 'quadIn' }).start();
      tween(opacity).delay(1.4).to(0.6, { opacity: 0 }).call(() => piece.destroy()).start();
    }
  }

  private sharePicture(bookId?: string): any {
    if (bookId) {
      const book = (this.state.catalog || []).find((item: any) => item.id === bookId);
      const surface = book ? this.workPreviews.surface(book, 1) : null;
      if (surface) return { kind: 'rgba', width: surface.width, height: surface.height, rgba: surface.rgba };
    }
    const roomName = officeRooms[this.state.office as number];
    const frame: any = roomName && this.art.ready ? this.art.roomFrame(roomName) : null;
    const source = frame?.texture?.image?.data;
    if (source) return { kind: 'image', source, rect: frame.rect ? { x: frame.rect.x, y: frame.rect.y, width: frame.rect.width, height: frame.rect.height } : undefined };
    return null;
  }

  // Shares a moment through the platform: a picture card plus a ready-made note the player can edit.
  private async shareMoment(headline: string, detail: string, bookId?: string) {
    const share = this.services?.share;
    if (!share || this.sharing) return;
    this.sharing = true;
    this.save();
    try {
      const picture = this.sharePicture(bookId);
      await share.share({ company: this.state.company, headline, detail, picture }, headline, `我的游戏工作室「${this.state.company}」：${headline}。${detail}。\n在小红书小工具「造游工坊」里开一家自己的游戏工作室。#造游工坊 #模拟经营`);
    } catch {
      if (this.isValid) this.notify('这次没有分享出去，可以稍后再试。');
    } finally {
      this.sharing = false;
    }
  }

  private notify(message: string) {
    this.setNotice(message);
    this.render();
  }

  // The drafted crew lives with the plan and is kept when the form is left.
  private setDraftWorks(personId: string, works: string[]) {
    this.draft.crew = { ...(this.draft.crew || {}) };
    if (works.length) this.draft.crew[personId] = Array.from(new Set(works));
    else delete this.draft.crew[personId];
    if (!this.draft.sequel) this.state.planDraft = JSON.parse(JSON.stringify(this.draft));
    this.render();
  }

  private decide(choice: string) {
    const event = this.state.event;
    this.apply(core.resolveStudioEvent(this.state, choice));
    if (this.state.event) return;
    this.routes = [];
    this.resumeAfterMenu = false;
    this.playing = core.liveProjects(this.state).length > 0 && event.id !== 'cash' && event.key !== 'opening' && !this.state.over;
    this.elapsed = 0;
    this.render();
    if (this.playing) this.notify('继续经营中，随时可以暂停。');
    this.celebrate();
  }

  dispatch(action: string, data: any = {}) {
    try {
      switch (action) {
        case 'clock':
          if (!this.state.company) return this.openMenu('setup', undefined, true);
          if (this.state.event) return this.openMenu('event', undefined, true);
          if (!this.state.over && !this.routes.length) {
            this.playing = !this.playing;
            this.guidePaused = false;
            this.elapsed = 0;
            if (this.playing && !this.state.tutorial.seen.clock) this.state = core.markSeen(this.state, 'clock');
            if (!this.playing) this.save();
            this.render();
          }
          break;
        case 'menu': this.openMenu(data.menu, data.id, false, data.dim); break;
        case 'rank-tab': {
          const index = this.routes.length - 1;
          const route = this.routes[index];
          if (route?.menu !== 'player-rankings' || route.id === data.record) break;
          this.routes[index] = { ...route, id: data.record };
          void this.loadPlayerRanking();
          break;
        }
        case 'rank-period': {
          const index = this.routes.length - 1;
          const route = this.routes[index];
          if (route?.menu !== 'player-rankings' || route.dim === data.period) break;
          this.routes[index] = { ...route, dim: data.period };
          void this.loadPlayerRanking();
          break;
        }
        case 'share': void this.shareMoment(data.headline, data.detail, data.bookId); break;
        case 'rank-retry': void this.loadPlayerRanking(); break;
        case 'form-submit': {
          const next = core.startProject(this.state, { ...this.draft, name: this.draft.name.trim() || this.draft.suggested });
          this.routes = [];
          this.resumeAfterMenu = false;
          this.apply(next);
          break;
        }
        case 'recruit': this.apply(core.publishRecruitment(this.state, data.role, data.channel)); break;
        case 'hire': {
          const person: any = Object.values(this.state.candidates).flatMap((pool: any) => pool.people).find((item: any) => item.id === data.id);
          this.apply(core.hire(this.state, data.id), person.name + ' 加入了工作室！');
          if (this.state.staff.length === 1) { this.routes = []; this.render(); }
          break;
        }
        case 'dismiss': this.apply(core.dismiss(this.state, data.id)); this.routes = [{ menu: 'team' }]; this.render(); break;
        case 'outing': this.apply(core.teamOuting(this.state, Number(data.days) || 3), '团建已安排，全队停工。'); break;
        case 'overtime': this.apply(core.setOvertime(this.state, data.id, !!data.enabled), data.enabled ? '开始加班：' + core.OVERTIME_TEXT + '。' : '结束加班，产出与缺陷恢复常规水平。'); break;
        case 'overtime-all': this.apply(core.setAllOvertime(this.state, !!data.enabled), data.enabled ? '全员加班：' + core.OVERTIME_TEXT + '。' : '结束全员加班，产出与缺陷恢复常规水平。'); break;
        case 'sound': this.apply(core.setSound(this.state, !!data.value)); break;
        case 'exhibition':
          this.apply(core.enterExhibition(this.state, data.id, Number(data.tier) || 0), '展会已报名，继续完善会影响名次。');
          if (this.routes[this.routes.length - 1]?.menu === 'exhibition-confirm') { this.routes.pop(); this.render(); }
          break;
        case 'operate': this.apply(core.operateBook(this.state, data.id, data.kind), '更新已开始制作。'); break;
        case 'sale': this.apply(core.setSale(this.state, data.id, !!data.enabled, data.floor), data.enabled ? '已开启促销，系统会按余量决定打折时机。' : '已关闭促销，恢复原价销售。'); break;
        case 'sequel': {
          const book = this.state.catalog.find((item: any) => item.id === data.id);
          if (!book) throw new Error('原作不存在。');
          this.openMenu('new-project');
          this.draft = { name: (book.name + ' 2').slice(0, 24), scale: book.scale, axes: core.fillPlanAxes(this.state, JSON.parse(JSON.stringify(book.axes))), rent: [...(book.rent || [])], lineLevels: { ...(book.lineLevels || {}) }, sequel: book.id };
          this.render();
          break;
        }
        case 'patch-start': {
          const next = core.startPatch(this.state, data.id, data.rework || null, !!data.sync);
          this.watching = data.id;
          this.routes = [{ menu: 'project', id: data.id }, { menu: 'assign', id: data.id }];
          this.apply(next, '补丁已开工，请安排人手。');
          break;
        }
        case 'mentor': this.apply(core.setMentor(this.state, data.id, data.mentor || null, data.ability), data.mentor ? '带教开始。' : '带教已结束。'); if (data.mentor) { this.routes.pop(); this.render(); } break;
        case 'poach': {
          const before = this.state.staff.length;
          const next = core.poach(this.state, data.id, Number(data.bid));
          this.apply(next, next.staff.length > before ? '挖角成功！' : '对方拒绝了。');
          break;
        }
        case 'patch-crew': this.apply(core.setPatchCrew(this.state, data.id, data.person, !!data.on)); break;
        case 'patch-release': this.apply(core.releasePatch(this.state, data.id), '补丁已上线。'); this.routes = [{ menu: 'book', id: data.id }]; this.render(); break;
        case 'dlc': {
          const next = core.makeDLC(this.state, data.id);
          const project = next.projects[next.projects.length - 1];
          this.watching = project.id;
          this.routes = [{ menu: 'project', id: project.id }, { menu: 'assign', id: project.id }];
          this.apply(next, '资料片已作为新项目立项，请安排人手。');
          break;
        }
        case 'assign': this.apply(core.assign(this.state, data.id, data.person, data.works)); break;
        case 'auto-assign': this.apply(core.autoAssign(this.state, data.id), '空闲的人已分到最拿手的未完成项。'); break;
        case 'template-save': this.apply(core.saveTemplate(this.state, data.id, Number(data.slot)), '已存为模板 ' + (Number(data.slot) + 1) + '。'); break;
        case 'template-apply': this.apply(core.applyTemplate(this.state, data.id, Number(data.slot)), '已套用模板 ' + (Number(data.slot) + 1) + '。'); break;
        case 'draft-template': {
          const template = core.assignTemplate(this.state, Number(data.slot));
          if (!template) throw new Error('这个模板是空的。');
          this.draft.crew = Object.fromEntries(template.people.map((person: any) => [person.id, [...template.works[person.id]]]));
          this.state.lastTemplate = Number(data.slot);
          this.setDraftWorks('', []);
          this.notify('已导入模板 ' + (Number(data.slot) + 1) + '。');
          break;
        }
        case 'draft-template-save': this.apply(core.saveTemplateWorks(this.state, Number(data.slot), this.draft.crew || {}), '已存为模板 ' + (Number(data.slot) + 1) + '。'); break;
        case 'module-build': {
          const next = core.startModuleProject(this.state, data.line, Number(data.level));
          const project = next.projects[next.projects.length - 1];
          this.watching = project.id;
          this.routes = [{ menu: 'project', id: project.id }, { menu: 'assign', id: project.id }];
          this.apply(next, '模块项目已开工，请安排人手。');
          break;
        }
        case 'license': this.apply(core.setLicense(this.state, data.line, !!data.on), data.on ? '已授权，每月底收授权费。' : '已收回授权。'); break;
        case 'raise': this.apply(core.raiseWage(this.state, data.id, data.tier)); this.closeMenu(); this.celebrate(); break;
        case 'take-job': {
          const next = core.takeJob(this.state, data.id);
          const project = next.projects[next.projects.length - 1];
          this.watching = project.id;
          this.routes = [{ menu: 'project', id: project.id }, { menu: 'assign', id: project.id }];
          this.apply(next, '委托已接下，请安排人手。');
          break;
        }
        case 'test': this.apply(core.testDemo(this.state, data.id)); break;
        case 'fix-first': this.apply(core.setFixFirst(this.state, data.id, !!data.on)); break;
        case 'promote': {
          const next = core.promote(this.state, data.id, Number(data.step));
          const gain = (next.projects.find((item: any) => item.id === data.id)?.promoLog || []).slice(-1)[0]?.gain || 0;
          this.apply(next, '推广已追加，关注 +' + content.number(gain) + ' 人。');
          break;
        }
        // Releasing is irreversible. The project-page button only opens a confirmation screen; the
        // confirming press is a separate action so a stray tap can never ship the game.
        case 'launch': this.openMenu('launch-confirm', data.id); break;
        case 'launch-cancel': this.routes.pop(); this.render(); break;
        case 'launch-final': this.apply(core.launchProject(this.state, data.id)); break;
        // Giving up works the same way: the button opens a confirmation, the second press does it.
        case 'abandon-cancel': this.routes.pop(); this.render(); break;
        case 'abandon-final': {
          const next = core.abandonProject(this.state, data.id);
          this.routes = [];
          this.watching = null;
          this.apply(next, '已放弃。');
          break;
        }
        case 'decision': this.decide(data.choice); break;
        case 'review':
          this.apply(core.resolveStudioEvent(this.state, 'continue'));
          this.routes = [];
          this.openMenu('book', data.id);
          break;
        case 'move': this.apply(core.moveOffice(this.state)); if (!this.state.event) this.closeMenu(); this.celebrate(); break;
        case 'load-slot': {
          const id = Number(data.id);
          if (id === this.slot) break;
          if (!this.slotIndex.slots.includes(id)) throw new Error('这份存档不存在。');
          const raw = platform.read(core.SAVE_SLOT_KEY(id));
          if (!raw) throw new Error('这份存档是空的，无法加载。');
          const next = core.restoreStudio(JSON.parse(raw));
          this.save();
          this.slot = id;
          this.slotIndex.active = id;
          this.writeSlotIndex();
          this.enterSlot(next, '已加载存档 ' + (this.slotIndex.slots.indexOf(id) + 1) + '，时间保持暂停。');
          break;
        }
        case 'new-slot': {
          if (this.slotIndex.slots.length >= core.SAVE_SLOT_LIMIT) throw new Error('存档已满，请先删除一个存档。');
          this.save();
          const id = this.slotIndex.nextId++;
          this.slotIndex.slots.push(id);
          this.slotIndex.active = id;
          this.slot = id;
          this.writeSlotIndex();
          this.enterSlot(core.createStudio(), '新存档已建好，先给工作室起个名字。');
          break;
        }
        case 'delete-slot': {
          const id = Number(data.id);
          if (id === this.slot) throw new Error('正在游玩的存档不能删除。');
          if (!this.slotIndex.slots.includes(id)) throw new Error('这份存档不存在。');
          try { platform.remove(core.SAVE_SLOT_KEY(id)); } catch { /* already gone */ }
          this.slotIndex.slots = this.slotIndex.slots.filter((item: number) => item !== id);
          this.writeSlotIndex();
          const at = this.routes.findIndex((route: any) => route.menu === 'slots');
          this.routes = at >= 0 ? this.routes.slice(0, at + 1) : [{ menu: 'slots' }];
          this.notify('存档已删除。');
          break;
        }
        case 'restart-confirm':
          this.enterSlot(core.createStudio(), '新的一局开始了，先给工作室起个名字。');
          break;
      }
    } catch (error) { this.notify(error.message || '本次操作未执行。'); }
  }
}

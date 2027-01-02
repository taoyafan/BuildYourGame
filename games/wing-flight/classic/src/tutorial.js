import { createFlightState, pendingLesson, resetRun, restartLesson, resumeFromReady, stepFlight, getTutorialDemoInput } from './flight-physics.js';

export function createTutorial({ state, recorder, scene3d, canvasUI, clearFlightInput, showToast }) {
  // 失败时复用真实飞行场景和物理，仅以隔离状态演示；不计成绩、不写存档、不拍进复活录像。
  let lessonDemo = null;
  const demoBanner = document.createElement('div');
  demoBanner.id = 'lesson-demo-banner';
  demoBanner.className = 'lesson-demo-banner hidden';
  const demoLabel = document.createElement('strong');
  demoLabel.textContent = '动作演示 · 看它怎么飞';
  const demoSkip = document.createElement('button');
  demoSkip.type = 'button';
  demoSkip.textContent = '再试一次';
  const demoShare = document.createElement('button');
  demoShare.type = 'button';
  demoShare.textContent = '晒纪录';
  demoBanner.append(demoLabel, demoShare, demoSkip);
  document.body.appendChild(demoBanner);

  function finishLessonDemo() {
    if (!lessonDemo) return;
    const lesson = lessonDemo.lesson;
    lessonDemo = null;
    demoBanner.classList.add('hidden');
    demoShare.onclick = null;
    repeatLesson(lesson);
  }

  function repeatLesson(lesson) {
    clearFlightInput();
    restartLesson(state, lesson);
    scene3d.rebuildCourseMeshes(state.course);
    recorder.start();
    showToast('你来试试，练习不限次数', 1.8);
  }
  demoSkip.onclick = finishLessonDemo;

  function startLessonDemo(lesson, showRecord) {
    clearFlightInput();
    const clip = showRecord ? recorder.stop() : recorder.discard();
    demoShare.hidden = !showRecord;
    demoShare.onclick = showRecord ? () => {
      if (!lessonDemo) return;
      lessonDemo = null;
      demoBanner.classList.add('hidden');
      demoShare.onclick = null;
      showRecord(clip);
    } : null;
    const example = createFlightState();
    resetRun(example, false, state.course.runSeed);
    example.demonstrating = true;
    const target = example.course.rings.find(r => r.id === lesson.id);
    if (!target) {
      restartLesson(state, lesson);
      scene3d.rebuildCourseMeshes(state.course);
      recorder.start();
      return;
    }
    restartLesson(example, target);
    lessonDemo = { lesson, example, target, lead: .38, clock: 0, carry: 0, hold: 0, done: false };
    demoLabel.textContent = '动作演示 · 看它怎么飞';
    demoBanner.classList.remove('hidden');
    scene3d.rebuildCourseMeshes(example.course);
  }

  function drawLessonDemo(now, dt) {
    const d = lessonDemo;
    if (!d) return;
    if (d.lead > 0) {
      d.lead -= dt;
      if (d.lead <= 0) resumeFromReady(d.example);
    } else if (d.done) {
      d.hold += dt;
      if (d.hold >= .65) { finishLessonDemo(); return; }
    } else {
      d.carry += dt;
      while (d.carry >= 1/60 && !d.done) {
        d.carry -= 1/60;
        d.clock += 1000/60;
        const controls = getTutorialDemoInput(d.target.tutorial, d.clock);
        d.example.leftTarget = controls.left;
        d.example.rightTarget = controls.right;
        stepFlight(d.example, 1/60, {
          onCourseExtended: () => scene3d.rebuildCourseMeshes(d.example.course),
          onRing: ring => {
            if (ring.id !== d.target.id) return;
            d.done = true;
            scene3d.triggerRingBurst(ring.x, ring.y, ring.z, ring.r, false);
            demoLabel.textContent = '成功穿环 · 轮到你啦';
          },
          onCrash: () => { d.done = true; },
        });
        if (d.clock > 9000) d.done = true;
      }
    }
    scene3d.updateVisuals(d.example, dt);
    canvasUI.render(d.example, {left:true,right:true}, '', now, d.target.tutorial);
  }

  function mode() {
    return state.phase === 'flying' ? (pendingLesson(state)?.tutorial ?? '') : '';
  }

  return {
    mode,
    start: startLessonDemo,
    repeat: repeatLesson,
    draw(now, dt) {
      if (!lessonDemo) return false;
      drawLessonDemo(now, dt);
      return true;
    },
    onPass() {
      showToast('反向轻拉回正，低了就一起扇', 2.6);
    },
  };
}

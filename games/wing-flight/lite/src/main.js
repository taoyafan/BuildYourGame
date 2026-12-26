import { startGame } from '../../shared/src/game.js';
import game from '../game.json';
import music from '../assets/audio/flight.mp3';
import { theme } from './theme.js';
import { createCanvasUI } from './canvas-ui.js';
import { createControls } from './controls.js';
import * as flight from './flight-physics.js';

startGame({
  game, flight, createControls, createCanvasUI, theme, music,
  bars: 16,
  copy: {
    resume: '横滑压翼，反向滑动摆平',
    revive: dist => ({
      title: '单手飞了' + dist + '米，差一点！',
      content: '单手穿环飞到 ' + dist + ' 米，下一次能飞到家吗？ #' + game.title,
    }),
    comment: dist => '单手飞到 ' + dist + ' 米，拇指拐弯还是慢了一步！',
    record: (badge, dist, rings) => '《' + game.title + '》' + badge + ' 单手飞了 ' + dist +
      ' 米，穿过 ' + rings + ' 个环，你能超过我吗？',
  },
});

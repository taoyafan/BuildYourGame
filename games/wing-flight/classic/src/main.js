import { startGame } from '../../shared/src/game.js';
import game from '../game.json';
import music from '../assets/audio/flight.mp3';
import { theme } from './sakura.js';
import { createCanvasUI } from './canvas-ui.js';
import { createControls } from './controls.js';
import * as flight from './flight-physics.js';
import { createTutorial } from './tutorial.js';

startGame({
  game, flight, createControls, createCanvasUI, theme, music,
  bars: 24,
  lessons: ['climb', 'glide'],
  createTutorial,
  copy: {
    resume: '稳住双翅，穿过金环！',
    revive: dist => ({
      title: '飞了' + dist + '米两只手打架翻车了😭',
      content: '我要飞着下班！结果左手控左翅右手控右翅，看着超简单飞了' +
        dist + 'm直接一头栽下去了🫠 你们能飞多远？ #我要飞着下班 #小红书小游戏 #打工人摸鱼',
    }),
    comment: dist => '《我要飞着下班》飞了' + dist + 'm又坠机了！左右手完全不听使唤，有没有大佬教教怎么稳住😭',
    record: (badge, dist, rings) => '《我要飞着下班》' + badge + ' 一口气飞出 ' + dist +
      'm、连钻 ' + rings + ' 个金环！左手控左翅右手控右翅，谁来破我纪录？ #我要飞着下班 #小红书小游戏',
  },
});

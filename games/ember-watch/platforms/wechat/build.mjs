import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = path.join(root, 'dist/wechat');
const version = (await fs.readFile(path.join(root, 'VERSION'), 'utf8')).trim();
const html = await fs.readFile(path.join(root,'index.html'), 'utf8');
const body = html.match(/<body>([\s\S]*?)<\/body>/i)[1].replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace('<span id="settings-version"></span>', '<span id="settings-version">' + version + '</span>');
const options = { absWorkingDir:root, bundle:true, minify:true, format:'iife', target:'es2017', legalComments:'none' };
await fs.mkdir(path.join(out,'assets/share'), { recursive:true });
await fs.copyFile(path.join(root,'assets/items.png'),path.join(out,'assets/items.png'));
for (const name of ['wolf.jpg', 'camp.jpg']) {
  const file = path.join('assets/share', name);
  await fs.copyFile(path.join(root, file), path.join(out, file));
}
await build({ ...options, entryPoints:['platforms/wechat/runtime.js'], outfile:path.join(out,'runtime.js'),
  plugins:[{ name:'game-markup', setup(b) {
    b.onResolve({ filter:/^ember:document$/ }, () => ({ path:'document', namespace:'ember' }));
    b.onLoad({ filter:/.*/, namespace:'ember' }, () => ({ contents:'<!doctype html><html><head></head><body>'+body+'</body></html>',loader:'text' }));
  } }],
});
const wechatAdapter = path.join(root, 'platforms/wechat/adapter.js');
await build({ ...options, entryPoints:['src/main.js'], outfile:path.join(out,'game-core.js'),
  plugins:[{ name:'wechat-platform-adapter', setup(b) {
    b.onResolve({ filter:/^\.\/platform\.js$/ }, () => ({ path: wechatAdapter }));
  } }],
  define:{ performance:'GameGlobal.emberRuntime.clock', requestAnimationFrame:'GameGlobal.emberRuntime.frame',
    window:'GameGlobal.emberRuntime.window', document:'GameGlobal.emberRuntime.document',
    localStorage:'GameGlobal.emberRuntime.localStorage', navigator:'GameGlobal.emberRuntime.navigator',
    'globalThis.__EMBER_DEV__':'false' },
});
await fs.writeFile(path.join(out,'game.js'), "require('./runtime.js');\nrequire('./game-core.js');\n");
// Keep phones portrait and let iPad follow the actual window orientation.
await fs.writeFile(path.join(out,'game.json'), JSON.stringify({deviceOrientation:'portrait', resizable:true}, null, 2));
await fs.writeFile(path.join(out,'project.config.json'), JSON.stringify({
  projectname:'ember-watch', description:'微光守望 '+version, compileType:'game',
  appid:process.env.WECHAT_APP_ID || 'touristappid', setting:{es6:false, minified:true},
}, null, 2));
console.log('微信小游戏工程 ' + out + ' · ' + version);

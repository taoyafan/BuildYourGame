// Shared transparent orthographic atlas. The vector art remains available while loading.
const atlasIds=[
  'torch_thrower','frost_hunter','arbalest','collector','drummer',
  'crow_scout','spike_barricade','flame_gate','snare_traps','frost_pool',
  'magnet','hook','spear','blast','lance',
  'knockback','triple_volley','rapid_pierce','sharp_spear','swift_throw',
  'spear_pouch','torch_haste','torch_radius','campfire_heal','war_rally',
  'watchtower','wagon','tent',
];
let atlas;
export function loadItemArt(refresh) {
  if(typeof window==='undefined') return;
  const image=window.emberHost?.createImage?.() || (typeof Image==='function' ? new Image() : null);
  if(!image) return;
  image.onload=()=>{atlas=image;refresh();};
  image.src='assets/items.png';
}

// Draw in native icon coordinates: 80 × 64 for items, 40 × 40 for coins.
export function itemKind(id) {
  if (['spear','blast','lance'].includes(id)) return '武器';
  if (['hook','magnet'].includes(id)) return '副具';
  if (['spike_barricade','knockback','frost_pool','triple_volley','flame_gate','snare_traps'].includes(id)) return '蓝图';
  if (['torch_radius','torch_haste','rapid_pierce','swift_throw','spear_pouch','campfire_heal','sharp_spear','war_rally'].includes(id)) return '营地';
  return '同伴';
}

export function drawCoin(ctx) {
  ctx.beginPath(); ctx.arc(20, 20, 17, 0, Math.PI * 2); ctx.fillStyle = '#e2b458'; ctx.fill();
  ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffe7a6'; ctx.stroke();
  ctx.beginPath(); ctx.arc(20, 20, 12, 0, Math.PI * 2); ctx.strokeStyle = '#9b6f26'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff0bd';
  ctx.beginPath(); ctx.moveTo(20, 10); ctx.lineTo(28, 20); ctx.lineTo(20, 30); ctx.lineTo(12, 20); ctx.closePath(); ctx.fill();
}

export function drawItemIcon(ctx, id, category = itemKind(id)) {
  const cell=atlasIds.indexOf(id);
  if(atlas && cell>=0 && category!=='空' && category!=='锁'){
    ctx.drawImage(atlas,cell%5*160,Math.floor(cell/5)*128,160,128,0,0,80,64);
    return;
  }
  const polygon=(points,color)=>{
    ctx.fillStyle=color; ctx.beginPath(); ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath(); ctx.fill();
  };
  const line=(points,color,width)=>{
    ctx.beginPath(); ctx.strokeStyle=color; ctx.lineWidth=width;
    ctx.lineCap='round'; ctx.lineJoin='round'; ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  };
  if (id === 'gift') {
    ctx.fillStyle='#d74c39'; ctx.fillRect(15,26,50,32);
    ctx.fillStyle='#ff7960'; ctx.fillRect(12,17,56,12);
    ctx.fillStyle='#ffdc79'; ctx.fillRect(35,17,10,41);
    line([[39,16],[29,5],[22,6],[20,12],[29,17],[51,17],[60,12],[58,6],[51,5],[41,16]],'#ffdc79',5);
  } else if (id === 'trophy') {
    line([[26,16],[13,16],[18,30],[32,36]],'#e8ad54',4);
    line([[54,16],[67,16],[62,30],[48,36]],'#e8ad54',4);
    polygon([[23,10],[57,10],[54,29],[43,41],[43,50],[55,54],[55,57],[25,57],[25,54],[37,50],[37,41],[26,29]],'#e9b95f');
    polygon([[23,10],[40,10],[40,40],[26,29]],'#ffe5a4');
    polygon([[40,15],[46,23],[40,32],[34,23]],'#875127');
  } else if(id==='music'){
    polygon([[27,14],[59,7],[59,17],[27,24]],'#ffd98c');
    for(const [x,y] of [[28,46],[58,39]]){
      line([[x,y],[x,y-30]],'#ffd98c',4);
      ctx.beginPath();ctx.arc(x-6,y,8,0,Math.PI*2);ctx.fillStyle='#ffe5b1';ctx.fill();
    }
  } else if (id === 'sound') {
    polygon([[11,23],[23,23],[39,10],[39,54],[23,41],[11,41]],'#ffdc93');
    ctx.strokeStyle='#ffe5ae'; ctx.lineCap='round'; ctx.lineWidth=5;
    for (const r of [15,26]) {
      ctx.beginPath(); ctx.arc(39,32,r,-.78,.78); ctx.stroke();
    }
  } else if (id === 'haptic') {
    line([[24,9],[56,9],[56,55],[24,55],[24,9]],'#97e6ea',4);
    line([[37,47],[43,47]],'#97e6ea',4);
    for (const x of [12,68]) line([[x,18],[x-4,25],[x+4,36],[x,45]],'#86c2e5',4);
  } else if (id === 'settings') {
    ctx.save();
    ctx.translate(40,32);
    ctx.fillStyle = '#b6d7dc';
    for (let i=0; i<8; i++) { ctx.rotate(Math.PI/4); ctx.fillRect(-4,-27,8,9); }
    ctx.strokeStyle = '#b6d7dc'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0,0,15,0,Math.PI*2); ctx.stroke();
    ctx.restore();
  } else if (id === 'share') {
    polygon([[6,29],[72,5],[55,60],[36,43],[25,54],[25,38]],'#99cfcf');
    polygon([[6,29],[72,5],[25,38]],'#e1fff4');
    polygon([[25,38],[72,5],[33,41],[25,54]],'#468e9d');
    polygon([[33,41],[72,5],[55,60]],'#b9ede4');
  } else if (id === 'poster') {
    ctx.fillStyle='#d4f6ff'; ctx.fillRect(8,6,64,52);
    ctx.fillStyle='#276088'; ctx.fillRect(13,11,54,40);
    ctx.fillStyle='#ffd378'; ctx.beginPath(); ctx.arc(52,22,7,0,Math.PI*2); ctx.fill();
    polygon([[13,44],[30,22],[50,51],[13,51]],'#90d9ef');
    polygon([[31,51],[53,32],[67,46],[67,51]],'#f0fbff');
  } else if (id === 'note') {
    polygon([[14,7],[58,7],[58,56],[14,56]],'#ffe4ab');
    for(const y of [18,28,38]) line([[23,y],[y===18?47:35,y]],'#905324',4);
    polygon([[39,52],[43,41],[65,16],[73,23],[50,48]],'#e8a341');
  } else if (id === 'comment') {
    polygon([[8,9],[70,9],[70,47],[40,47],[22,59],[25,47],[8,47]],'#b6e9ec');
    for(const x of [24,39,54]) {ctx.fillStyle='#265159';ctx.fillRect(x-3,26,6,6);}
  } else if (category==='金币') {
    ctx.beginPath(); ctx.arc(40,32,22,0,Math.PI*2); ctx.fillStyle='#e2b458'; ctx.fill();
    ctx.lineWidth=3; ctx.strokeStyle='#ffe7a6'; ctx.stroke();
    ctx.beginPath(); ctx.arc(40,32,16,0,Math.PI*2); ctx.strokeStyle='#9b6f26'; ctx.lineWidth=2; ctx.stroke();
    polygon([[40,19],[50,32],[40,45],[30,32]],'#fff0bd');
    polygon([[40,24],[45,32],[40,40],[35,32]],'#c98d32');
  } else if (category==='锁') {
    ctx.strokeStyle='#7a8b8b'; ctx.lineWidth=4; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(40,26,9,Math.PI,0); ctx.stroke();
    polygon([[27,26],[53,26],[53,48],[27,48]],'#546466');
    ctx.strokeStyle='#7a8b8b'; ctx.lineWidth=2; ctx.strokeRect(27,26,26,22);
    ctx.beginPath(); ctx.arc(40,36,3,0,Math.PI*2); ctx.fillStyle='#232e30'; ctx.fill();
  } else if (category==='空') {
    ctx.strokeStyle='#6d817d'; ctx.lineWidth=3; ctx.lineCap='round';
    if (id==='allies') {
      ctx.beginPath(); ctx.arc(40,23,7,0,Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.arc(40,46,13,Math.PI,0); ctx.stroke();
    } else {
      ctx.strokeRect(26,18,28,28);
      line([[33,32],[47,32]],'#6d817d',3);
      line([[40,25],[40,39]],'#6d817d',3);
    }
  } else if (category==='武器') {
    line([[15,55],[53,17]],'#b8824c',5.5);
    if (id === 'blast') {
      ctx.beginPath(); ctx.arc(54,18,15,0,Math.PI*2); ctx.fillStyle='rgba(255,126,52,0.34)'; ctx.fill();
      polygon([[38,28],[48,11],[69,5],[61,25],[46,34]],'#ff9a4d');
      polygon([[46,23],[54,13],[64,9],[58,21]],'#fff0b8');
    } else if (id === 'lance') {
      // 贯甲矛：宽护手 + 银蓝破甲长棱尖
      polygon([[36,34],[47,12],[72,4],[60,26],[46,38]],'#9ce0ff');
      line([[44,25],[67,7]],'#ffffff',2.5);
      line([[32,26],[49,43]],'#e5c687',5);
    } else {
      polygon([[41,32],[49,13],[68,4],[59,26],[50,31]],'#ffe6b0');
    }
    line([[38,28],[51,40]],'#f2cc80',3.5);
  } else if (category==='同伴') {
    // 贴合局内 3D 造型的同伴图标（披风 + 对应手持装备）
    if (id === 'crow_scout') {
      polygon([[10,33],[30,15],[48,18],[69,13],[54,31],[64,45],[42,39],[23,51],[27,36]],'#4ad8c4');
      polygon([[44,19],[56,17],[48,26]],'#182730');
      ctx.beginPath(); ctx.arc(46,22,2.5,0,Math.PI*2); ctx.fillStyle='#ffe28a'; ctx.fill();
      polygon([[24,48],[33,41],[37,52],[29,56]],'#ffbe55');
    } else {
      const cloak={torch_thrower:'#9e4c28',frost_hunter:'#2f6394',arbalest:'#34634f',collector:'#9e7434',drummer:'#8f3b54'}[id] || '#5a6b73';
      const trim={torch_thrower:'#ffb35c',frost_hunter:'#8ee8ff',arbalest:'#a6e0c2',collector:'#ffd470',drummer:'#ff9eb2'}[id] || '#d5d8ab';
      polygon([[16,58],[24,36],[46,36],[54,58]],cloak);
      ctx.beginPath(); ctx.arc(35,23,11,0,Math.PI*2); ctx.fillStyle=cloak; ctx.fill();
      polygon([[26,21],[44,21],[41,29],[29,29]],'#1a262c');
      line([[31,24],[39,24]],trim,2.8);
      line([[23,36],[47,36]],trim,3.5);
      // 右手专属武器/道具
      if (id === 'torch_thrower') {
        line([[55,48],[61,24]],'#8c5a32',4.5);
        polygon([[54,25],[62,9],[69,24],[62,28]],'#ff8f36');
        polygon([[58,24],[62,14],[65,24]],'#fff0a8');
      } else if (id === 'frost_hunter') {
        line([[58,54],[62,14]],'#6bc8f0',3.5);
        polygon([[56,20],[62,7],[68,20]],'#d6f8ff');
      } else if (id === 'arbalest') {
        line([[48,38],[70,30]],'#a67c52',4.5);
        line([[54,22],[66,42]],'#d8e8e2',3.5);
      } else if (id === 'collector') {
        polygon([[52,42],[61,26],[70,42],[61,52]],'#ffb84d');
        polygon([[56,41],[61,32],[66,41],[61,47]],'#fff0b5');
      } else if (id === 'drummer') {
        ctx.fillStyle='#b86b42'; ctx.fillRect(50,34,20,16);
        ctx.strokeStyle='#ffe2a8'; ctx.lineWidth=2; ctx.strokeRect(50,34,20,16);
        line([[48,26],[59,34]],'#ffe8b8',2.5);
        line([[72,26],[61,34]],'#ffe8b8',2.5);
      }
    }
  } else if (category==='蓝图') {
    // 统一蓝图风格：深蓝制图网格底 + 对应局内 3D 造型线稿
    ctx.fillStyle='rgba(20,56,78,0.88)'; ctx.fillRect(10,8,60,48);
    ctx.strokeStyle='rgba(124,218,255,0.22)'; ctx.lineWidth=1;
    for (let x=20;x<70;x+=10) { ctx.beginPath(); ctx.moveTo(x,8); ctx.lineTo(x,56); ctx.stroke(); }
    for (let y=18;y<56;y+=10) { ctx.beginPath(); ctx.moveTo(10,y); ctx.lineTo(70,y); ctx.stroke(); }
    ctx.strokeStyle='#8ce3ff'; ctx.lineWidth=2; ctx.strokeRect(10,8,60,48);
    if (id==='spike_barricade') {
      // 3D 交叉尖刺木拒马造型
      line([[18,48],[30,18]],'#fff0c8',3.5);
      line([[30,48],[18,22]],'#d4efff',3);
      line([[38,48],[48,18]],'#fff0c8',3.5);
      line([[48,48],[38,22]],'#d4efff',3);
      line([[56,48],[64,18]],'#fff0c8',3.5);
      line([[15,36],[65,36]],'#ffd584',3.5);
    } else if (id==='frost_pool') {
      // 3D 雪道冰霜水池造型
      ctx.beginPath(); ctx.ellipse(40,33,22,12,0,0,Math.PI*2); ctx.fillStyle='rgba(128,232,255,0.38)'; ctx.fill();
      ctx.strokeStyle='#b8f6ff'; ctx.lineWidth=2.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(40,33,12,6,0,0,Math.PI*2); ctx.strokeStyle='#ffffff'; ctx.lineWidth=1.8; ctx.stroke();
      line([[34,33],[46,33]],'#ffffff',1.8); line([[40,28],[40,38]],'#ffffff',1.8);
    } else if (id==='triple_volley') {
      // 扇形三连标枪线稿
      line([[20,46],[34,18]],'#ffe59e',2.8);
      line([[34,48],[46,15]],'#ffffff',3.4);
      line([[48,46],[60,18]],'#ffe59e',2.8);
      polygon([[42,20],[46,12],[50,20]],'#ffffff');
    } else if (id==='flame_gate') {
      line([[20,48],[20,18],[60,18],[60,48]],'#ffb366',4);
      polygon([[32,46],[40,22],[48,46]],'rgba(255,146,64,0.75)');
    } else if (id==='snare_traps') {
      ctx.beginPath(); ctx.ellipse(40,36,20,10,0,0,Math.PI*2); ctx.strokeStyle='#e8f4ff'; ctx.lineWidth=3; ctx.stroke();
      line([[26,30],[32,36],[40,28],[48,36],[54,30]],'#ffd480',2.5);
    } else {
      // 震退：矛尖命中 + 向外震退波纹弧
      line([[16,44],[36,26]],'#ffe49e',3.5);
      ctx.strokeStyle='#a8f0ff'; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(38,28,10,-0.7,1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(38,28,17,-0.7,1.1); ctx.stroke();
      ctx.beginPath(); ctx.arc(38,28,24,-0.6,1.0); ctx.stroke();
    }
  } else if (category==='营地') {
    if (id === 'torch_radius' || id === 'torch_haste') {
      line([[26,52],[40,26]],'#9c6438',5);
      polygon([[32,27],[41,8],[50,27],[41,31]],'#ff8f36');
      polygon([[36,25],[41,14],[46,25]],'#fff0a8');
      if (id === 'torch_radius') {
        ctx.beginPath(); ctx.arc(41,22,20,0,Math.PI*2); ctx.strokeStyle='rgba(255,180,96,0.75)'; ctx.lineWidth=2; ctx.stroke();
      } else {
        line([[52,18],[66,18]],'#ffd88a',2.5); line([[54,28],[68,28]],'#ffd88a',2.5);
      }
    } else if (id === 'rapid_pierce') {
      polygon([[44,8],[26,34],[40,34],[32,56],[56,28],[42,28]],'#ffe27a');
    } else if (id === 'swift_throw') {
      line([[16,46],[58,18]],'#ffe5ad',4);
      line([[16,24],[34,24]],'#8ee8ff',2.5); line([[12,34],[30,34]],'#8ee8ff',2.5);
    } else if (id === 'spear_pouch') {
      polygon([[28,24],[52,24],[46,54],[34,54]],'#9e6b3f');
      line([[34,24],[30,10]],'#ffe6b0',3); line([[40,24],[40,8]],'#ffe6b0',3); line([[46,24],[50,10]],'#ffe6b0',3);
    } else if (id === 'campfire_heal') {
      polygon([[40,52],[22,34],[22,24],[31,18],[40,26],[49,18],[58,24],[58,34]],'#ff5e6c');
    } else if (id === 'sharp_spear') {
      line([[18,52],[56,14]],'#ffe39c',4.5);
      polygon([[44,24],[54,9],[66,8],[60,22]],'#fff6d1');
      line([[22,22],[34,22]],'#ffad42',2.5); line([[28,16],[28,28]],'#ffad42',2.5);
    } else if (id === 'war_rally') {
      line([[26,54],[26,12]],'#e6c88a',4);
      polygon([[28,14],[60,22],[28,34]],'#ff7b47');
      line([[36,24],[48,24]],'#fff0b8',2.5);
    }
  } else if (id==='hook') {
    line([[29,10],[48,23],[48,40],[40,49],[28,50],[20,42],[22,30]],'#9ef5d8',5.5);
    polygon([[17,34],[22,20],[29,33]],'#ffe094');
  } else {
    line([[24,14],[24,40],[30,48],[44,50],[54,42],[56,15]],'#8ef0d4',9);
    line([[24,14],[24,24]],'#ff8f6b',9); line([[56,15],[56,25]],'#7ec5ff',9);
  }
}

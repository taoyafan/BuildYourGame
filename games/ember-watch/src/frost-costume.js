import { TAU, along, mix, tube } from './soft-mesh.js';

// The face looks towards -Z. Keep the silver edge wide enough to survive icon scale.
const cobalt=0x304bc2, navy=0x192970, silver=0xe4ebfd, boot=0x242344, scarf=0x82d9ff;
export const charmAt=[-.26,.39,.83];

export function frostHood({sheet}) {
  // Sections from the inner lining over the pointed brow and along the swept hood.
  // z, centre height, half width, half height, peak, sideways offset, bend
  const sections=[
    [.02,.29,.01,.01,0,0,0],[-.11,.28,.33,.265,.02,0,0],
    [-.295,.245,.34,.285,.03,0,0],[-.335,.245,.35,.29,.035,0,0],
    [-.35,.25,.361,.30,.04,0,0],[-.355,.25,.402,.36,.056,0,0],
    [-.33,.25,.412,.37,.06,0,0],[-.30,.26,.418,.39,.06,0,0],
    [-.17,.315,.424,.427,.066,0,0],[0,.37,.425,.425,.062,0,0],
    [.16,.394,.4,.401,.046,-.005,0],[.29,.44,.325,.35,.029,-.02,0],
    [.39,.54,.22,.245,.01,-.04,.1],[.51,.605,.16,.149,0,-.07,.15],
    [.64,.585,.12,.095,0,-.15,.34],[.75,.516,.075,.065,0,-.21,.59],
    [.81,.45,.04,.036,0,-.245,.88],[charmAt[2],charmAt[1],.018,.014,0,charmAt[0],1.3],
  ];
  const row=v=>Math.round(v*(sections.length-1));
  sheet(28,sections.length-1,(u,v)=>{
    const j=row(v),[z,y,w,h,peak,x,bend]=sections[j], a=u*TAU;
    const side=Math.sin(a),top=Math.cos(a),k=Math.abs(side);
    const rise=h*top+peak*(1-3.5*k)*Math.max(0,top);
    const cut=j<2?0:j<=7?1:j===8?.55:0;
    return [x+w*side,y+rise*Math.cos(bend),z+rise*Math.sin(bend)+cut*(.19*k*k+.14*Math.max(0,-top))];
  },(u,v)=>{
    const j=row(v);
    if(j<4) return [0x101433,.68];
    if(j<=6) return [silver,j===4?.74:1.08];
    return [cobalt,.89+.16*Math.cos(u*TAU)+.055*Math.cos(u*TAU*5)];
  });
}

function mantle({sheet},upper) {
  // A falling point on the left and a shorter overlapping shoulder piece on the right.
  const rows=[[-.18,.69],[-.028,.91],[0,.975],[.016,1],[.053,1],[.062,1],[.17,1],[.39,1],[.63,1],[.84,1],[1,1]];
  const row=v=>Math.round(v*(rows.length-1));
  sheet(36,rows.length-1,(u,v)=>{
    const a=u*TAU,x=Math.cos(a),z=Math.sin(a),[p,inset]=rows[row(v)];
    const t=Math.abs(p),slope=upper?x:-x;
    const hem=(upper?.84:.555)-.173*slope-.182*Math.abs(x)**4+.012*Math.sin(3*a);
    const y=hem+(1.24-hem)*t;
    const fold=.015*(1-t)*Math.cos(a*6+.6);
    const r=((upper?.296:.256)+(1.24-y)*.407+fold)*inset;
    return [r*x,y,r*z*.83+.035];
  },(u,v)=>{
    const j=row(v);
    if(j<2) return [navy,.43];
    if(j<5) return [silver,j===2?.86:1.22];
    return [upper?cobalt:0x243995,(1-.32*v)*(1+.09*Math.cos(u*TAU*6+.6))];
  });
}

function wrap({limb,sheet}) {
  for(const [height,radius,phase] of [[1.175,.264,0],[1.29,.288,2.35]]){
    sheet(28,10,(u,v)=>{
      const a=u*TAU,b=v*TAU,front=Math.max(0,-Math.sin(a));
      const r=radius+.069*Math.cos(b)+.017*front+.009*Math.sin(3*a+phase);
      return [r*Math.cos(a),height+.092*Math.sin(b)+.022*Math.sin(2*a+phase)-.026*front,-.031+r*Math.sin(a)];
    },(u,v)=>[scarf,.88+.17*Math.sin(v*TAU)+.05*Math.sin(u*TAU*3+phase)]);
  }
  // The tails clear the quiver and separate in the wind.
  for(const s of [-1,1]){
    // Front lapels follow the diagonal opening and keep the long blue silhouette.
    const end=s<0?.414:.343;
    limb([[s*.062,1.19,-.288,.07,.03],[s*.084,.91,-.356,.078,.032],
      [s*.11,.61,-.445,.085,.024],[s*.138,end,-.462,.089,.023],[s*.14,end-.03,-.46,.075,.006]],
      8,10,()=>[scarf,s<0?.84:1],{across:[1,-.32*s,.18*s]});
    const tail=s<0?.2:.08;
    limb([[-.106,1.26,.207,.08,.04],[-.125+s*.07,1.1,.36,.09,.036],
      [-.17+s*.09,.84,.478,.094,.03],[-.22+s*.11,.63,.576,.099,.03],
      [-.24+s*.13,.28+tail,.657,.1,.022],[-.25+s*.13,.25+tail,.669,.09,.004]],
      8,12,()=>[scarf,s<0?.91:1.06],{across:[1,.12,0],wind:(u,v)=>v*v});
  }
}

function quiver({hard,limb}) {
  const band=(t,w,h)=>[.018+.343*t,.584+.771*t,.444-.132*t,w,h];
  limb([band(-.015,.138,.008),band(.04,.17,.04),band(.41,.175,.058),band(.54,.167,.048)],
    10,6,()=>[0x413350,.95],{across:[1,-.45,0]});
  for(let i=-1;i<=1;i++){
    const at=(t,r)=>{
      const [x,y,z]=band(t);
      return [x+i*(.095+.022*t),y-i*.048,z,r];
    };
    hard(tube([at(.19,.023),at(.84,.029)],6),(a,b)=>mix([0x765043,0x463544],a,b));
    hard(tube([at(.82,.035),at(.935,.073),at(1.23,.002)],5),(a,b)=>mix([0x39bbec,0xaff9ff,0x72dafe,0xdafaff],a,b));
  }
  for(const t of [.08,.49]){
    limb([band(t,.161,.045),band(t+.01,.176,.058),band(t+.08,.176,.058),band(t+.09,.161,.045)],
      10,4,()=>[silver,.84],{across:[1,-.45,0]});
  }
}

export function frostCostume(clay) {
  const {blob,limb,sheet}=clay;
  for(const s of [-1,1]){
    const x=.185*s,z=.094*s;
    limb([[x,.075,z,.094],[x,.22,z,.114],[s*.135,.39,z,.124],[s*.1,.74,0,.11]],10,6,()=>[boot,1]);
    blob([x,.087,z-.049],[.125,.098,.172],boot,10,6);
    blob([x,.216,z],[.123,.052,.123],0x38396c,10,5);
  }
  sheet(24,6,(u,v)=>{
    const a=u*TAU,r=along([[0,.26],[.16,.35],[.5,.33],[1,.25]],v);
    return [r*Math.cos(a),.345+.73*v+.03*Math.sin(3*a),r*.86*Math.sin(a)];
  },(u,v)=>[navy,.72+.12*Math.cos(5*u*TAU)]);
  mantle(clay,false);
  mantle(clay,true);
  // The off hand rests under the longer side of the mantle.
  limb([[-.19,.935,0,.087],[-.24,.714,-.055,.093],[-.242,.61,-.12,.078]],10,5,()=>[cobalt,1]);
  blob([-.24,.57,-.14],[.083,.099,.09],boot,10,6);
  wrap(clay);
  quiver(clay);
}

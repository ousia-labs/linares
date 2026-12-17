// Original drawings in a 100 × 100 square. Each piece has a continuous outer
// contour, a few turning lines and, where needed, a carved detail.
const shapes = {
  p: {
    body: 'M22 88 Q19 84 25 78 Q23 73 32 70 Q41 59 40 49 C32 48 32 43 39 42 C28 31 35 14 49 14 C65 13 73 31 61 42 Q72 45 60 49 Q59 61 69 70 Q77 73 75 78 Q81 85 77 88 Q49 91 22 88Z',
    cuts: 'M39 42 Q50 47 61 42 M39 49 Q48 51 59 49 M28 72 Q49 75 67 70 M23 79 Q49 82 75 78',
    light: 'M39 30 Q40 21 49 20 M36 67 Q42 60 43 54 M26 84 Q31 82 38 84',
    shade: 'M54 15 C67 26 60 42 46 43 Q64 48 67 31 Q66 19 54 15 M53 50 L61 49 L72 70 L58 70Z'
  },
  r: {
    body:'M14 89 L14 81 L20 77 L20 70 L26 68 Q31 54 29 38 L20 33 L18 11 L32 11 L33 21 L43 21 L43 11 L57 10 L57 21 L67 21 L68 11 L82 10 L80 33 L71 38 Q69 54 74 68 L80 70 L80 77 L86 81 L86 89 Q52 91 14 89Z',
    cuts:'M21 32 Q45 34 79 32 M29 38 L71 38 M26 68 L74 68 M20 77 L80 77 M15 82 L53 82',
    light:'M24 28 L47 28 M35 43 L33 63 M26 73 L48 73 M20 85 L35 85',
    shade:'M68 13 L80 10 L78 32 L69 38 L74 68 L79 70 L79 77 L86 81 L86 89 L62 89 L59 77 L61 68 L57 38 L62 32 L65 22Z'
  },
  n: {
    body:'M13 89 Q11 83 18 78 L19 73 L25 70 C29 59 48 51 46 37 Q42 45 31 47 L21 56 Q14 58 9 50 L11 44 L24 27 L25 23 L33 17 L32 5 L44 13 L53 6 L54 15 Q70 17 81 39 Q89 53 84 72 L80 77 Q88 82 86 89 Q51 91 13 89Z',
    cuts:'M18 77 Q57 80 80 77 M25 70 Q50 73 84 71 M52 16 Q78 31 74 68 M31 46 Q40 43 42 34 M56 34 C62 53 40 59 40 70 M13 50 L21 48',
    light:'M17 43 L27 30 M33 23 L39 19 M60 25 Q70 36 70 49 M31 65 Q38 58 46 54 M20 84 L42 84',
    shade:'M52 15 Q86 33 73 70 L87 72 L90 35 L67 16Z M56 33 Q68 44 59 58 L52 70 L36 70 Q58 51 56 33 M62 80 L79 79 L88 89 L64 89Z',
    detail:'M28 29 Q31 23 38 25 Q36 32 28 29Z M15 46 Q16 41 20 42 Q19 46 15 46Z M61 23 L74 26 L71 29 M67 31 L80 35 L78 38 M74 41 L86 45 L84 48 M76 52 L86 56 L85 59'
  },
  b: {
    body:'M10 87 Q13 79 24 77 L20 73 L24 68 Q36 63 39 52 Q28 49 33 44 C20 32 36 21 45 14 C39 3 60 0 55 14 L63 21 L48 37 L53 40 L67 26 Q78 38 67 44 Q73 50 61 52 Q65 64 76 68 L80 73 L76 77 Q87 79 90 87 Q76 94 50 85 Q22 94 10 87Z',
    cuts:'M45 14 L55 14 M33 44 Q48 47 67 44 M39 52 Q50 54 61 52 M24 68 Q51 72 76 68 M24 77 Q47 81 76 77 M50 85 Q44 83 38 84',
    light:'M34 36 Q34 29 44 21 M35 65 L42 57 M27 73 L48 74 M17 85 L32 82',
    shade:'M58 25 L66 24 L75 40 L59 46 L55 48 L66 66 L56 68 L51 51 L50 44 L59 35Z M56 79 L77 77 L91 86 L65 90Z'
  },
  q: {
    body:'M13 89 Q12 82 19 78 Q16 73 23 70 Q33 66 33 52 L25 48 L13 29 C0 28 6 13 15 18 Q22 22 18 27 L35 40 L30 21 C20 20 22 8 30 9 C38 9 39 17 35 20 L46 38 L48 15 C38 11 44 3 50 3 C57 3 61 11 52 15 L55 38 L66 20 C61 16 63 8 70 9 C79 9 79 21 71 21 L66 40 L82 27 C77 18 90 13 93 21 Q95 29 87 29 L75 48 L67 52 Q67 65 77 70 Q85 74 81 78 Q89 82 87 89 Q51 91 13 89Z',
    cuts:'M26 48 Q48 44 74 48 M33 53 Q51 50 67 53 M25 70 Q51 67 76 70 M19 78 Q51 76 81 78',
    light:'M34 60 L38 56 M22 74 L45 73 M20 85 L45 84',
    shade:'M82 28 L64 43 L56 47 L56 68 L64 77 L62 89 L87 89 L74 65 L70 54Z'
  },
  k: {
    body:'M14 89 Q10 83 20 77 Q17 72 24 69 Q33 63 32 53 L23 49 Q17 44 17 33 Q28 25 45 26 L45 19 L35 19 L35 11 L45 11 L45 3 L55 3 L55 11 L65 11 L65 19 L55 19 L55 26 Q72 25 83 33 Q83 44 77 49 L68 53 Q67 64 76 69 Q83 72 80 77 Q89 82 86 89 Q46 91 14 89Z',
    cuts:'M18 34 Q50 24 82 34 M23 49 Q49 43 77 49 M32 54 Q51 51 68 54 M24 69 Q44 66 76 69 M20 77 Q48 75 80 77',
    light:'M26 36 Q26 42 31 44 M34 64 L38 57 M23 73 L49 72 M19 84 L44 83',
    shade:'M62 28 L83 33 L77 49 L68 53 L76 69 L80 77 L88 89 L58 89 L59 77 L55 67 L55 49Z'
  }
};

export function randomSeed(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function gradient(ctx, colors) {
  const g = ctx.createLinearGradient(13, 42, 87, 50);
  colors.forEach(([at, color]) => g.addColorStop(at, color));
  return g;
}

const cache = new Map();
export function pieceImage(type, side, medium) {
  const key = type + side + medium;
  if (cache.has(key)) return cache.get(key);
  const surface = document.createElement('canvas');
  surface.width = surface.height = 320;
  const c = surface.getContext('2d');
  c.scale(3.2,3.2);
  c.lineCap = c.lineJoin = 'round';
  const ivory = side === 'w', ink = medium === 'ink', coal = medium === 'coal';
  const s = (ink ? notebook : coal ? charcoal : shapes)[type];
  const outline = new Path2D(s.body);
  const rnd = randomSeed(type.charCodeAt(0) * 157);
  const edge = coal ? '#0c0c0c' : '#1c1917';
  const line = (path, color, width, opacity = 1) => {
    c.globalAlpha = opacity;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(typeof path === 'string' ? new Path2D(path) : path);
    c.globalAlpha = 1;
  };
  if (ink) {
    c.translate(2,-1);
    c.transform(.99, .015, -.04, 1, 0, 0);
  }
  if (!ivory) line(outline,'#fffae8',coal ? 7.3 : 5, coal ? .82 : .65);
  const base = ivory ? '#fffef5' : '#24221f';
  const values = coal ? (ivory ?
    [[0,'#e1dccd'],[.28,'#fffdf3'],[.42,'#fffdf2'],[.7,'#b9b4a9'],[.88,'#888278'],[1,'#eee8df']] :
    [[0,'#050505'],[.22,'#363431'],[.4,'#1c1b19'],[.69,'#080807'],[.87,'#0c0b09'],[1,'#48443f']])
    : (ivory ?
    [[0, '#dbd6ca'], [.23, '#fffdf5'], [.46, '#fffcf0'], [.8, '#d4cfc3'], [1, '#fff8ec']] :
    [[0, '#151311'], [.24, '#4b4844'], [.53, '#1a1817'], [.84, '#111111'], [1, '#45413e']]);
  c.fillStyle = ink ? base : gradient(c,values);
  c.fill(outline);
  c.save();
  c.clip(outline);
  c.fillStyle = ivory ? '#554f42' : '#040403';
  c.globalAlpha = ivory ? .23 : .54;
  if(s.shade) c.fill(new Path2D(s.shade));
  // Short, broken pencil marks collect on the unlit side of each turning.
  for (let i=0; i<(ink ? 20 : coal ? 260 : 175); i++) {
    const x = rnd()*98, y = rnd()*100;
    const dark = x > 53 || y > 85;
    const length = 2+rnd()*16;
    line('M'+x+' '+y+'l'+length+' '+(-length*(ink ? 1.65 : .85)), dark ? '#151312' : '#fff9e6',
      .25+rnd()*1.45, rnd() * (dark ? .32 : ivory ? .4 : .19));
  }
  if (ink) {
    for (let i=0; i<32; i++) {
      const y=6+i*2.7;
      const x=51+rnd()*16;
      line('M'+x+' '+y+'l16 -12',ivory ? '#2b2117' : '#fff9ef',.7+rnd(),ivory ? .74 : .28);
    }
  }
  if (coal && type==='p') {
    const glow=c.createRadialGradient(41,23,2,43,24,24);
    glow.addColorStop(0,ivory?'#ffffffdd':'#fffde963');
    glow.addColorStop(1,'#fffde900');
    c.fillStyle=glow;
    c.fillRect(22,9,48,34);
  }
  line(s.light, ivory ? 'white' : '#e5e2d7', ink ? 4.5 : 3.3, ivory ? 1 : ink ? .85 : coal ? .42 : .63);
  line(s.cuts, ivory ? edge : '#fff8ea', ink ? 3.8 : coal ? 2.2 : 2.85, ink ? .96 : coal ? .59 : .86);
  if(s.detail) {
    c.fillStyle = ivory ? edge : '#f5eddc';
    c.fill(new Path2D(s.detail));
  }
  c.restore();
  line(outline,edge,ivory ? (ink ? 4.7 : coal ? 3.15 : 3.8) : 2.5);
  for(let i=0; i < (ink ? 2 : 5); i++){
    c.save();
    const d = ink ? 4.6 : 2.5;
    c.translate((rnd()-.5)*d,(rnd()-.5)*d);
    c.rotate((rnd()-.5)*(ink ? .055 : .022));
    line(outline,edge,.55+rnd()*1.3,ink ? .73 : .33);
    c.restore();
  }
  cache.set(key,surface);
  return surface;
}

// In charcoal the bases are turned in perspective, after the pieces in the
// film. The upper parts share the same lighting direction as the aisle.
const plinth = 'C85 67 86 73 84 76 Q89 80 88 85 C86 94 14 94 12 85 Q11 80 16 76 Q13 70 24 65';
const coalBase = 'M17 76 Q50 85 83 76 M23 66 Q50 71 77 66';
const charcoal = {
  p: {
    body:'M24 73 Q39 65 39 52 Q31 50 36 45 C23 35 29 11 49 11 C71 10 77 34 64 45 Q70 51 61 52 Q61 64 76 73 Q85 78 81 86 Q53 96 19 86 Q15 78 24 73Z',
    cuts:'M35 47 Q48 43 65 47 M24 74 Q50 71 76 74',
    light:'M34 30 Q35 18 48 16 M36 48 L48 47 M42 55 Q42 62 35 68 M25 79 Q36 76 44 77',
    shade:'M64 16 Q67 42 39 44 Q59 41 73 49 L75 24Z M37 50 Q55 58 48 73 L80 73 L60 50Z M55 76 L81 77 L83 89 L52 91Z'
  },
  r: {
    body:'M24 65 L26 41 L20 37 L15 32 L15 13 Q20 9 32 10 L32 20 L42 19 L42 8 L58 8 L58 19 L68 20 L68 10 Q79 9 85 13 L85 32 L79 37 L74 41 L76 65 '+plinth+'Z',
    cuts:'M16 32 Q45 28 84 32 M25 40 Q46 35 75 40 '+coalBase,
    light:'M21 15 L20 26 M30 44 L29 60 M22 70 Q32 66 44 67 M18 83 L37 86',
    shade:'M17 32 L83 32 L72 44 L60 60 L76 66 L56 67 L49 42Z M40 75 L82 74 L90 91 L55 90Z'
  },
  n:{
    body:'M24 65 C29 58 45 45 39 40 L20 54 Q15 58 9 53 L7 45 L26 21 Q28 15 36 15 L35 4 L45 12 L55 5 L58 13 Q89 24 80 67 Q87 71 84 76 Q89 80 88 85 C86 94 14 94 12 85 Q11 80 16 76 Q13 70 24 65Z',
    cuts:'M15 49 Q25 37 36 35 M43 37 Q48 50 37 60 M58 16 Q76 33 74 61 '+coalBase,
    detail:'M26 29 L33 24 L37 24 Q34 30 26 29 M10 46 Q19 42 16 47 L10 50Z',
    light:'M20 33 L34 19 M42 17 Q55 12 64 23 M48 62 L56 46 M21 70 L41 67 M16 83 L44 87',
    shade:'M42 43 Q74 32 52 65 L25 66Z M56 11 Q72 38 60 65 L87 70 L81 24Z M15 78 Q69 80 86 72 L93 87 L66 93 L58 82Z'
  },
  b:{
    body:'M24 65 Q37 61 38 50 Q28 49 31 43 Q15 27 44 13 C38 1 61 1 56 13 L65 20 L46 38 L53 41 L71 25 Q81 34 69 43 Q72 49 62 50 Q63 61 76 65 '+plinth+'Z',
    cuts:'M30 44 Q48 40 70 44 M37 50 Q48 48 64 50 '+coalBase,
    light:'M32 34 Q32 24 45 17 M35 45 L45 43 M34 62 L41 53 M25 69 L39 67 M19 84 L40 87',
    shade:'M62 15 Q55 41 26 40 L66 43 L80 28Z M30 45 L72 45 L65 50 L76 66 L53 65 L51 52Z M52 78 L90 72 L90 94 L60 94Z'
  },
  k:{
    body:'M24 65 Q37 59 35 48 C19 47 17 42 25 36 Q13 20 44 20 L44 15 L34 15 L34 8 L44 8 L44 2 L56 2 L56 8 L66 8 L66 15 L56 15 L56 20 Q86 20 75 36 C83 43 80 47 65 48 Q63 59 76 65 '+plinth+'Z',
    cuts:'M24 38 Q47 31 76 38 M32 47 Q51 42 68 47 '+coalBase,
    light:'M26 30 Q27 24 42 23 M29 39 Q38 36 47 37 M32 62 Q38 56 39 52 M22 70 Q34 67 44 67 M18 83 Q32 87 48 87',
    shade:'M44 21 Q72 24 54 34 L76 38 L85 21Z M32 41 Q59 47 50 67 L82 65 L63 50 L82 39Z M42 77 L83 76 L94 88 L48 95Z',
    detail:'M33 25 L38 35 L35 34Z M42 24 L45 34 L42 34Z M53 24 L53 34 L50 34Z M63 24 L60 35 L57 35Z'
  },
  q:{
    body:'M24 65 Q37 61 35 49 Q24 49 25 40 L14 22 Q4 13 14 12 Q22 13 20 20 L35 32 L32 15 Q22 10 30 7 Q39 5 38 14 L45 29 L47 12 Q39 2 50 2 Q60 2 53 12 L55 29 L62 14 Q61 5 70 7 Q78 10 68 15 L65 32 L80 20 Q78 13 86 12 Q96 13 86 22 L75 40 Q76 49 65 49 Q63 61 76 65 '+plinth+'Z',
    cuts:'M25 40 Q50 32 75 40 M34 48 Q48 44 66 48 '+coalBase,
    light:'M25 30 L31 37 M31 41 Q40 38 47 38 M31 63 Q38 57 39 52 M22 70 Q33 66 45 67 M21 84 Q31 87 44 87',
    shade:'M24 45 L78 36 L68 51 L78 66 L55 65 L49 52Z M53 78 L87 74 L92 90 L61 92Z'
  }
};

// Quicker pen studies. Broken lines leave larger, unshaded areas of paper.
const notebook = {
  p: {
    body:'M21 84 Q26 75 34 71 L39 47 C20 32 35 15 49 15 Q66 14 68 31 Q68 39 59 47 Q61 66 67 70 L77 85 Q50 89 21 84Z',
    cuts:'M38 47 L61 46 M36 51 L59 50 M33 72 Q44 75 68 70',
    light:'M37 33 Q38 22 48 22 M31 78 L48 78'
  },
  r:{
    body:'M17 85 L25 70 L28 37 L19 35 L16 12 L33 12 L34 24 L44 24 L44 11 L58 11 L58 21 L70 22 L70 10 L83 10 L81 36 L72 39 L72 69 L82 74 L84 88Z',
    cuts:'M23 34 L68 35 M26 70 L76 69 M34 41 L32 63',
    light:'M22 18 L23 28 M33 78 L54 78 M42 41 L40 60'
  },
  n:{
    body:'M14 86 L19 73 Q38 55 38 44 L20 53 L10 43 L31 18 L37 16 L41 5 L51 14 C73 17 82 44 79 70 L85 86Z',
    cuts:'M20 73 L79 70 M18 48 L23 43 M36 45 L47 36 M54 20 Q72 35 70 64',
    light:'M19 38 L29 26 M44 60 L53 46 M22 80 L46 79 M59 32 L64 47',
    detail:'M29 30 Q29 23 37 25 Q38 32 29 30Z M64 25 L78 31 L74 34 M68 36 L82 41 L76 45 M72 49 L83 52 L77 56'
  },
  b:{
    body:'M16 87 L25 74 L34 70 L38 50 C13 39 34 19 45 14 C37 2 63 0 56 14 L66 22 L48 38 L53 41 L72 27 Q82 43 62 50 L66 69 L75 71 L84 86Z',
    cuts:'M42 15 L58 14 M32 49 L70 46 M34 54 L66 53 M28 73 L73 70',
    light:'M33 37 Q32 30 44 21 M29 79 L47 78 M41 64 L43 58'
  },
  k:{
    body:'M14 87 L23 72 L32 69 L36 48 L21 43 L17 28 L45 27 L45 18 L33 19 L32 10 L44 10 L44 2 L55 2 L56 10 L67 9 L68 18 L56 18 L56 27 L83 25 L77 46 L65 48 L69 68 L78 71 L86 86Z',
    cuts:'M22 43 L76 41 M35 49 L67 47 M26 72 L76 69',
    light:'M25 34 L48 33 M42 54 L40 64 M28 79 L56 78'
  },
  q:{
    body:'M13 86 L20 74 L32 68 L31 50 L22 47 L14 24 Q5 20 10 15 Q18 11 20 21 L34 35 L33 16 Q24 8 33 7 Q41 6 38 16 L48 33 L48 12 Q40 3 50 3 Q59 2 54 12 L57 32 L67 16 Q63 8 71 7 Q81 10 72 17 L70 34 L84 22 Q82 13 89 14 Q98 19 88 25 L79 48 L67 49 L69 69 L76 72 L86 88Z',
    cuts:'M23 45 L76 42 M30 51 L68 48 M22 73 L74 71',
    light:'M36 40 L48 39 M38 55 L38 64 M22 81 L42 79'
  }
};

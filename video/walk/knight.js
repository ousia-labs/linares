import * as T from "three";

// Two profile curves describe the silhouette of the carving, from the
// breast around the poll to the tip of the nose. Each opposing pair of
// points and the half-width define one elliptical section through it.
function carve(parent, material, sections, z = 0) {
  const rail = offset => new T.CatmullRomCurve3(sections.map(row =>
    new T.Vector3(row[offset], row[offset + 1], row[4])), false, "catmullrom", .42);
  const a = rail(0), b = rail(2);
  const vertices = [], texels = [], indices = [];
  const rings = sections.length * 5, sides = 48;
  for (let j = 0; j <= rings; ++j) {
    const u = j / rings;
    const p = a.getPoint(u), q = b.getPoint(u);
    for (let i = 0; i <= sides; ++i) {
      const t = i / sides;
      const angle = 2 * Math.PI * t;
      const v = (1 + Math.cos(angle)) / 2;
      vertices.push(T.MathUtils.lerp(p.x, q.x, v), T.MathUtils.lerp(p.y, q.y, v),
        z + p.z * Math.sin(angle));
      texels.push(t,u);
      if (j && i) {
        const k = j * (sides + 1) + i;
        indices.push(k-sides-2,k-1,k, k-sides-2,k,k-sides-1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(texels,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  parent.add(new T.Mesh(geo,material));
}

export function knight(material) {
  const head = new T.Group();
  const body = material("knight");
  const dark = material("cut");
  const ridge = material("ridge");
  const bead = new T.SphereGeometry(1,36,24);
  function detail(ink, x,y,z, width,height,depth, angle=0) {
    const part = new T.Mesh(bead,ink);
    part.position.set(x,y,z);
    part.scale.set(width,height,depth);
    part.rotation.z = angle;
    head.add(part);
  }

  carve(head, body, [
    [-.63,-.044, .63,-.044, .623],
    [-.61, .065, .65, .065, .565],
    [-.49, .298, .71, .365, .472],
    [-.347,.524, .73, .755, .390],
    [-.21, .743, .648,1.166,.344],
    [-.103,.928, .48,1.496, .308],
    [-.065,1.04, .25,1.686, .295],
    [-.087,1.095,-.057,1.775,.302],
    [-.164,1.06,-.272,1.735,.292],
    [-.293,1.02,-.481,1.637,.264],
    [-.457,.982,-.621,1.526,.252],
    [-.613,.934,-.795,1.33,.217],
    [-.782,.857,-.931,1.19,.188],
    [-.932,.747,-1.107,1.072,.221],
    [-1.069,.691,-1.182,.952,.208],
    [-1.151,.702,-1.197,.803,.132],
    [-1.177,.73,-1.177,.73,0]
  ]);
  // Lower lip, recessed mouth and the broad, slanting cheek.
  carve(head, dark, [
    [-.55,1.1,-.60,1.12,.01],[-.744,.847,-.80,.925,.126],
    [-.881,.706,-.968,.84,.126],[-.985,.748,-.985,.748,0]
  ]);
  carve(head, body, [
    [-.35,1.067,-.38,1.185,.08],[-.60,.965,-.684,1.14,.135],
    [-.73,.859,-.82,.937,.115],[-.823,.685,-.91,.775,.122],
    [-.932,.602,-.967,.69,.095],[-.984,.616,-.984,.616,0]
  ]);

  for (const sign of [-1,1]) {
    const ear = .068 * sign;
    carve(head, body, [
      [-.469+ear,1.566,-.186+ear,1.557,.079],
      [-.456+ear,1.733,-.25+ear,1.685,.099],
      [-.485+ear,1.838,-.331+ear,1.808,.075],
      [-.512+ear,1.952,-.512+ear,1.952,0]
    ],sign*.148);
    detail(dark, -.398+ear,1.787,sign*.218,.039,.127,.019,.54);
    detail(body, -.285,1.257,sign*.162, .232,.214,.115,.38);
    detail(dark, -.495,1.346,sign*.252, .081,.049,.034,.26);
    detail(body, -.501,1.347,sign*.277, .03,.024,.016,.24);
    detail(ridge,-.514,1.351,sign*.292,.013,.008,.006,.24);
    detail(ridge,-.474,1.397,sign*.246, .088,.017,.024,.42);
    detail(dark,-1.063,.904,sign*.204,.067,.054,.03,.88);
    detail(ridge,-1.097,.927,sign*.218,.062,.009,.023,1.04);
  }

  // A scalloped crest, cut in shallow overlapping flutes.
  const crest = new T.CatmullRomCurve3([
    [-.20,1.727], [.022,1.76], [.30,1.665], [.553,1.45],
    [.704,1.12], [.768,.78], [.753,.45], [.663,.09]
  ].map(([x,y])=>new T.Vector3(x,y,0)));
  for (let i=0;i<22;i++) {
    const u = (i+.5)/22;
    const p = crest.getPointAt(u);
    const tangent = crest.getTangentAt(u);
    const fin = .008*Math.sin(i*1.73);
    const part = new T.Mesh(bead, i%3===0 ? body : dark);
    part.scale.set(.143,.079+fin,.164+.057*u);
    part.rotation.z = Math.atan2(tangent.y,tangent.x) - .54;
    part.position.copy(p);
    head.add(part);
  }
  return head;
}

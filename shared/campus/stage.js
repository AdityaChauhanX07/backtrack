// The map behind every page: a camera over the drawn campus, signs on poles, and whatever
// is moving through it. Pages say what to show; this keeps it on screen.

import { h, svg } from "../dom.js";
import { drawThing } from "../things.js";
import { drawBus, drawCity, drawWalker } from "./city.js";
import { project } from "./draw.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const wide = matchMedia("(min-width: 760px)");

const ZOOM = [14, 100];
const clamp = (value, [low, high]) => Math.max(low, Math.min(high, value));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export function openStage(root, { panel }) {
  const day = svg("path", { class: "way day", pathLength: 1 });
  const maybe = svg("path", { class: "way maybe", pathLength: 1 });
  const move = svg("path", { class: "way move", pathLength: 1 });
  const extras = svg("g");
  const movers = svg("g");
  const camera = svg("g", {}, drawCity(), day, maybe, move, extras, movers);
  const map = svg("svg", { class: "map", role: "img", "aria-label": "A drawn map of the Hartwell campus" }, camera);
  const cord = svg("path");
  const token = h("div", { class: "token" });
  const signs = h("div", { class: "signs", "aria-hidden": "true" }, h("div", { class: "mark" }, token));
  root.replaceChildren(map, signs, svg("svg", { class: "cord", "aria-hidden": "true" }, cord));

  const posts = new Map();
  const world = { day: 0, move: 0, from: null, mover: null, token: null, hook: null };
  let view = null;
  let shot = null;
  let aim = null;
  let stale = true;
  let run = 0;
  let last = 0;

  // The part of the screen the panel leaves free.
  function clear() {
    if (wide.matches) return { x: 480, y: 80, width: innerWidth - 510, height: innerHeight - 100 };
    return { x: 14, y: 78, width: innerWidth - 28, height: Math.max(150, innerHeight - panel.offsetHeight - 92) };
  }

  function look(points, options = {}) {
    view = [points, options];
    const { most = 62, side = 1.5, above = 3 } = options;
    const free = clear();
    const flat = points.map((point) => project(...point));
    const [xs, ys] = [0, 1].map((n) => flat.map((point) => point[n]));
    const [x0, x1] = [Math.min(...xs) - side, Math.max(...xs) + side];
    const [y0, y1] = [Math.min(...ys) - above, Math.max(...ys) + 1];
    const zoom = Math.min(most, free.width / (x1 - x0), free.height / (y1 - y0));
    aim = {
      zoom,
      x: (x0 + x1) / 2 - (free.x + free.width / 2 - innerWidth / 2) / zoom,
      y: (y0 + y1) / 2 - (free.y + free.height / 2 - innerHeight / 2) / zoom,
    };
    if (!shot || calm.matches) shot = { ...aim };
    stale = true;
  }

  const dash = (path, from, to) => {
    path.style.display = to > from ? "" : "none";
    path.style.strokeDasharray = `0 ${from} ${to - from} 2`;
  };

  // The string runs from the lost thing to the hole in its tag. On a computer it leaves
  // over the tag's corner, clear of the words.
  function tie(end) {
    const hole = panel.matches(".plain") || panel.hidden ? null : [panel.offsetLeft + panel.offsetWidth / 2, panel.offsetTop + 21];
    if (!end || !hole) return cord.setAttribute("d", "");
    const [a, b] = end;
    const [c, d] = hole;
    const far = Math.hypot(c - a, d - b);
    const [first, second] = wide.matches
      ? [[a, Math.max(66, b - Math.min(260, far * 0.45))], [c + 270, Math.max(66, d - 60)]]
      : [[a - Math.min(72, far * 0.24), b + far * 0.3], [c + (a - c) * 0.22, d - Math.min(90, far * 0.3)]];
    cord.setAttribute("d", `M${a} ${b}C${first} ${second} ${c} ${d}`);
  }

  function draw() {
    stale = false;
    const { x, y, zoom } = shot;
    const [ox, oy] = [innerWidth / 2 - x * zoom, innerHeight / 2 - y * zoom];
    const onScreen = (point) => {
      const [a, b] = project(...point);
      return [ox + a * zoom, oy + b * zoom];
    };
    camera.setAttribute("transform", `translate(${ox.toFixed(1)} ${oy.toFixed(1)}) scale(${zoom.toFixed(3)})`);
    dash(day, 0, world.from ? world.from[0] : world.day);
    dash(move, 0, world.move);
    maybe.style.display = world.from ? "" : "none";
    if (world.from) {
      // Dots, for the stretch where it could have been left anywhere.
      const [start, end] = world.from;
      const dots = Math.max(0, Math.floor((end - start) / 0.0075));
      maybe.style.strokeDasharray = `0 ${start}${" 0 .0075".repeat(dots)} 0 2`;
    }
    movers.replaceChildren(...(world.mover ? [(world.mover.bus ? drawBus : drawWalker)(world.mover)] : []));
    const place = (element, point) => {
      const [a, b] = onScreen(point);
      element.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`;
    };
    for (const { element, at } of posts.values()) place(element, at);
    token.classList.toggle("up", Boolean(world.token));
    if (world.token) place(token.parentElement, world.token);
    if (!world.token) return tie(world.hook);
    const [a, b] = onScreen(world.token);
    tie([a, b - (token.firstElementChild?.clientHeight ?? 0) * 0.93]);
  }

  function frame(now) {
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (aim && shot) {
      if (Math.abs(aim.x - shot.x) + Math.abs(aim.y - shot.y) + Math.abs(aim.zoom - shot.zoom) * 0.05 > 0.002) {
        const part = 1 - Math.exp(-passed * 4.2);
        for (const axis of ["x", "y", "zoom"]) shot[axis] += (aim[axis] - shot[axis]) * part;
        stale = true;
      }
      if (stale) draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const fingers = new Map();
  map.addEventListener("pointerdown", (event) => {
    map.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
  });
  map.addEventListener("pointermove", (event) => {
    const before = fingers.get(event.pointerId);
    if (!before || !shot) return;
    const apart = () => {
      const [a, b] = [...fingers.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    const { zoom } = shot;
    const gap = fingers.size === 2 ? apart() : 0;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    if (gap) shot.zoom = clamp((zoom * apart()) / gap, ZOOM);
    shot.x -= (event.clientX - before[0]) / zoom / fingers.size;
    shot.y -= (event.clientY - before[1]) / zoom / fingers.size;
    aim = { ...shot };
    stale = true;
  });
  for (const over of ["pointerup", "pointercancel"]) map.addEventListener(over, (event) => fingers.delete(event.pointerId));
  map.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      aim = { ...aim, zoom: clamp(aim.zoom * Math.exp(-event.deltaY * 0.0015), ZOOM) };
    },
    { passive: false },
  );

  // The panel changes height with its words, and on a phone that changes the free space.
  const settle = () => (view ? look(...view) : (stale = true));
  addEventListener("resize", settle);
  new ResizeObserver(settle).observe(panel);

  return {
    look,

    show(change) {
      Object.assign(world, change);
      stale = true;
    },

    setDay: (journey) => [day, maybe].forEach((path) => path.setAttribute("d", journey?.d ?? "")),
    setMove: (journey) => move.setAttribute("d", journey?.d ?? ""),
    setExtras: (...drawings) => extras.replaceChildren(...drawings),

    // Puts up a sign, changes one, or with no name takes it down.
    sign(id, spot, name, { note, look: style = "", left = spot?.left } = {}) {
      if (!name) {
        posts.get(id)?.element.remove();
        posts.delete(id);
        return;
      }
      if (!posts.has(id)) {
        const element = h("div", { class: "mark" }, h("div", { class: "flag" }));
        signs.append(element);
        posts.set(id, { element });
      }
      const post = posts.get(id);
      post.at = spot.sign ?? spot;
      const flag = post.element.firstElementChild;
      flag.className = `flag ${left ? "left" : ""} ${style}`;
      flag.replaceChildren(h("b", {}, name), ...(note ? [h("span", {}, note)] : []));
      post.element.style.zIndex = style.includes("yes") ? 2 : 1;
      stale = true;
    },

    clearSigns() {
      for (const { element } of posts.values()) element.remove();
      posts.clear();
    },

    // Stands the lost thing somewhere on the map, at a height in pixels.
    hold({ kind, colour }, { x, y }, height) {
      token.replaceChildren(drawThing(kind, colour, height));
      world.token = [x, y, 0];
      stale = true;
    },

    // Whatever is playing belongs to one run. Starting another run ends it.
    begin() {
      run += 1;
      return { current: ((mine) => () => mine === run)(run) };
    },

    play(ms, each) {
      const mine = run;
      if (calm.matches) {
        each(1);
        stale = true;
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        const start = performance.now();
        const tick = (now) => {
          if (mine !== run) return resolve();
          const part = clamp((now - start) / ms, [0, 1]);
          each(ease(part));
          stale = true;
          if (part < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
    },

    pause: (ms) => new Promise((resolve) => setTimeout(resolve, calm.matches ? 0 : ms)),
  };
}

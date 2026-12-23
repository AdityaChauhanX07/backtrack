// The map behind every page: a camera over the drawn city, signs on poles, and whatever is
// moving through it. Pages say what to show; this keeps it on screen.

import { h, svg } from "../dom.js";
import { drawThing } from "../things.js";
import { drawCity } from "./city.js";
import { project, under } from "./draw.js";
import { OVERVIEW } from "./layout.js";
import { drawBus, drawWalker } from "./movers.js";
import { DESK_SPOTS, spotAt } from "./places.js";
import { stringTo, wide } from "./string.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

const ZOOM = [5, 100];
// The camera can't leave town.
const TOWN = { x: [-86, 84], y: [-34, 62] };
// Further away than this, the drawing leaves out windows and lanes and thickens its lines.
const FAR = 15;
const MID = 24;
const clamp = (value, [low, high]) => Math.max(low, Math.min(high, value));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

export function openStage(root, { panel }) {
  const day = svg("path", { class: "way day", pathLength: 1 });
  const maybe = svg("path", { class: "way maybe", pathLength: 1 });
  const move = svg("path", { class: "way move", pathLength: 1 });
  const extras = svg("g");
  const movers = svg("g");
  const city = drawCity();
  const camera = svg("g", {}, city.node, day, maybe, move, extras, movers);
  const map = svg("svg", { class: "map", role: "img", "aria-label": "A drawn map of Riverton" }, camera);
  const cord = svg("path");
  const token = h("div", { class: "token" });
  const signs = h("div", { class: "signs", "aria-hidden": "true" }, h("div", { class: "mark" }, token));
  root.replaceChildren(map, signs, svg("svg", { class: "cord", "aria-hidden": "true" }, cord));

  const posts = new Map();
  const world = { day: 0, long: 1, move: 0, from: null, mover: null, token: null };
  let view = null;
  let shot = null;
  let aim = null;
  let size = { width: root.clientWidth, height: root.clientHeight };
  let stale = true;
  let run = 0;
  let flying = false;
  let last = 0;

  // The part of the screen the panel leaves free.
  function clear() {
    const { width, height } = size;
    if (wide.matches) return { x: 480, y: 80, width: width - 510, height: height - 100 };
    return { x: 14, y: 78, width: width - 28, height: Math.max(110, height - panel.offsetHeight - 92) };
  }

  function look(points, options = {}) {
    view = [points, options];
    const { most = 62, side = 1.5, above = 3, left = 0 } = options;
    const free = clear();
    free.x += left;
    free.width -= left;
    const flat = points.map((point) => project(...point));
    const [xs, ys] = [0, 1].map((n) => flat.map((point) => point[n]));
    const [x0, x1] = [Math.min(...xs) - side, Math.max(...xs) + side];
    const [y0, y1] = [Math.min(...ys) - above, Math.max(...ys) + 1];
    const zoom = Math.min(most, free.width / (x1 - x0), free.height / (y1 - y0));
    aim = {
      zoom,
      x: (x0 + x1) / 2 - (free.x + free.width / 2 - size.width / 2) / zoom,
      y: (y0 + y1) / 2 - (free.y + free.height / 2 - size.height / 2) / zoom,
    };
    if (!shot || calm.matches) shot = { ...aim };
    stale = true;
  }

  const dash = (path, from, to) => {
    path.style.display = to > from ? "" : "none";
    path.style.strokeDasharray = `0 ${from} ${to - from} 2`;
  };

  function draw() {
    stale = false;
    const { x, y, zoom } = shot;
    const [ox, oy] = [size.width / 2 - x * zoom, size.height / 2 - y * zoom];
    const onScreen = (point) => {
      const [a, b] = project(...point);
      return [ox + a * zoom, oy + b * zoom];
    };
    camera.setAttribute("transform", `translate(${ox.toFixed(1)} ${oy.toFixed(1)}) scale(${zoom.toFixed(3)})`);
    const [across, down] = [size.width / 2 / zoom, size.height / 2 / zoom];
    city.see([x - across, y - down, x + across, y + down], zoom >= FAR);
    root.dataset.range = zoom < FAR ? "far" : zoom < MID ? "mid" : "near";
    dash(day, 0, world.from ? world.from[0] : world.day);
    dash(move, 0, world.move);
    maybe.style.display = world.from ? "" : "none";
    if (world.from) {
      // Dots, for the stretch where it could have been left anywhere.
      const [start, end] = world.from;
      const gap = (zoom < FAR ? 1.1 : 0.56) / world.long;
      const dots = Math.max(0, Math.floor((end - start) / gap));
      maybe.style.strokeDasharray = `0 ${start}${` 0 ${gap}`.repeat(dots)} 0 2`;
    }
    movers.replaceChildren(...(world.mover ? [(world.mover.bus ? drawBus : drawWalker)(world.mover)] : []));
    const place = (element, point) => {
      const [a, b] = onScreen(point);
      element.style.transform = `translate(${a.toFixed(1)}px,${b.toFixed(1)}px)`;
    };
    for (const { element, at, left, long, faint } of posts.values()) {
      place(element, at);
      // A sign the right edge would cut hangs the other way. A faint one that still won't fit
      // is left out.
      const pole = onScreen(at)[0];
      const turned = left || pole + long > size.width;
      element.firstElementChild.classList.toggle("left", turned);
      element.style.visibility = faint && (pole > size.width || (turned && pole < long)) ? "hidden" : "";
    }
    token.classList.toggle("up", Boolean(world.token));
    if (world.token) place(token.parentElement, world.token);
    if (!world.token) return cord.setAttribute("d", "");
    const [a, b] = onScreen(world.token);
    cord.setAttribute("d", stringTo(panel, [a, b - (token.firstElementChild?.clientHeight ?? 0) * 0.93]));
  }

  function frame(now) {
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (aim && shot) {
      if (!flying && Math.abs(aim.x - shot.x) + Math.abs(aim.y - shot.y) + Math.abs(aim.zoom - shot.zoom) * 0.05 > 0.002) {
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
    flying = false;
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
    shot.x = clamp(shot.x - (event.clientX - before[0]) / zoom / fingers.size, TOWN.x);
    shot.y = clamp(shot.y - (event.clientY - before[1]) / zoom / fingers.size, TOWN.y);
    aim = { ...shot };
    stale = true;
  });
  for (const over of ["pointerup", "pointercancel"]) map.addEventListener(over, (event) => fingers.delete(event.pointerId));
  map.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      flying = false;
      aim = { ...aim, zoom: clamp(aim.zoom * Math.exp(-event.deltaY * 0.0015), ZOOM) };
    },
    { passive: false },
  );

  // The panel changes height with its words, and on a phone that changes the free space.
  const observer = new ResizeObserver(() => {
    size = { width: root.clientWidth, height: root.clientHeight };
    if (view) look(...view);
    stale = true;
  });
  observer.observe(root);
  observer.observe(panel);

  const stage = {
    look,

    // Flies the camera there in a set time, so a long way doesn't feel like a jump.
    async fly(ms, points, options) {
      const from = shot && { ...shot };
      look(points, options);
      if (!from) return;
      flying = true;
      await stage.play(ms, (k) => {
        if (!flying) return;
        // The panel can change height on the way, so aim is read afresh each time.
        const zoom = from.zoom * (aim.zoom / from.zoom) ** k;
        // Panning keeps pace with zooming, so the place holds still while it grows.
        const part = Math.abs(aim.zoom / from.zoom - 1) < 0.05 ? k : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / aim.zoom);
        shot = { zoom, x: from.x + (aim.x - from.x) * part, y: from.y + (aim.y - from.y) * part };
        if (k === 1) flying = false;
      });
    },

    // The whole city, with the parts of town named if nothing else is.
    overview({ named } = {}) {
      const { points, areas } = OVERVIEW[wide.matches ? "wide" : "phone"];
      if (named) for (const [name, x, y] of areas) stage.sign(name, { sign: under(x, y) }, name, { look: "area" });
      return stage.fly(1500, points, { side: 0, above: 0 });
    },

    show(change) {
      Object.assign(world, change);
      stale = true;
    },

    setDay(journey) {
      for (const path of [day, maybe]) path.setAttribute("d", journey.d);
      world.long = journey.total;
    },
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
      flag.className = `flag ${style}`;
      flag.replaceChildren(h("b", {}, name), ...(note ? [h("span", {}, note)] : []));
      post.element.style.zIndex = style.includes("yes") ? 2 : 1;
      Object.assign(post, { left, long: flag.offsetWidth, faint: style.includes("small") });
      stale = true;
    },

    // Names every desk on the network, given names by desk id. A phone has room for a word each.
    signDesks(names) {
      for (const [id, name] of Object.entries(names)) {
        const spot = spotAt(DESK_SPOTS[id]);
        stage.sign(id, spot, wide.matches ? name : name.split(" ").at(-1));
      }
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

    // Whatever is playing belongs to one run. Starting another ends it. The answer says
    // whether this one is still going.
    begin() {
      const mine = ++run;
      flying = false;
      return () => mine === run;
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
  return stage;
}

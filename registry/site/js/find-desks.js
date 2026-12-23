// The registry's one action. Its page and its bridge share it.

import { deskFor, loadDesks } from "./find.js";

const keeps = ({ name, holding_days, after_holding }) => ({ desk: name, keeps_items_for: `${holding_days} days`, then: after_holding });

export const findDesks = {
  name: "find_desks",
  description:
    "Say which lost-property desk covers each place, how long it keeps items and where they go next. Leave places out when another site's assistant asked: they travel separately. With no places at all it lists every desk. Changes nothing.",
  effect: "read",
  slyData: { reads: ["journey_places"], writes: ["desk_map"] },
  inputSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      places: {
        type: "array",
        maxItems: 8,
        items: { type: "string", maxLength: 60 },
        description: "Places or routes to look up, such as Bus 42 or Hartwell Library.",
      },
    },
  },
  async execute(args, { slyData } = {}) {
    const desks = await loadDesks();
    const places = (slyData?.journey_places?.length ? slyData.journey_places : args.places) ?? [];
    if (!places.length) return { ok: true, desks: desks.map(keeps) };

    const found = places.slice(0, 8).map((place) => ({ place: String(place).slice(0, 60), desk: deskFor(place, desks) }));
    const named = new Set(found.map(({ desk }) => desk).filter(Boolean));
    return {
      ok: true,
      places: found.map(({ place, desk }) => (desk ? { place, ...keeps(desk) } : { place, desk: "no desk listed" })),
      sly_data: {
        desk_map: {
          places: found.map(({ place, desk }) => ({ place, desk: desk?.desk ?? null })),
          desks: [...named].map(({ desk, name, holding_days, after_holding, transfers_to }) => ({
            desk, name, holding_days, after_holding, transfers_to,
          })),
        },
      },
    };
  },
};
